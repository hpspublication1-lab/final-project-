import React from 'react';
import type { Metadata } from 'next';
import CourseLandingPageClient from '@/components/courses/CourseLandingPageClient';
import { COURSE_LANDING_DATA } from '@/lib/courses/landingData';
import { withLiveFigures } from '@/lib/content/courseStats';
import { getCourseStats } from '@/lib/content/courseStatsServer';

const courseData = COURSE_LANDING_DATA['ielts-preparation'];

export const metadata: Metadata = {
  title: courseData.seoTitle,
  description: courseData.seoDescription,
  alternates: {
    canonical: 'https://samyakcee.com/ielts-preparation',
  },
  openGraph: {
    title: courseData.seoTitle,
    description: courseData.seoDescription,
    url: 'https://samyakcee.com/ielts-preparation',
    siteName: 'Samyak CEE Mastery',
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: courseData.seoTitle }],
    type: 'website',
  },
};

// The practice-test tile is a live count, refreshed at most hourly; it is left
// out while there are no published IELTS tests.
export const revalidate = 3600;

export default async function IeltsPreparationPage() {
  const live = await getCourseStats('ielts_english');
  return <CourseLandingPageClient course={withLiveFigures(courseData, live)} />;
}
