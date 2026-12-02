import { beforeEach, describe, expect, it, vi } from 'vitest';

/** The teacher overview shows what the database has, and nothing invented. */

type Op = { method: string; args: unknown[] };
let calls: { table: string; ops: Op[] }[] = [];
let rows: Record<string, unknown[]> = {};

function chain(table: string) {
  const call = { table, ops: [] as Op[] };
  calls.push(call);
  const proxy: any = new Proxy({}, {
    get(_t, prop: string) {
      if (prop === 'then') return (resolve: (v: unknown) => void) => resolve({ data: rows[table] ?? [], count: 0, error: null });
      return (...args: unknown[]) => { call.ops.push({ method: prop, args }); return proxy; };
    },
  });
  return proxy;
}

vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: (t: string) => chain(t) }) }));
vi.mock('@/lib/auth/serverGuard', () => ({
  verifyServerPermission: async () => ({ authorized: true, user: { id: 't1', email: 'teacher@example.com' }, role: 'teacher' }),
}));

import { GET } from '../route';

beforeEach(() => {
  calls = [];
  rows = {};
  vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
});

describe('GET /api/teacher/overview', () => {
  it('with an empty database: empty lists and unknown counts, no sample batches or classes', async () => {
    const body = await (await GET(new Request('http://x/api/teacher/overview') as any)).json();
    expect(body.data.assignedBatches).toEqual([]);
    expect(body.data.upcomingClasses).toEqual([]);
    expect(body.data.pendingEvaluationsCount).toBeNull();
    expect(body.data.activeStudentsCount).toBeNull();
  });

  it('reads upcoming classes by scheduled_at, the column that exists', async () => {
    rows.live_classes = [{ id: 'c1', title: 'Ray optics', scheduled_at: '2026-12-05T11:15:00Z', duration_min: 60, meeting_url: 'https://meet.example/x', status: 'scheduled', subjects: { display_name: 'Physics' } }];
    const body = await (await GET(new Request('http://x') as any)).json();
    const q = calls.find((c) => c.table === 'live_classes')!;
    expect(q.ops).toEqual(expect.arrayContaining([expect.objectContaining({ method: 'gte', args: [ 'scheduled_at', expect.any(String) ] })]));
    expect(JSON.stringify(q.ops)).not.toContain('scheduled_start');
    expect(body.data.upcomingClasses).toEqual([
      { id: 'c1', title: 'Ray optics', subject: 'Physics', scheduled_start: '2026-12-05T11:15:00Z', duration_minutes: 60, meeting_url: 'https://meet.example/x', status: 'scheduled' },
    ]);
  });
});
