import { unstable_cache } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/admin';
import type { ContentCounts } from './contentCountLabels';

/**
 * Real counts of what students can use, for copy that used to hard-code
 * "1,200+ notes", "300+ videos" and "15,000+ MCQs" (owner decisions,
 * 2 Dec 2026). Counts only. A count that can't be read is null, and the copy
 * then shows no number.
 */
async function countWhere(admin: any, table: string, column: string): Promise<number | null> {
  try {
    const { count, error } = await admin.from(table).select('id', { count: 'exact', head: true }).eq(column, true);
    if (error || typeof count !== 'number') return null;
    return count;
  } catch {
    return null;
  }
}

export async function readContentCounts(): Promise<ContentCounts> {
  const admin = createAdminClient();
  if (!admin) return { notes: null, videoLectures: null, practiceQuestions: null };
  const [notes, videoLectures, practiceQuestions] = await Promise.all([
    countWhere(admin, 'notes', 'is_active'),
    countWhere(admin, 'video_lectures', 'is_active'),
    // What students can practise and sit in exams: published questions.
    countWhere(admin, 'questions', 'is_published'),
  ]);
  return { notes, videoLectures, practiceQuestions };
}

/** Same, cached for an hour across requests (for page metadata). */
export const getContentCounts = unstable_cache(readContentCounts, ['content-counts-v1'], { revalidate: 3600 });
