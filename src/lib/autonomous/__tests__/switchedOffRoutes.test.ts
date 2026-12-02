import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextResponse } from 'next/server';

/**
 * The /admin/autonomous automations publish generated questions, message
 * every student and mint codes. They are switched off: even a full admin gets
 * 423, and nothing that writes is ever called.
 */

const guard = vi.fn();
vi.mock('@/lib/auth/serverGuard', () => ({ verifyServerPermission: (...a: unknown[]) => guard(...a) }));
vi.mock('@/lib/auth/impersonationGuard', () => ({ blockSensitiveActionDuringImpersonation: async () => null }));
vi.mock('@/lib/services/auditService', () => ({ AuditService: { recordAuditEvent: vi.fn(async () => null) } }));

const worker = vi.hoisted(() => ({ start: vi.fn(), stop: vi.fn(), executeCycle: vi.fn(), getState: vi.fn(() => ({ isRunning: false })) }));
vi.mock('@/lib/autonomous/serverAutonomousWorker', () => ({ autonomousWorker: worker }));

const ingest = vi.fn();
vi.mock('@/lib/ai/autonomousResearchPipeline', async (orig) => ({
  ...(await orig<typeof import('@/lib/ai/autonomousResearchPipeline')>()),
  executeBulkQuestionIngestion: (...a: unknown[]) => ingest(...a),
}));

const remind = vi.fn();
vi.mock('@/lib/notifications/autonomousReminderEngine', async (orig) => ({
  ...(await orig<typeof import('@/lib/notifications/autonomousReminderEngine')>()),
  executeAutonomousReminders: (...a: unknown[]) => remind(...a),
}));

import * as questions from '@/app/api/admin/ai-content-generator/bulk-mcqs/route';
import * as reminders from '@/app/api/admin/reminders/dispatch-autonomous/route';
import * as daemon from '@/app/api/admin/autonomous/daemon/route';

const ADMIN = { authorized: true, user: { id: 'admin-1', email: 'a@example.com' }, role: 'super_admin' };
const refused = () => ({ authorized: false, response: NextResponse.json({ error: 'no' }, { status: 403 }) });
const post = (body: unknown) =>
  new Request('http://x', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) as any;
const get = () => new Request('http://x') as any;

beforeEach(() => {
  guard.mockReset();
  for (const f of [worker.start, worker.stop, worker.executeCycle, ingest, remind]) f.mockReset();
});

describe('switched-off automations', () => {
  it('question generation: refused for everyone, generator never runs', async () => {
    guard.mockResolvedValue(ADMIN);
    const res = await questions.POST(post({ program: 'cee', count: 100, autoPublish: true }));
    expect(res.status).toBe(423);
    expect((await res.json()).code).toBe('AUTOMATION_SWITCHED_OFF');
    expect(guard.mock.calls[0][1]).toBe('settings:manage');
    expect(ingest).not.toHaveBeenCalled();
  });

  it('reminders: refused even as a dry run, nothing is sent', async () => {
    guard.mockResolvedValue(ADMIN);
    for (const body of [{ triggerType: 'all', dryRun: false }, { triggerType: 'live_class_alert', dryRun: true }]) {
      const res = await reminders.POST(post(body));
      expect(res.status).toBe(423);
    }
    expect(guard.mock.calls[0][1]).toBe('announcements:manage');
    expect(remind).not.toHaveBeenCalled();
  });

  it('background worker: cannot be started or cycled, can be stopped', async () => {
    guard.mockResolvedValue(ADMIN);
    expect((await daemon.POST(post({ action: 'start' }))).status).toBe(423);
    expect((await daemon.POST(post({ action: 'trigger_cycle' }))).status).toBe(423);
    expect((await daemon.POST(post({}))).status).toBe(423); // default action was trigger_cycle
    expect(worker.start).not.toHaveBeenCalled();
    expect(worker.executeCycle).not.toHaveBeenCalled();

    const stop = await daemon.POST(post({ action: 'stop' }));
    expect(stop.status).toBe(200);
    expect(worker.stop).toHaveBeenCalledTimes(1);
  });

  it('every route checks a real permission (the old user.role check refused everyone, by accident)', async () => {
    guard.mockResolvedValue(refused());
    const responses = await Promise.all([
      questions.POST(post({})), questions.GET(get()),
      reminders.POST(post({})), reminders.GET(get()),
      daemon.POST(post({ action: 'stop' })), daemon.GET(get()),
    ]);
    expect(responses.map((r) => r.status)).toEqual([403, 403, 403, 403, 403, 403]);
    expect(worker.stop).not.toHaveBeenCalled();
  });

  it('read-only views still work for admins', async () => {
    guard.mockResolvedValue(ADMIN);
    expect((await questions.GET(get())).status).toBe(200);
    const r = await reminders.GET(get());
    expect((await r.json()).systemStatus).toBe('SWITCHED_OFF');
    const d = await (await daemon.GET(get())).json();
    expect(d.switchedOff).toBe(true);
  });
});
