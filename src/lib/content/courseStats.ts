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
 * - video lessons: active video lectures whose subject belongs to the course
 *   (or, for a lecture with no known subject, that resolveRowCourse() places
 *   in it), and the same lectures per subject (by the subject's `name`).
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
  // A video belongs to its subject's course. Video rows usually store no course
  // of their own, and the site's default for an unlabelled row is CEE: counted
  // that way, 181 videos filed under SEE English, Science, Social Studies and
  // Maths were shown as CEE lessons (3 Dec 2026). Without the subjects the
  // count can't be trusted, so it is null and the tile is left out.
  let videoLessons: number | null = null;
  let videosBySubject: Record<string, number> | null = null;
  if (videoRows !== null && subjectRows !== null) {
    const subjectById = new Map(subjectRows.map((s) => [s?.id, s]));
    const courseOfVideo = (v: any) => {
      const subject = v?.subject_id ? subjectById.get(v.subject_id) : undefined;
      return (subject && resolveRowCourse(subject)) || resolveRowCourse(v);
    };
    const courseVideos = videoRows.filter((v) => courseOfVideo(v) === course);
    videoLessons = courseVideos.length;
    videosBySubject = {};
    for (const v of courseVideos) {
      const name = String(subjectById.get(v?.subject_id)?.name ?? '').trim().toLowerCase();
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
