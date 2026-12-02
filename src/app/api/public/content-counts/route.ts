import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * GET /api/public/content-counts
 *
 * How many active notes and video lectures and published practice questions
 * the platform has, for copy that used to hard-code "1,200+ notes",
 * "300+ videos" and "15,000+ MCQs"
 * (owner decision, 2 Dec 2026: show live counts). Counts only; no content.
 * A count that can't be read is null, and the page then shows no number.
 */
export const dynamic = 'force-dynamic';

async function countWhere(admin: any, table: string, column: string): Promise<number | null> {
  try {
    const { count, error } = await admin.from(table).select('id', { count: 'exact', head: true }).eq(column, true);
    if (error || typeof count !== 'number') return null;
    return count;
  } catch {
    return null;
  }
}

export async function GET() {
  const admin = createAdminClient();
  const [notes, videoLectures, practiceQuestions] = admin
    ? await Promise.all([
        countWhere(admin, 'notes', 'is_active'),
        countWhere(admin, 'video_lectures', 'is_active'),
        // What students can practise and sit in exams: published questions.
        countWhere(admin, 'questions', 'is_published'),
      ])
    : [null, null, null];

  return NextResponse.json(
    { notes, videoLectures, practiceQuestions },
    { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' } }
  );
}
