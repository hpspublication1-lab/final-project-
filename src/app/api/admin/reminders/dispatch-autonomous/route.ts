import { NextRequest, NextResponse } from 'next/server';
import { verifyServerPermission } from '@/lib/auth/serverGuard';
import { getExamCountdowns } from '@/lib/notifications/autonomousReminderEngine';
import { switchedOff } from '@/lib/autonomous/switchedOff';

export const dynamic = 'force-dynamic';

/**
 * POST /api/admin/reminders/dispatch-autonomous
 * Switched off: see src/lib/autonomous/switchedOff.ts.
 */
export async function POST(req: NextRequest) {
  const guard = await verifyServerPermission(req, 'announcements:manage');
  if (!guard.authorized) return guard.response;
  return switchedOff('reminders');
}

/**
 * GET /api/admin/reminders/dispatch-autonomous
 * Retrieves live countdown clocks for CEE, SEE, and IELTS.
 */
export async function GET(req: NextRequest) {
  try {
    const guard = await verifyServerPermission(req, 'announcements:manage');
    if (!guard.authorized) return guard.response;

    const countdowns = getExamCountdowns();
    return NextResponse.json({
      success: true,
      countdowns,
      systemStatus: 'SWITCHED_OFF',
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || 'Internal error' }, { status: 500 });
  }
}
