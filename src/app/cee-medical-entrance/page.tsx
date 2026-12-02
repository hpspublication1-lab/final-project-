import React from 'react';
import type { Metadata } from 'next';
import CourseLandingPageClient from '@/components/courses/CourseLandingPageClient';
import { COURSE_LANDING_DATA } from '@/lib/courses/landingData';
import { applyLiveStats } from '@/lib/content/courseStats';
import { getCourseStats } from '@/lib/content/courseStatsServer';

const courseData = COURSE_LANDING_DATA['cee-medical-entrance'];

export const metadata: Metadata = {
  title: courseData.seoTitle,
  description: courseData.seoDescription,
  alternates: {
    canonical: 'https://samyakcee.com/cee-medical-entrance',
  },
  openGraph: {
    title: courseData.seoTitle,
    description: courseData.seoDescription,
    url: 'https://samyakcee.com/cee-medical-entrance',
    siteName: 'Samyak CEE Mastery',
    images: [{ url: '/images/og/cee-medical-og.jpg', width: 1200, height: 630, alt: courseData.seoTitle }],
    type: 'website',
  },
};

// The mock-test and video tiles are live counts, refreshed at most hourly.
export const revalidate = 3600;

export default async function CeeMedicalEntrancePage() {
  const live = await getCourseStats('cee_medical');
  return <CourseLandingPageClient course={{ ...courseData, stats: applyLiveStats(courseData.stats, live) }} />;
}
