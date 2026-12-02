import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Daily Championship (cash prize): a match counts only as the server graded
 * it. Scores sent by the browser must have no effect.
 */

const USER = { id: '11111111-1111-4111-8111-111111111111' };
let tables: Record<string, any> = {};
const rpc = vi.fn();

function chain(table: string) {
  const proxy: any = new Proxy({}, {
    get(_t, prop: string) {
      if (prop === 'maybeSingle' || prop === 'single') return async () => ({ data: tables[table] ?? null, error: null });
      if (prop === 'then') return undefined;
      return () => proxy;
    },
  });
  return proxy;
}

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined, getAll: () => [] }) }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: USER } }) } }) }));
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({ from: (t: string) => chain(t), rpc: (...a: unknown[]) => rpc(...a) }),
}));

import { POST } from '../route';

const post = (body: unknown) =>
  new Request('http://x/api/arena/championship', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) as any;

beforeEach(() => {
  rpc.mockReset();
  rpc.mockResolvedValue({ data: [{ success: true, match_points: 1, new_total_score: 1, new_accuracy: 50, matches_played: 1, remaining_matches: 9 }], error: null });
  tables = {
    daily_championships: { id: 'champ-1', status: 'active' },
    battle_rooms: { id: 'room-1', creator_id: USER.id, opponent_id: 'someone-else', status: 'finished' },
    battle_results: { correct_answers: 3, incorrect_answers: 5, time_taken_seconds: 240 },
  };
});

describe('POST /api/arena/championship', () => {
  it('refuses a score without a played battle', async () => {
    const res = await POST(post({ correctCount: 10, incorrectCount: 0, timeTakenSeconds: 1 }));
    expect(res.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('uses the graded result and ignores the counts the browser sends', async () => {
    const res = await POST(post({ roomId: 'room-1', correctCount: 10, incorrectCount: 0, timeTakenSeconds: 1 }));
    expect(res.status).toBe(200);
    const args = rpc.mock.calls[0][1];
    expect(args).toMatchObject({ p_correct_count: 3, p_incorrect_count: 5, p_time_taken_seconds: 240, p_participant_id: USER.id, p_room_id: 'room-1' });
  });

  it('waits for the graded result', async () => {
    tables.battle_results = null;
    const res = await POST(post({ roomId: 'room-1', correctCount: 10 }));
    expect(res.status).toBe(409);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses another player's room and unknown rooms", async () => {
    tables.battle_rooms = { id: 'room-1', creator_id: 'a', opponent_id: 'b', status: 'finished' };
    expect((await POST(post({ roomId: 'room-1' }))).status).toBe(403);
    tables.battle_rooms = null;
    expect((await POST(post({ roomId: 'room-x' }))).status).toBe(404);
    expect(rpc).not.toHaveBeenCalled();
  });
});
