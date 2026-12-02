/**
 * Who is calling an arena API, decided on the server.
 *
 * Arena routes run with the service-role client (RLS bypassed), so the caller's
 * identity must come from their session or bearer token, never from a `userId`
 * in the request. The request may still name a user (existing clients send
 * their own id); it must be the signed-in user.
 */
import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/supabase/route-auth';

export type ArenaAuth = { ok: true; userId: string } | { ok: false; response: NextResponse };

const signInRequired = () => NextResponse.json({ error: 'Sign in required.' }, { status: 401 });

/** The signed-in user. If the request names a user, it must be them. */
export async function requireArenaSelf(
  req: Request,
  claimedUserId?: string | null
): Promise<ArenaAuth> {
  const user = await getSessionUser(req);
  if (!user?.id) return { ok: false, response: signInRequired() };
  if (claimedUserId && claimedUserId !== user.id) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'You can only do this for your own account.' },
        { status: 403 }
      ),
    };
  }
  return { ok: true, userId: user.id };
}

/** Any signed-in user (for reading another player's public game data). */
export async function requireArenaSignedIn(req: Request): Promise<ArenaAuth> {
  const user = await getSessionUser(req);
  return user?.id ? { ok: true, userId: user.id } : { ok: false, response: signInRequired() };
}
