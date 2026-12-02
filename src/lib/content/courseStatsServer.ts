import { unstable_cache } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { withProgramType } from '@/lib/courses/programColumn';
import { countCourseStats, type CourseStats } from './courseStats';

/**
 * Reads the rows behind a course page's live figures (see courseStats.ts) with
 * the service role. A table that can't be read gives null, and the page then
 * leaves that tile out.
 */
const PAGE = 1000; // PostgREST returns at most 1,000 rows per request by default.

async function readRows(admin: any, table: string, columns: string, flag: string): Promise<any[] | null> {
  try {
    const select = await withProgramType(admin, table, columns);
    const rows: any[] = [];
    for (let from = 0; from < 50 * PAGE; from += PAGE) {
      const { data, error } = await admin.from(table).select(select).eq(flag, true).order('id').range(from, from + PAGE - 1);
      if (error || !Array.isArray(data)) return null;
      rows.push(...data);
      if (data.length < PAGE) return rows;
    }
    return rows;
  } catch {
    return null;
  }
}

export async function readCourseStats(course: string): Promise<CourseStats> {
  const admin = createAdminClient();
  if (!admin) return { mockTests: null, videoLessons: null };
  const [examRows, videoRows] = await Promise.all([
    readRows(admin, 'exams', 'id, title', 'is_published'),
    readRows(admin, 'video_lectures', 'id, title', 'is_active'),
  ]);
  return countCourseStats(course, examRows, videoRows);
}

/** Cached for an hour per course. */
export const getCourseStats = unstable_cache(readCourseStats, ['course-stats-v1'], { revalidate: 3600 });
