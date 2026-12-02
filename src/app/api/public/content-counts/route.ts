import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * GET /api/public/content-counts
 *
 * How many published notes and video lectures the platform has, for
 * marketing copy that used to hard-code "1,200+ notes" and "300+ videos"
 * (owner decision, 2 Dec 2026: show live counts). Counts only; no content.
 * A count that can't be read is null, and the page then shows no number.
 */
export const dynamic = 'force-dynamic';

async function countActive(admin: any, table: string): Promise<number | null> {
  try {
    const { count, error } = await admin.from(table).select('id', { count: 'exact', head: true }).eq('is_active', true);
    if (error || typeof count !== 'number') return null;
    return count;
  } catch {
    return null;
  }
}

export async function GET() {
  const admin = createAdminClient();
  const [notes, videoLectures] = admin
    ? await Promise.all([countActive(admin, 'notes'), countActive(admin, 'video_lectures')])
    : [null, null];

  return NextResponse.json(
    { notes, videoLectures },
    { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' } }
  );
}
