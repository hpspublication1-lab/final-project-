import { NextRequest, NextResponse } from 'next/server';
import { verifyServerPermission } from '@/lib/auth/serverGuard';
import { createAdminClient } from '@/lib/supabase/admin';
import { isTeacher } from '@/lib/auth/rbac';

export async function GET(req: NextRequest) {
  const guard = await verifyServerPermission(req, 'content:read');
  if (!guard.authorized) return guard.response;

  if (!isTeacher(guard.role)) {
    return NextResponse.json(
      { success: false, error: 'Forbidden: Teacher access required.' },
      { status: 403 }
    );
  }

  const admin = createAdminClient();

  try {
    // 1. Assigned batches (real query from batches table)
    let assignedBatches: any[] = [];
    if (admin) {
      const { data: batches } = await admin
        .from('batches')
        .select('*')
        .limit(10);
      assignedBatches = batches || [];
    }

    // No invented batches: an empty list is shown as empty.

    // 2. Pending doubts count
    let pendingDoubtsCount = 0;
    if (admin) {
      const { count } = await admin
        .from('doubts')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'open');
      pendingDoubtsCount = count ?? 0;
    }

    // 3. Upcoming live classes
    let upcomingClasses: any[] = [];
    if (admin) {
      // The column is scheduled_at (scheduled_start doesn't exist, so this
      // query used to fail and two invented classes were shown instead).
      const { data: classes } = await admin
        .from('live_classes')
        .select('id, title, scheduled_at, duration_min, meeting_url, status, subjects(display_name)')
        .gte('scheduled_at', new Date().toISOString())
        .neq('status', 'cancelled')
        .order('scheduled_at', { ascending: true })
        .limit(5);
      upcomingClasses = (classes || []).map((c: any) => ({
        id: c.id,
        title: c.title,
        subject: c.subjects?.display_name ?? null,
        scheduled_start: c.scheduled_at,
        duration_minutes: c.duration_min ?? null,
        meeting_url: c.meeting_url ?? null,
        status: c.status,
      }));
    }

    // 4. Pending subjective evaluation queue
    // Directly query subjective evaluations
    // null = unknown (the queue couldn't be read); never a made-up number.
    let pendingEvaluationsCount: number | null = null;
    try {
      const res = await fetch(`${new URL(req.url).origin}/api/exams/subjective?status=pending_review`, {
        headers: req.headers,
      });
      if (res.ok) {
        const data = await res.json();
        pendingEvaluationsCount = Array.isArray(data.evaluations) ? data.evaluations.length : null;
      }
    } catch {}

    const payload = {
      teacherName: guard.user.email?.split('@')[0] || 'Teacher',
      role: guard.role,
      assignedBatches,
      upcomingClasses,
      pendingDoubtsCount,
      pendingEvaluationsCount,
      activeStudentsCount: null, // not recorded per batch yet
      systemTime: new Date().toISOString(),
    };

    return NextResponse.json({ success: true, data: payload });
  } catch (err: any) {
    console.error('teacher/overview error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
