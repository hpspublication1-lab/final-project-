import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextResponse } from 'next/server';

/**
 * Activation codes, end to end at the API level: who may create them, what is
 * created, and that redemption accepts every code an admin could have issued,
 * exactly once.
 */

type Op = { method: string; args: unknown[] };
type Call = { table: string; ops: Op[] };
let calls: Call[] = [];
let respond: (call: Call) => { data?: unknown; error?: { message: string } | null } = () => ({ data: null, error: null });
let adminAvailable = true;

function chain(table: string) {
  const call: Call = { table, ops: [] };
  calls.push(call);
  const proxy: any = new Proxy(
    {},
    {
      get(_t, prop: string) {
        if (prop === 'then') {
          const result = respond(call);
          return (resolve: (v: unknown) => void) => resolve({ data: null, error: null, ...result });
        }
        return (...args: unknown[]) => {
          call.ops.push({ method: prop, args });
          return proxy;
        };
      },
    }
  );
  return proxy;
}

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => (adminAvailable ? { from: (t: string) => chain(t) } : null),
}));

const guard = vi.fn();
vi.mock('@/lib/auth/serverGuard', () => ({ verifyServerPermission: (...a: unknown[]) => guard(...a) }));

const sessionUser = vi.fn();
vi.mock('@/lib/supabase/route-auth', () => ({ getSessionUser: (...a: unknown[]) => sessionUser(...a) }));

vi.mock('@/lib/services/auditService', () => ({ AuditService: { recordAuditEvent: vi.fn(async () => null) } }));

import { POST as mint, GET as stats } from '../bulk/route';
import { POST as redeem } from '../../../student/redeem-code/route';
import { clearRateLimits } from '@/lib/security/rateLimiter';
import {
  generateCryptographicCode,
  isLegacySingleCode,
  isRedeemableCodeFormat,
  verifyCodeChecksum,
} from '@/lib/billing/bulkActivationCodesEngine';

const ADMIN = { id: '11111111-1111-4111-8111-111111111111', email: 'admin@example.com' };
const STUDENT = { id: '22222222-2222-4222-8222-222222222222', email: 'student@example.com' };

const post = (url: string, body: unknown) =>
  new Request(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) as any;
const inserts = () => calls.filter((c) => c.ops.some((o) => o.method === 'insert'));
const insertedRows = () => inserts().flatMap((c) => c.ops.find((o) => o.method === 'insert')!.args[0] as any[]);

beforeEach(() => {
  calls = [];
  respond = () => ({ data: null, error: null });
  adminAvailable = true;
  guard.mockReset();
  sessionUser.mockReset();
  clearRateLimits();
});

describe('creating codes (POST /api/admin/activation-codes/bulk)', () => {
  it('checks the coupons:manage permission and creates nothing when refused', async () => {
    guard.mockResolvedValue({ authorized: false, response: NextResponse.json({ error: 'no' }, { status: 403 }) });
    const res = await mint(post('http://x/api/admin/activation-codes/bulk', { count: 5 }));
    expect(res.status).toBe(403);
    expect(guard.mock.calls[0][1]).toBe('coupons:manage');
    expect(calls).toHaveLength(0);
  });

  it('lets a permitted admin create redeemable codes, recorded as theirs', async () => {
    guard.mockResolvedValue({ authorized: true, user: ADMIN, role: 'admin' });
    const res = await mint(post('http://x/api/admin/activation-codes/bulk', { batchName: 'CEE', count: 3, plan: 'pro', durationDays: 90 }));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    const rows = insertedRows();
    expect(rows).toHaveLength(3);
    for (const r of rows) {
      expect(r.code).toMatch(/^SAMYAK-CEE-[A-Z2-9]{4}-[A-Z2-9]{6}$/);
      expect(verifyCodeChecksum(r.code)).toBe(true);
      expect(r.created_by).toBe(ADMIN.id);
      expect(r.duration_days).toBe(90);
    }
    expect(body.csvContent.split('\n')).toHaveLength(4);
  });

  it('single-code form: exact expiry date, or none', async () => {
    guard.mockResolvedValue({ authorized: true, user: ADMIN, role: 'admin' });
    const at = new Date(Date.now() + 10 * 86400000).toISOString();
    await mint(post('http://x', { batchName: 'ADM', count: 1, plan: 'student', durationDays: 30, expiresInDays: null, expiresAt: at }));
    expect(insertedRows()[0].expires_at).toBe(at);
    expect(insertedRows()[0].code).toMatch(/^SAMYAK-ADM-/);

    calls = [];
    await mint(post('http://x', { batchName: 'ADM', count: 1, plan: 'student', durationDays: 30, expiresInDays: null, expiresAt: null }));
    expect(insertedRows()[0].expires_at).toBeNull();
  });

  it('refuses an expiry date in the past', async () => {
    guard.mockResolvedValue({ authorized: true, user: ADMIN, role: 'admin' });
    const res = await mint(post('http://x', { count: 1, expiresAt: '2020-01-01T00:00:00Z' }));
    expect(res.status).toBe(400);
    expect(inserts()).toHaveLength(0);
  });

  it('reports failure and hands out no codes when nothing was saved', async () => {
    guard.mockResolvedValue({ authorized: true, user: ADMIN, role: 'admin' });
    respond = (c) => (c.ops.some((o) => o.method === 'insert') ? { error: { message: 'permission denied' } } : {});
    const res = await mint(post('http://x', { count: 3 }));
    const body = await res.json();
    expect(res.status).toBe(500);
    expect(body.success).toBe(false);
    expect(body.sampleCodes).toEqual([]);
    expect(body.csvContent.split('\n')).toHaveLength(1); // header only
  });

  it('on a partial save, returns only the codes that exist', async () => {
    guard.mockResolvedValue({ authorized: true, user: ADMIN, role: 'admin' });
    let n = 0;
    respond = (c) => (c.ops.some((o) => o.method === 'insert') && n++ === 1 ? { error: { message: 'timeout' } } : {});
    const res = await mint(post('http://x', { count: 300 })); // two chunks: 250 + 50
    const body = await res.json();
    expect(res.status).toBe(500);
    expect(body.dbInsertedCount).toBe(250);
    expect(body.csvContent.split('\n')).toHaveLength(251);
  });

  it('returns 503 without a database instead of claiming success', async () => {
    guard.mockResolvedValue({ authorized: true, user: ADMIN, role: 'admin' });
    adminAvailable = false;
    const res = await mint(post('http://x', { count: 1 }));
    expect(res.status).toBe(503);
  });

  it('GET stats uses the same permission', async () => {
    guard.mockResolvedValue({ authorized: false, response: NextResponse.json({}, { status: 403 }) });
    const res = await stats(new Request('http://x') as any);
    expect(res.status).toBe(403);
    expect(guard.mock.calls[0][1]).toBe('coupons:manage');
  });
});

describe('code formats', () => {
  it('accepts checksummed codes and legacy single codes; rejects other text', () => {
    expect(isRedeemableCodeFormat(generateCryptographicCode('PRM'))).toBe(true);
    expect(isLegacySingleCode('SAMYAK-ABCD-EFGH')).toBe(true);
    expect(isRedeemableCodeFormat('samyak-k7mq-2xpz')).toBe(true);
    expect(isRedeemableCodeFormat('SAMYAK-ABC0-EFGH')).toBe(false); // 0 is not in the alphabet
    expect(isRedeemableCodeFormat('HELLO')).toBe(false);
  });

  it('refuses to generate codes without a secure random source', () => {
    const original = globalThis.crypto;
    Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true });
    try {
      expect(() => generateCryptographicCode('SEC')).toThrow(/Secure random/);
    } finally {
      Object.defineProperty(globalThis, 'crypto', { value: original, configurable: true });
    }
  });
});

describe('redeeming (POST /api/student/redeem-code)', () => {
  const record = (over: Record<string, unknown> = {}) => ({
    id: 'code-1', code: 'SAMYAK-ABCD-EFGH', plan: 'pro', duration_days: 30, is_active: true, used_by: null, used_at: null, expires_at: null, ...over,
  });
  const isLookup = (c: Call) => c.table === 'activation_codes' && c.ops.some((o) => o.method === 'maybeSingle');
  const isLock = (c: Call) => c.table === 'activation_codes' && c.ops.some((o) => o.method === 'update' && (o.args[0] as any).used_by);
  const isRelease = (c: Call) => c.table === 'activation_codes' && c.ops.some((o) => o.method === 'update' && (o.args[0] as any).used_by === null);
  const isUpgrade = (c: Call) => c.table === 'user_profiles' && c.ops.some((o) => o.method === 'update');
  const isProfileRead = (c: Call) => c.table === 'user_profiles' && c.ops.some((o) => o.method === 'maybeSingle');

  it('a legacy single code from the admin form can now be redeemed', async () => {
    sessionUser.mockResolvedValue(STUDENT);
    respond = (c) => (isLookup(c) ? { data: record() } : isLock(c) ? { data: [{ id: 'code-1' }] } : {});
    const res = await redeem(post('http://x', { code: 'samyak-abcd-efgh' }));
    expect(res.status).toBe(200);
    const lock = calls.find(isLock)!;
    expect(lock.ops).toEqual(expect.arrayContaining([
      { method: 'is', args: ['used_by', null] },
      { method: 'eq', args: ['is_active', true] },
    ]));
    expect(calls.some(isUpgrade)).toBe(true);
  });

  it('only one of two simultaneous redemptions wins', async () => {
    sessionUser.mockResolvedValue(STUDENT);
    respond = (c) => (isLookup(c) ? { data: record() } : isLock(c) ? { data: [] } : {});
    const res = await redeem(post('http://x', { code: 'SAMYAK-ABCD-EFGH' }));
    expect(res.status).toBe(409);
    expect(calls.some(isUpgrade)).toBe(false);
  });

  it('gives the code back when the plan could not be upgraded', async () => {
    sessionUser.mockResolvedValue(STUDENT);
    respond = (c) =>
      isLookup(c) ? { data: record() } : isLock(c) ? { data: [{ id: 'code-1' }] } : isUpgrade(c) ? { error: { message: 'boom' } } : {};
    const res = await redeem(post('http://x', { code: 'SAMYAK-ABCD-EFGH' }));
    expect(res.status).toBe(500);
    const release = calls.find(isRelease)!;
    expect(release.ops).toEqual(expect.arrayContaining([{ method: 'eq', args: ['used_by', STUDENT.id] }]));
  });

  it('rejects text that is not a code without touching the database', async () => {
    sessionUser.mockResolvedValue(STUDENT);
    const res = await redeem(post('http://x', { code: 'FREE-PRO-PLEASE' }));
    expect(res.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('limits guessing to 5 attempts a minute per account', async () => {
    sessionUser.mockResolvedValue(STUDENT);
    respond = (c) => (isLookup(c) ? { data: null } : {});
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await redeem(post('http://x', { code: 'SAMYAK-ABCD-EFGH' }))).status);
    expect(statuses.slice(0, 5)).toEqual([404, 404, 404, 404, 404]);
    expect(statuses[5]).toBe(429);
  });

  describe('extends instead of replacing (owner decision, 2 Dec 2026)', () => {
    const upgradeArgs = () => calls.find(isUpgrade)!.ops.find((o) => o.method === 'update')!.args[0] as any;

    it('1-year Pro + 30-day Student code: stays Pro, 30 days added to the current end', async () => {
      sessionUser.mockResolvedValue(STUDENT);
      const end = Date.now() + 300 * 86400000;
      respond = (c) =>
        isLookup(c) ? { data: record({ plan: 'student', duration_days: 30 }) }
        : isLock(c) ? { data: [{ id: 'code-1' }] }
        : isProfileRead(c) ? { data: { subscription_plan: 'pro', subscription_expires_at: new Date(end).toISOString() } }
        : {};
      const res = await redeem(post('http://x', { code: 'SAMYAK-ABCD-EFGH' }));
      const body = await res.json();
      expect(res.status).toBe(200);
      expect(upgradeArgs().subscription_plan).toBe('pro');
      expect(new Date(upgradeArgs().subscription_expires_at).getTime()).toBe(end + 30 * 86400000);
      expect(body.extended).toBe(true);
    });

    it('a plan with no end date: the code is refused and not used up', async () => {
      sessionUser.mockResolvedValue(STUDENT);
      respond = (c) =>
        isLookup(c) ? { data: record({ plan: 'student' }) }
        : isProfileRead(c) ? { data: { subscription_plan: 'pro', subscription_expires_at: null } }
        : {};
      const res = await redeem(post('http://x', { code: 'SAMYAK-ABCD-EFGH' }));
      expect(res.status).toBe(409);
      expect(calls.some(isLock)).toBe(false);
      expect(calls.some(isUpgrade)).toBe(false);
    });
  });
});
