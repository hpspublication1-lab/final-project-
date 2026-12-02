import { NextRequest, NextResponse } from 'next/server';
import { verifyServerPermission } from '@/lib/auth/serverGuard';
import { switchedOff } from '@/lib/autonomous/switchedOff';
import {
  SYLLABUS_RESEARCH_MATRIX,
  MUST_SOLVE_MASTER_BANK,
  ExamProgram,
} from '@/lib/ai/autonomousResearchPipeline';

export const dynamic = 'force-dynamic';

/**
 * POST /api/admin/ai-content-generator/bulk-mcqs
 * Switched off: see src/lib/autonomous/switchedOff.ts.
 */
export async function POST(req: NextRequest) {
  const guard = await verifyServerPermission(req, 'settings:manage');
  if (!guard.authorized) return guard.response;
  return switchedOff('questions');
}

/**
 * GET /api/admin/ai-content-generator/bulk-mcqs
 * Returns syllabus topic categories and curated Must-Solve 500 counts.
 */
export async function GET(req: NextRequest) {
  try {
    const guard = await verifyServerPermission(req, 'settings:manage');
    if (!guard.authorized) return guard.response;

    const { searchParams } = new URL(req.url);
    const program = searchParams.get('program') as ExamProgram | null;

    const filteredMatrix = program
      ? SYLLABUS_RESEARCH_MATRIX.filter((m) => m.program === program)
      : SYLLABUS_RESEARCH_MATRIX;

    const mustSolveCount = program
      ? MUST_SOLVE_MASTER_BANK.filter((q) => q.program_type === program).length
      : MUST_SOLVE_MASTER_BANK.length;

    return NextResponse.json({
      success: true,
      topics: filteredMatrix,
      totalTopicsAvailable: SYLLABUS_RESEARCH_MATRIX.length,
      mustSolveBankCount: mustSolveCount,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || 'Internal error' }, { status: 500 });
  }
}
