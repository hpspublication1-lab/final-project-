import React from 'react';
import type { Metadata } from 'next';
import ProgressPageClient from './components/ProgressPageClient';

export const metadata: Metadata = {
  title: 'My Progress & Learning Intelligence — Samyak CEE',
  description: 'Detailed study analytics, chapter mastery diagnostic, and personalized target score predictions on Samyak CEE.',
  robots: { index: false, follow: false },
};

export default function ProgressPage() {
  return <ProgressPageClient />;
}
