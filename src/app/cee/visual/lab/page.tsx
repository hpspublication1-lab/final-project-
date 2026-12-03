import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import LabClient from './LabClient';
import { labEnabled } from './labEnabled';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Visual player lab',
  robots: { index: false, follow: false },
};

export default function VisualPlayerLabPage() {
  if (!labEnabled()) notFound();
  return <LabClient />;
}
