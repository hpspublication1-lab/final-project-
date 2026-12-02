/**
 * Arena API routes run with the service-role client, so each one must decide
 * who the caller is from their session, not from a userId in the request.
 * Regression test for the open admin/payout and impersonation routes found in
 * the 2 Dec 2026 platform audit.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const session = vi.hoisted(() => ({ user: null as { id: string } | null }));
const db = vi.hoisted(() => ({ calls: [] as string[] }));

vi.mock('@/lib/supabase/route-auth', () => ({ getSessionUser: async () => session.user }));

// A chainable stand-in for the Supabase client that records every table touched.
function fakeClient() {
  const chain: Record<string, unknown> = {};
  const self = new Proxy(chain, {
    get(_t, prop: string) {
      if (prop === 'then')
        return (resolve: (v: unknown) => void) => resolve({ data: [], error: null, count: 0 });
      if (prop === 'from') return (table: string) => (db.calls.push(table), self);
      if (['single', 'maybeSingle'].includes(prop))
        return async () => ({ data: null, error: null });
      return () => self;
    },
  });
  return self;
}
vi.mock('@supabase/supabase-js', () => ({ createClient: () => fakeClient() }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => fakeClient() }));

const ME = '11111111-1111-4111-8111-111111111111';
const SOMEONE_ELSE = '22222222-2222-4222-8222-222222222222';
const get = (path: string) => new Request(`http://localhost${path}`);
const post = (path: string, body: unknown) =>
  new Request(`http://localhost${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

type Handler = (req: Request) => Promise<Response>;
const route = async (name: string) =>
  (await import(`@/app/api/arena/${name}/route`)) as Record<string, Handler>;

// Routes that act on one user's own data: [route, method, build request for a given userId]
const SELF_ROUTES: [string, 'GET' | 'POST', (id: string) => Request][] = [
  ['daily-missions', 'GET', (id) => get(`/api/arena/daily-missions?userId=${id}`)],
  [
    'daily-missions',
    'POST',
    (id) => post('/api/arena/daily-missions', { userId: id, missionId: 'm1', action: 'claim' }),
  ],
  ['friends', 'GET', (id) => get(`/api/arena/friends?userId=${id}`)],
  [
    'friends',
    'POST',
    (id) =>
      post('/api/arena/friends', {
        action: 'send_request',
        userId: id,
        targetUserId: SOMEONE_ELSE,
      }),
  ],
  ['notifications', 'GET', (id) => get(`/api/arena/notifications?userId=${id}`)],
  ['presence', 'POST', (id) => post('/api/arena/presence', { userId: id, status: 'online' })],
  ['privacy', 'GET', (id) => get(`/api/arena/privacy?userId=${id}`)],
  ['privacy', 'POST', (id) => post('/api/arena/privacy', { userId: id, settings: {} })],
  ['profile', 'POST', (id) => post('/api/arena/profile', { userId: id, bio: 'hi' })],
  ['recent-opponents', 'GET', (id) => get(`/api/arena/recent-opponents?userId=${id}`)],
  [
    'recent-opponents',
    'POST',
    (id) =>
      post('/api/arena/recent-opponents', {
        userId: id,
        opponentId: SOMEONE_ELSE,
        outcome: 'win',
        ratingDelta: 5,
      }),
  ],
  ['rivals', 'GET', (id) => get(`/api/arena/rivals?userId=${id}`)],
  ['subject-ratings', 'GET', (id) => get(`/api/arena/subject-ratings?userId=${id}`)],
  [
    'subject-ratings',
    'POST',
    (id) => post('/api/arena/subject-ratings', { userId: id, subject: 'biology', ratingDelta: 10 }),
  ],
  ['weakness-hunter', 'GET', (id) => get(`/api/arena/weakness-hunter?userId=${id}`)],
];

beforeEach(() => {
  session.user = null;
  db.calls = [];
});

describe('arena routes decide the user from the session', () => {
  it.each(SELF_ROUTES)(
    '%s %s: refused without a session, and the database is not touched',
    async (name, method, build) => {
      const res = await (await route(name))[method](build(ME));
      expect(res.status).toBe(401);
      expect(db.calls).toEqual([]);
    }
  );

  it.each(SELF_ROUTES)('%s %s: refused for another user’s id', async (name, method, build) => {
    session.user = { id: ME };
    const res = await (await route(name))[method](build(SOMEONE_ELSE));
    expect(res.status).toBe(403);
    expect(db.calls).toEqual([]);
  });

  it.each(SELF_ROUTES)(
    '%s %s: allowed for the signed-in user’s own id',
    async (name, method, build) => {
      session.user = { id: ME };
      const res = await (await route(name))[method](build(ME));
      expect([401, 403]).not.toContain(res.status);
    }
  );

  it('presence GET needs a signed-in user', async () => {
    const res = await (
      await route('presence')
    ).GET(get(`/api/arena/presence?userId=${SOMEONE_ELSE}`));
    expect(res.status).toBe(401);
  });
});

describe('arena admin and monitoring need admin permission', () => {
  it.each([
    ['admin', 'GET', () => get('/api/arena/admin')],
    [
      'admin',
      'POST',
      () => post('/api/arena/admin', { action: 'approve_payout', transactionId: 'tx1' }),
    ],
    [
      'admin',
      'POST',
      () =>
        post('/api/arena/admin', {
          action: 'record_championship_payout',
          winnerUserId: ME,
          amountNpr: 5000,
        }),
    ],
    ['monitoring', 'GET', () => get('/api/arena/monitoring')],
  ] as const)(
    '%s %s: refused without a session, nothing read or changed',
    async (name, method, build) => {
      const res = await (await route(name))[method](build());
      expect(res.status).toBe(401);
      expect(db.calls).toEqual([]);
    }
  );

  it('refuses a signed-in student who is not an admin', async () => {
    session.user = { id: ME };
    const res = await (
      await route('admin')
    ).POST(post('/api/arena/admin', { action: 'approve_payout', transactionId: 'tx1' }));
    expect([401, 403]).toContain(res.status);
    expect(
      db.calls.filter((t) => t !== 'user_profiles' && t !== 'user_roles' && t !== 'profiles')
    ).toEqual([]);
  });
});
