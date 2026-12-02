import { CANONICAL_EXAM_CATALOG } from '@/lib/exams/examRegistry';
import { isCatalogExamForCourse } from '@/lib/exams/catalogCourse';
import { resolveRowCourse } from '@/lib/courses/courseIds';

/**
 * Live figures for a course page (owner decision, 2 Dec 2026: no hard-coded
 * "50+ CEE Mock Tests" or "180+ Concept Video Lessons"). Pure helpers; the
 * database read is in courseStatsServer.ts.
 */
export type CourseStats = { mockTests: number | null; videoLessons: number | null };
export type LiveStatKey = keyof CourseStats;
export type CourseStat = { label: string; value: string; live?: LiveStatKey };

/**
 * Counted the way a student of the course sees them on the site:
 * - mock tests: the built-in exams the mock-tests page shows for the course,
 *   plus published database exams resolveRowCourse() places in it (an exam
 *   stored under a built-in id is counted once);
 * - video lessons: active video lectures resolveRowCourse() places in it.
 * Rows that could not be read give null.
 */
export function countCourseStats(course: string, examRows: any[] | null, videoRows: any[] | null): CourseStats {
  const builtIn = CANONICAL_EXAM_CATALOG.filter((e) => isCatalogExamForCourse(e, course));
  const builtInIds = new Set(builtIn.map((e) => e.id));
  const mockTests =
    examRows === null
      ? null
      : builtIn.length + examRows.filter((r) => !builtInIds.has(r?.id) && resolveRowCourse(r) === course).length;
  const videoLessons = videoRows === null ? null : videoRows.filter((r) => resolveRowCourse(r) === course).length;
  return { mockTests, videoLessons };
}

/**
 * Fill each live tile with its count. A tile whose count is unknown or zero is
 * left out rather than showing a guess.
 */
export function applyLiveStats(stats: CourseStat[], live: CourseStats): CourseStat[] {
  return stats.flatMap((s) => {
    if (!s.live) return [s];
    const n = live[s.live];
    if (typeof n !== 'number' || n <= 0) return [];
    return [{ label: s.label, value: n.toLocaleString('en-US') }];
  });
}
