'use client';

import { useEffect, useState } from 'react';

import type { ContentCounts } from './contentCountLabels';
import type { CourseStats } from './courseStats';

export { withCount, type ContentCounts } from './contentCountLabels';

let cached: Promise<ContentCounts> | null = null;
const UNKNOWN: ContentCounts = { notes: null, videoLectures: null, practiceQuestions: null };

/** Live counts of notes, video lectures and practice questions (fetched once per page load). */
export function useContentCounts(): ContentCounts {
  const [counts, setCounts] = useState<ContentCounts>(UNKNOWN);
  useEffect(() => {
    cached ??= fetch('/api/public/content-counts')
      .then((r) => (r.ok ? r.json() : UNKNOWN))
      .catch(() => UNKNOWN);
    let alive = true;
    cached.then((c) => alive && setCounts(c));
    return () => {
      alive = false;
    };
  }, []);
  return counts;
}

const courseCache = new Map<string, Promise<CourseStats>>();
const UNKNOWN_COURSE: CourseStats = { mockTests: null, videoLessons: null, videosBySubject: null };

/** One course's live mock-test and video counts (fetched once per page load). */
export function useCourseStats(course: string): CourseStats {
  const [stats, setStats] = useState<CourseStats>(UNKNOWN_COURSE);
  useEffect(() => {
    if (!courseCache.has(course)) {
      courseCache.set(
        course,
        fetch(`/api/public/content-counts?course=${encodeURIComponent(course)}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((body) => (body?.course ? { mockTests: body.course.mockTests ?? null, videoLessons: body.course.videoLessons ?? null, videosBySubject: body.course.videosBySubject ?? null } : UNKNOWN_COURSE))
          .catch(() => UNKNOWN_COURSE),
      );
    }
    let alive = true;
    courseCache.get(course)!.then((s) => alive && setStats(s));
    return () => {
      alive = false;
    };
  }, [course]);
  return stats;
}
