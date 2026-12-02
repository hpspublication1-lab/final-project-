import { CANONICAL_EXAM_CATALOG } from '@/lib/exams/examRegistry';
import { isCatalogExamForCourse } from '@/lib/exams/catalogCourse';
import { resolveRowCourse } from '@/lib/courses/courseIds';

/**
 * Live figures for a course page (owner decision, 2 Dec 2026: no hard-coded
 * "50+ CEE Mock Tests" or "180+ Concept Video Lessons"). Pure helpers; the
 * database read is in courseStatsServer.ts.
 */
export type CourseStats = {
  mockTests: number | null;
  videoLessons: number | null;
  /** The course's video lectures per subject, keyed by the subject's `name` (e.g. 'physics'). */
  videosBySubject: Record<string, number> | null;
};
export type LiveStatKey = 'mockTests' | 'videoLessons';
export type CourseStat = { label: string; value: string; live?: LiveStatKey };

/**
 * Counted the way a student of the course sees them on the site:
 * - mock tests: the built-in exams the mock-tests page shows for the course,
 *   plus published database exams resolveRowCourse() places in it (an exam
 *   stored under a built-in id is counted once);
 * - video lessons: active video lectures resolveRowCourse() places in it, and
 *   the same lectures per subject (by the subject's `name`).
 * Rows that could not be read give null.
 */
export function countCourseStats(
  course: string,
  examRows: any[] | null,
  videoRows: any[] | null,
  subjectRows: any[] | null = null,
): CourseStats {
  const builtIn = CANONICAL_EXAM_CATALOG.filter((e) => isCatalogExamForCourse(e, course));
  const builtInIds = new Set(builtIn.map((e) => e.id));
  const mockTests =
    examRows === null
      ? null
      : builtIn.length + examRows.filter((r) => !builtInIds.has(r?.id) && resolveRowCourse(r) === course).length;
  const courseVideos = videoRows === null ? null : videoRows.filter((r) => resolveRowCourse(r) === course);
  const videoLessons = courseVideos === null ? null : courseVideos.length;
  let videosBySubject: Record<string, number> | null = null;
  if (courseVideos !== null && subjectRows !== null) {
    const nameOf = new Map(subjectRows.map((s) => [s?.id, String(s?.name ?? '').trim().toLowerCase()]));
    videosBySubject = {};
    for (const v of courseVideos) {
      const name = nameOf.get(v?.subject_id);
      if (name) videosBySubject[name] = (videosBySubject[name] ?? 0) + 1;
    }
  }
  return { mockTests, videoLessons, videosBySubject };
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

/** A curriculum card. `subject` ties it to a subject whose live video count is shown. */
export type CurriculumModuleLike = { lessonsCount?: number; subject?: string };

/**
 * Curriculum cards tied to a subject show that subject's live video count, or no
 * count when it is unknown or zero. Cards not tied to a subject are unchanged.
 */
export function applyLiveModules<M extends CurriculumModuleLike>(modules: M[], live: CourseStats): M[] {
  return modules.map((m) => {
    if (!m.subject) return m;
    const n = live.videosBySubject?.[m.subject];
    const { lessonsCount: _drop, ...rest } = m;
    return (typeof n === 'number' && n > 0 ? { ...rest, lessonsCount: n } : rest) as M;
  });
}

/** A course page's data with its live tiles and curriculum counts filled in. */
export function withLiveFigures<C extends { stats: CourseStat[]; curriculum: CurriculumModuleLike[] }>(course: C, live: CourseStats): C {
  return { ...course, stats: applyLiveStats(course.stats, live), curriculum: applyLiveModules(course.curriculum, live) };
}
