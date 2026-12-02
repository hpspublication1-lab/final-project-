import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { getContentCounts } from '@/lib/content/contentCountsServer';
import { withCount } from '@/lib/content/contentCountLabels';
import QuestionBankRouterClient from './components/QuestionBankRouterClient';

/** The CEE question count is real (it said "15,000+"). */
export async function generateMetadata(): Promise<Metadata> {
  const { practiceQuestions } = await getContentCounts();
  return {
  title: 'Question Bank (SEE Class 10 & CEE Medical) — Samyak Learning',
  description: `Comprehensive question repositories for SEE Board Exam (1, 2, 3, 4 Marks with model solutions) and CEE Medical Entrance Exam (${withCount(practiceQuestions, 'topic-wise MCQs')}).`,
  alternates: {
    canonical: '/question-bank',
  },
  };
}

export default function QuestionBankGlobalPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" /></div>}>
      <QuestionBankRouterClient />
    </Suspense>
  );
}
