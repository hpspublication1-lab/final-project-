import { NextRequest, NextResponse } from 'next/server';
import { verifyServerPermission } from '@/lib/auth/serverGuard';
import { SWITCHED_OFF, switchedOff } from '@/lib/autonomous/switchedOff';
import { autonomousWorker } from '@/lib/autonomous/serverAutonomousWorker';
import { AuditService } from '@/lib/services/auditService';
import { blockSensitiveActionDuringImpersonation } from '@/lib/auth/impersonationGuard';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/autonomous/daemon
 * Status of the background worker (switched off).
 */
export async function GET(req: NextRequest) {
  try {
    const guard = await verifyServerPermission(req, 'settings:manage');
    if (!guard.authorized) return guard.response;

    const state = autonomousWorker.getState();
    return NextResponse.json({
      success: true,
      switchedOff: true,
      reason: SWITCHED_OFF.daemon,
      state,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || 'Internal error' }, { status: 500 });
  }
}

/**
 * POST /api/admin/autonomous/daemon
 * Only stopping is allowed; starting or running a cycle is switched off
 * (see src/lib/autonomous/switchedOff.ts).
 */
export async function POST(req: NextRequest) {
  try {
    const guard = await verifyServerPermission(req, 'settings:manage');
    if (!guard.authorized) return guard.response;

    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? 'trigger_cycle');

    if (action === 'start' || action === 'trigger_cycle') return switchedOff('daemon');
    if (action !== 'stop' && action !== 'pause') {
      return NextResponse.json({ success: false, error: `Invalid action: ${action}` }, { status: 400 });
    }

    const impCheck = await blockSensitiveActionDuringImpersonation(req, `autonomous_daemon_${action}`);
    if (impCheck) return impCheck;

    autonomousWorker.stop();
    await AuditService.recordAuditEvent({
      actorId: guard.user!.id,
      actorEmail: guard.user!.email ?? undefined,
      action: `AUTONOMOUS_DAEMON_${action.toUpperCase()}`,
      resourceType: 'system_daemon',
      resourceId: 'serverAutonomousWorker',
      changesDiff: { action, executedAt: new Date().toISOString() },
    }).catch(() => null);

    return NextResponse.json({ success: true, message: 'Background worker stopped.', state: autonomousWorker.getState() });
  } catch (err: any) {
    console.error('[AutonomousDaemon] Error controlling daemon:', err);
    return NextResponse.json({ success: false, error: err.message || 'Internal server error' }, { status: 500 });
  }
}
