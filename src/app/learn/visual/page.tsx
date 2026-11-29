import React from 'react';
import type { Metadata } from 'next';
import { CANONICAL_LESSONS_LIST } from '@/lib/cee/visual/canonicalLessons';
import VisualStudioDiscoveryClient from './components/VisualStudioDiscoveryClient';

export const metadata: Metadata = {
  title: 'CEE 3D Visual Intelligence Studio — Samyak Guru CEE Mastery',
  description:
    'Interactive 3D physiological simulations, anatomical landmark explorers, and MEC CEE Entrance exam drills.',
};

export default function VisualStudioDiscoveryPage() {
  return <VisualStudioDiscoveryClient lessons={CANONICAL_LESSONS_LIST} />;
}
