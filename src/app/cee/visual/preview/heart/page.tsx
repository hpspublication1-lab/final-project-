import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { labEnabled } from '../../lab/labEnabled';
import HeartPreviewClient from './HeartPreviewClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Human heart (draft lesson preview)',
  robots: { index: false, follow: false },
};

/** The Human Heart pilot as students would see it. Previews and local development only; production answers 404. */
export default function HeartLessonPreviewPage() {
  if (!labEnabled()) notFound();
  return <HeartPreviewClient />;
}
