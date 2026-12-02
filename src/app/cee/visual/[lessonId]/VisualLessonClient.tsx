'use client';

/**
 * A published visual lesson for a signed-in, enrolled student. The browser
 * only reports what happened; progress shown here always comes back from the
 * server.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import LessonSections from '@/components/visual-player/LessonSections';
import VisualPlayerShell, { type PlayerEventDraft } from '@/components/visual-player/VisualPlayerShell';
import VisualQuizPanel, { type GradedView, type Revisit } from '@/components/visual-player/VisualQuizPanel';
import PracticePanel, { serverCheck, usePractice, type PracticeCheck } from './PracticePanel';
import { describeMissing } from '@/components/visual-player/completionCopy';
import { EventQueue, resultForStatus } from '@/lib/cee-visual/eventQueue';
import type { PlayerEvent, ResolvedVisual } from '@/lib/cee-visual/schemas';
import type { ProgressView, StudentLessonView } from '@/lib/cee-visual/service.server';

const FLUSH_MS = 3000;

/** Where the page sends what happened and gets progress back: the lesson API, or (previews only) the page itself. */
export interface LessonBackend {
  sendEvents(events: PlayerEvent[], opts?: { keepalive?: boolean }): Promise<{ status: number; progress?: ProgressView }>;
  submitAttempt(answers: { questionRevisionId: string; choice: string | null }[], idempotencyKey: string): Promise<{ graded: GradedView; progress: ProgressView }>;
  practiceCheck: PracticeCheck;
  /** Fresh signed URLs, after the old ones expired. */
  refreshVisual(): Promise<ResolvedVisual | null>;
}

export function httpLessonBackend(lessonId: string): LessonBackend {
  const base = `/api/v1/cee/me/lessons/${lessonId}`;
  return {
    async sendEvents(events, opts) {
      const res = await fetch(`${base}/events`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ events }),
        keepalive: opts?.keepalive,
      });
      if (!res.ok || opts?.keepalive) return { status: res.status };
      const body = (await res.json()) as { data: { progress: ProgressView } };
      return { status: res.status, progress: body.data.progress };
    },
    async submitAttempt(answers, idempotencyKey) {
      const res = await fetch(`${base}/attempts`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({ answers }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message ?? 'Your answers weren’t sent. Try again.');
      return { graded: body.data as GradedView, progress: body.data.progress as ProgressView };
    },
    practiceCheck: serverCheck(lessonId),
    async refreshVisual() {
      const r = await fetch(`/api/v1/cee/lessons/${lessonId}/manifest`);
      const b = r.ok ? await r.json() : null;
      return (b?.data?.visual as ResolvedVisual | undefined) ?? null;
    },
  };
}

export default function VisualLessonClient({
  lesson,
  initialVisual,
  initialProgress,
  backend: givenBackend,
  banner,
  footer,
}: {
  lesson: StudentLessonView;
  initialVisual: ResolvedVisual | null;
  initialProgress: ProgressView;
  /** Defaults to the lesson API. */
  backend?: LessonBackend;
  /** Shown above the lesson (previews: what this page is). */
  banner?: ReactNode;
  /** Shown under the visual (e.g. the model's credit line). */
  footer?: ReactNode;
}) {
  const backend = useMemo(() => givenBackend ?? httpLessonBackend(lesson.id), [givenBackend, lesson.id]);
  const [progress, setProgress] = useState(initialProgress);
  const [visual, setVisual] = useState(initialVisual);
  const refreshed = useRef(false);
  const [in3D, setIn3D] = useState(false);
  const hasPractice = lesson.practice.length > 0 && visual?.manifest.kind === 'MODEL_3D';
  const partLabel = useCallback((id: string) => visual?.manifest.hotspots.find((h) => h.id === id)?.label ?? 'part', [visual]);
  const practice = usePractice(lesson.practice, backend.practiceCheck, partLabel);

  // Sections read on this visit, plus required sections the server no longer lists as missing.
  // (The server only tracks required sections, so optional ones show as read only once read here.)
  const [readNow, setReadNow] = useState<Set<string>>(new Set());
  const readKeys = useMemo(() => {
    const missing = new Set(progress.missing);
    const s = new Set(readNow);
    for (const sec of lesson.content.sections) if (sec.required && !missing.has(`SECTION:${sec.key}`)) s.add(sec.key);
    return s;
  }, [progress, readNow, lesson.content.sections]);

  const queue = useMemo(
    () =>
      new EventQueue({
        send: async (events: PlayerEvent[]) => {
          const res = await backend.sendEvents(events);
          if (res.progress) setProgress(res.progress);
          return resultForStatus(res.status);
        },
      }),
    [backend]
  );

  const report = useCallback((d: PlayerEventDraft) => queue.push(d), [queue]);

  // Opened, then flush on a timer, and once more as the page goes away.
  useEffect(() => {
    queue.push({ type: 'LESSON_OPENED', payload: {} });
    let timer: number;
    const tick = async () => {
      if (queue.size > 0) await queue.flush();
      timer = window.setTimeout(tick, Math.max(FLUSH_MS, queue.backoffMs));
    };
    timer = window.setTimeout(tick, 500);
    const flushOnHide = () => {
      if (document.visibilityState !== 'hidden' || queue.size === 0) return;
      const events = queue.drain();
      void backend.sendEvents(events, { keepalive: true }).catch(() => undefined);
    };
    document.addEventListener('visibilitychange', flushOnHide);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', flushOnHide);
    };
  }, [queue, backend]);

  const onEvent = useCallback(
    (e: PlayerEventDraft) => {
      report(e);
      // Signed URLs last 10 minutes; if the 2D image was opened later than that, fetch fresh ones once.
      if (e.type === 'PLAYER_ERROR' && e.payload.code === 'FALLBACK_LOAD_FAILED' && !refreshed.current) {
        refreshed.current = true;
        void backend
          .refreshVisual()
          .then((v) => v && setVisual(v))
          .catch(() => undefined);
      }
    },
    [report, backend]
  );

  const onRead = useCallback(
    (key: string) => {
      setReadNow((s) => new Set(s).add(key));
      report({ type: 'SECTION_READ', payload: { sectionKey: key } });
    },
    [report]
  );

  const submit = useCallback(
    async (answers: { questionRevisionId: string; choice: string | null }[], idempotencyKey: string): Promise<GradedView> => {
      await queue.flush(); // let the server see the latest activity first
      const { graded, progress: next } = await backend.submitAttempt(answers, idempotencyKey);
      setProgress(next);
      return graded;
    },
    [backend, queue]
  );

  // "Review this scene": jump the player to the scene the question tests, and bring it into view.
  const playerRef = useRef<HTMLDivElement>(null);
  const [goTo, setGoTo] = useState<{ sequenceKey: string; stepIndex: number; nonce: number } | null>(null);
  const sceneName = useCallback(
    (r: Revisit) => {
      const seq = visual?.manifest.sequences.find((x) => x.key === r.sequenceKey);
      const st = seq?.steps[r.stepIndex];
      return st ? `${r.stepIndex + 1}. ${st.title ?? st.caption.slice(0, 60)}` : null;
    },
    [visual]
  );
  const revisit = useCallback((r: Revisit) => {
    setGoTo((g) => ({ ...r, nonce: (g?.nonce ?? 0) + 1 }));
    const el = playerRef.current;
    if (el) {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      el.focus({ preventScroll: true });
    }
  }, []);

  const complete = progress.state === 'COMPLETED';

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      {banner}
      <header className="max-w-3xl">
        <h1 className="text-2xl font-bold text-foreground sm:text-3xl">{lesson.title}</h1>
        <p className="mt-2 text-muted-foreground">{lesson.content.summary}</p>
        {lesson.objectives.length > 0 && (
          <section className="mt-4" aria-labelledby="objectives-h">
            <h2 id="objectives-h" className="text-sm font-semibold text-foreground">
              What you’ll learn
            </h2>
            <ul className="mt-2 space-y-1 text-sm">
              {lesson.objectives.map((o) => {
                const met = progress.objectivesMet.includes(o.id);
                return (
                  <li key={o.id} className="flex gap-2">
                    <span aria-hidden className={met ? 'text-success-strong' : 'text-muted-foreground'}>
                      {met ? '✓' : '○'}
                    </span>
                    <span className="text-foreground">
                      {o.text}
                      {met && <span className="sr-only"> (done)</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </header>

      {visual ? (
        <div className="mt-6 scroll-mt-20 outline-none" ref={playerRef} tabIndex={-1} aria-label="Interactive visual">
          <VisualPlayerShell
            visual={visual}
            onEvent={onEvent}
            serverCompleted={complete}
            practice={hasPractice ? practice.hooks : undefined}
            onViewChange={setIn3D}
            goTo={goTo}
          />
          {hasPractice && <PracticePanel tasks={lesson.practice} in3D={in3D} practice={practice} />}
          {footer}
        </div>
      ) : null}

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex flex-col gap-6">
          <LessonSections content={lesson.content} readKeys={readKeys} onRead={onRead} />
          <VisualQuizPanel questions={lesson.questions} submit={submit} revisitLabel={sceneName} onRevisit={revisit} />
        </div>
        <aside>
          <section aria-live="polite" className="rounded-xl border border-border bg-card p-4 lg:sticky lg:top-24">
            <h2 className="text-sm font-semibold text-foreground">Your progress</h2>
            {complete ? (
              <p className="mt-2 text-sm font-medium text-success-strong">Lesson complete.</p>
            ) : (
              <>
                <p className="mt-2 text-sm text-muted-foreground">To finish this lesson:</p>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-foreground">
                  {progress.missing.map((m) => (
                    <li key={m}>{describeMissing(m, lesson.content, visual?.manifest ?? null)}</li>
                  ))}
                </ul>
              </>
            )}
            {progress.bestScorePercent !== null && (
              <p className="mt-3 text-sm text-muted-foreground">Best score: {Math.round(progress.bestScorePercent)}%</p>
            )}
          </section>
        </aside>
      </div>
    </main>
  );
}
