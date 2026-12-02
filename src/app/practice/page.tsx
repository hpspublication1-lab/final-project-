import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { getContentCounts } from '@/lib/content/contentCountsServer';
import { withCount } from '@/lib/content/contentCountLabels';
import PracticePageClient from './components/PracticePageClient';

/** The question count is real (it said "15,000+"). */
export async function generateMetadata(): Promise<Metadata> {
  const { practiceQuestions } = await getContentCounts();
  return {
  title: 'MCQ Practice — Samyak CEE Mastery',
  description: `Practice ${withCount(practiceQuestions, 'MCQs')} with detailed explanations. Improve accuracy and master all topics for CEE 2026 medical entrance exam.`,
  alternates: {
    canonical: '/practice',
  },
  openGraph: {
    title: 'MCQ Practice',
    description: `Master medical entrance with ${withCount(practiceQuestions, 'practice questions')}`,
    url: '/practice',
    type: 'website',
    images: [
      {
        url: '/assets/images/app_logo.png',
        width: 1200,
        height: 630,
        alt: 'MCQ Practice — Samyak CEE Mastery',
      },
    ],
  },
  };
}

export default function PracticePage() {
  return (
    <Suspense fallback={null}>
      <PracticePageClient />
    </Suspense>
  );
}
