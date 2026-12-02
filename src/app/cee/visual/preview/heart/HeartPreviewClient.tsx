'use client';

/**
 * The real student lesson page (VisualLessonClient) with the draft Human Heart
 * lesson. The only difference from a published lesson is the backend: events,
 * answers and practice are handled on this page with the server's own
 * completion rules, and nothing is saved.
 */
import { useState } from 'react';
import VisualLessonClient, { type LessonBackend } from '../../[lessonId]/VisualLessonClient';
import {
  HEART_ATTRIBUTION,
  HEART_DRAFT_STATUS,
  HEART_REFERENCES,
  createHeartPreviewBackend,
  heartStudentLesson,
  heartVisual,
} from '@/lib/cee-visual/pilot/heartLab';

// The page's own banner says this is a draft, so the player doesn't repeat it.
const previewVisual = { ...heartVisual, fixtureNotice: undefined };

export default function HeartPreviewClient() {
  const [{ backend, initialProgress }] = useState(() => {
    const b = createHeartPreviewBackend();
    const backend: LessonBackend = {
      sendEvents: (events) => b.sendEvents(events),
      submitAttempt: (answers) => b.submitAttempt(answers),
      practiceCheck: (taskId, hotspotId) => b.practiceCheck(taskId, hotspotId),
      refreshVisual: async () => previewVisual,
    };
    return { backend, initialProgress: b.initialProgress };
  });

  return (
    <VisualLessonClient
      lesson={heartStudentLesson}
      initialVisual={previewVisual}
      initialProgress={initialProgress}
      backend={backend}
      banner={
        <div
          className="mb-6 rounded-xl border border-warning bg-warning-light px-4 py-3 text-sm text-foreground"
          role="note"
        >
          <p className="font-semibold">Preview of a draft lesson</p>
          <p className="mt-1">
            This is the student lesson page with the draft Human Heart content. The text, questions
            and animations await expert review, and the 3D model awaits rights review. Students
            can’t see this page, and nothing you do here is saved.
          </p>
        </div>
      }
      footer={
        <div className="mt-4 space-y-3 text-xs text-muted-foreground">
          <p>
            3D model:{' '}
            <a
              href={HEART_ATTRIBUTION.sourceUrl}
              className="underline underline-offset-2 hover:text-foreground"
              rel="noopener noreferrer"
              target="_blank"
            >
              {HEART_ATTRIBUTION.credit}
            </a>{' '}
            (
            <a
              href={HEART_ATTRIBUTION.licenceUrl}
              className="underline underline-offset-2 hover:text-foreground"
              rel="noopener noreferrer"
              target="_blank"
            >
              licence
            </a>
            ). {HEART_ATTRIBUTION.changes}
          </p>
          <details className="rounded-lg border border-border bg-card p-3 text-sm">
            <summary className="cursor-pointer font-medium text-foreground">
              For reviewers: status and sources
            </summary>
            <p className="mt-2 text-muted-foreground">{HEART_DRAFT_STATUS}</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {HEART_REFERENCES.map((r) => (
                <li key={r.url}>
                  <a
                    href={r.url}
                    className="underline underline-offset-2 hover:text-foreground"
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    {r.title}
                  </a>
                </li>
              ))}
            </ul>
          </details>
        </div>
      }
    />
  );
}
