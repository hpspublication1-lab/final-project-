'use client';

/**
 * "Find the part" practice (blueprint: hotspot identification). The student is
 * asked for a part and clicks it in the 3D model; the server says whether it
 * was right and only then which part it was. Practice only: it never changes
 * progress. It needs the 3D view, and says so plainly when that isn't showing
 * (WCAG 1.1.1's exception for tests that would be invalid as text).
 */
import { useCallback, useMemo, useState } from 'react';
import type { PracticeHooks } from '@/components/visual-player/VisualPlayerShell';

interface Task {
  id: string;
  prompt: string;
}
export interface PracticeResult {
  correct: boolean;
  correctHotspotId: string;
  explanation: string | null;
}
type Result = PracticeResult;
export type PracticeCheck = (taskId: string, hotspotId: string | null) => Promise<PracticeResult>;

/** The real check: the server compares the click with the answer it alone holds. */
export function serverCheck(lessonId: string): PracticeCheck {
  return async (taskId, hotspotId) => {
    const res = await fetch(`/api/v1/cee/me/lessons/${lessonId}/practice`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'idempotency-key': `practice-${crypto.randomUUID()}` },
      body: JSON.stringify({ taskId, hotspotId }),
    });
    const body = (await res.json()) as { data?: PracticeResult; error?: { message: string } };
    if (!res.ok || !body.data) throw new Error(body.error?.message ?? `The server answered ${res.status}.`);
    return body.data;
  };
}
type Phase = { name: 'idle' } | { name: 'asking'; index: number; busy: boolean; error: string | null } | { name: 'answered'; index: number; result: Result } | { name: 'done' };

export function usePractice(tasks: Task[], check: PracticeCheck, partLabel: (hotspotId: string) => string) {
  const [phase, setPhase] = useState<Phase>({ name: 'idle' });
  const [firstTry, setFirstTry] = useState<Record<string, boolean>>({});

  const submit = useCallback(
    async (index: number, hotspotId: string | null) => {
      setPhase({ name: 'asking', index, busy: true, error: null });
      try {
        const result = await check(tasks[index].id, hotspotId);
        setFirstTry((f) => (tasks[index].id in f ? f : { ...f, [tasks[index].id]: result.correct }));
        setPhase({ name: 'answered', index, result });
      } catch (e) {
        setPhase({ name: 'asking', index, busy: false, error: e instanceof Error ? e.message : String(e) });
      }
    },
    [check, tasks]
  );

  const hooks: PracticeHooks | undefined = useMemo(() => {
    if (phase.name !== 'asking' && phase.name !== 'answered') return undefined;
    return {
      prompt: tasks[phase.index].prompt,
      reveal: phase.name === 'answered' ? phase.result.correctHotspotId : null,
      onPick: (hotspotId) => {
        if (phase.name === 'asking' && !phase.busy) void submit(phase.index, hotspotId);
      },
    };
  }, [phase, tasks, submit]);

  const start = () => {
    setFirstTry({});
    setPhase({ name: 'asking', index: 0, busy: false, error: null });
  };
  const next = (index: number) => setPhase(index + 1 < tasks.length ? { name: 'asking', index: index + 1, busy: false, error: null } : { name: 'done' });
  const stop = () => setPhase({ name: 'idle' });

  return { phase, hooks, start, next, stop, firstTry, partLabel };
}

export default function PracticePanel({ tasks, in3D, practice }: { tasks: Task[]; in3D: boolean; practice: ReturnType<typeof usePractice> }) {
  const { phase, start, next, stop, firstTry, partLabel } = practice;
  const found = Object.values(firstTry).filter(Boolean).length;
  const btn = 'rounded-lg px-3 py-1.5 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary';
  const primary = `${btn} bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50`;
  const secondary = `${btn} border border-border text-foreground hover:bg-muted`;

  return (
    <section aria-labelledby="practice-h" className="mt-3 rounded-xl border border-border bg-card p-4">
      <h2 id="practice-h" className="text-sm font-semibold text-foreground">
        Practice: find the part
      </h2>
      <div aria-live="polite" className="mt-1 space-y-2 text-sm">
        {phase.name === 'idle' && (
          <>
            <p className="text-muted-foreground">
              {tasks.length} {tasks.length === 1 ? 'task' : 'tasks'}. You’re asked for a part and click it in the 3D model. Practice only: it doesn’t change your progress.
            </p>
            {in3D ? (
              <button type="button" className={primary} onClick={start}>
                Start practice
              </button>
            ) : (
              <p>This practice needs the 3D view, which isn’t showing here. It doesn’t count toward finishing the lesson.</p>
            )}
          </>
        )}

        {phase.name === 'asking' && (
          <>
            <p className="text-foreground">
              <span className="text-muted-foreground">
                Task {phase.index + 1} of {tasks.length}:{' '}
              </span>
              <span className="font-semibold">{tasks[phase.index].prompt}</span>
            </p>
            {!in3D ? (
              <p>The 3D view isn’t showing, so this task can’t be answered here.</p>
            ) : phase.busy ? (
              <p className="text-muted-foreground">Checking…</p>
            ) : (
              <p className="text-muted-foreground">Click it in the 3D model above. Layers can be switched off to reach parts inside.</p>
            )}
            {phase.error && (
              <p role="alert" className="text-error-strong">
                That couldn’t be checked: {phase.error} Click the part again.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="button" className={secondary} onClick={() => next(phase.index)} disabled={phase.busy}>
                Skip
              </button>
              <button type="button" className={secondary} onClick={stop} disabled={phase.busy}>
                Stop practice
              </button>
            </div>
          </>
        )}

        {phase.name === 'answered' && (
          <>
            <p className={phase.result.correct ? 'font-semibold text-success-strong' : 'font-semibold text-foreground'}>
              {phase.result.correct ? 'Correct.' : `Not quite. The highlighted part is the ${partLabel(phase.result.correctHotspotId).toLowerCase()}.`}
            </p>
            {phase.result.explanation && <p className="text-muted-foreground">{phase.result.explanation}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="button" className={primary} onClick={() => next(phase.index)}>
                {phase.index + 1 < tasks.length ? 'Next task' : 'See how you did'}
              </button>
              <button type="button" className={secondary} onClick={stop}>
                Stop practice
              </button>
            </div>
          </>
        )}

        {phase.name === 'done' && (
          <>
            <p className="text-foreground">
              You found {found} of {tasks.length} on the first try.
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={primary} onClick={start}>
                Practise again
              </button>
              <button type="button" className={secondary} onClick={stop}>
                Close
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
