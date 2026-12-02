import { NextResponse } from 'next/server';
import { readContentCounts } from '@/lib/content/contentCountsServer';
import { getCourseStats } from '@/lib/content/courseStatsServer';
import { parseCourseId } from '@/lib/courses/courseIds';

/**
 * GET /api/public/content-counts
 *
 * How many active notes and video lectures and published practice questions
 * the platform has, for copy that used to hard-code "1,200+ notes",
 * "300+ videos" and "15,000+ MCQs". Counts only; no content.
 *
 * GET /api/public/content-counts?course=see_class_10
 *
 * The same counts, plus one course's mock tests, video lessons and video
 * lessons per subject (courseStats.ts), for course pages rendered in the
 * browser. An unknown course is ignored.
 */
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const course = parseCourseId(new URL(request.url).searchParams.get('course'));
  const [counts, courseStats] = await Promise.all([readContentCounts(), course ? getCourseStats(course) : null]);
  return NextResponse.json(courseStats ? { ...counts, course: { id: course, ...courseStats } } : counts, {
    headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' },
  });
}
