import React from 'react';
import VisualLessonEditorClient from './components/VisualLessonEditorClient';

export const metadata = {
  title: 'CEE Visual Lesson Editor — Samyak Admin',
  description: 'Author and edit visual simulations, manifests, hotspots, and CEE entrance questions.',
};

export default async function VisualLessonEditorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <VisualLessonEditorClient lessonId={id} />;
}
