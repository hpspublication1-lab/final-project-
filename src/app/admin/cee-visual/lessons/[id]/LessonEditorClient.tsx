'use client';

/**
 * One lesson in the CMS: edit the draft (text, sections, questions), submit
 * it for review, follow the six review gates, start a new revision, publish.
 * The server decides what's allowed; this screen only offers what it says.
 */
import Link from 'next/link';
import LessonVisuals, { type AttachedVisual } from './LessonVisuals';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessNotice,
  buttonPrimary,
  buttonSecondary,
  ceeAdmin,
  CeeAdminError,
  GATE_LABEL,
  inputClass,
  PageShell,
  StatusBadge,
  useCeeData,
} from '../../shared';

interface Section {
  key: string;
  heading: string;
  body: string;
  required: boolean;
}
interface DraftContent {
  schemaVersion: '1.0';
  summary: string;
  sections: Section[];
  objectiveIds: string[];
  completion: { requireSequenceKey?: string; minScorePercent?: number };
}
interface Detail {
  lesson: { id: string; slug: string; title: string; program: string; topic: { id: string; path: string[] } | null };
  revisions: { id: string; number: number; status: string; createdAt: string; submittedAt: string | null }[];
  latest: { id: string; number: number; status: string; content: Partial<DraftContent>; updatedAt: string; createdBy: string } | null;
  questions: { id: string; stem: string; options: string[]; answerKey: string; rationale: string; status: string; objectiveId: string | null; revisitStep: number | null }[];
  /** The main visual's guided-tour steps, for "Review this scene" links. */
  scenes: { index: number; title: string }[];
  objectives: Objective[];
  practiceTasks: { id: string; prompt: string; targetHotspotId: string; targetLabel: string | null; explanation: string | null }[];
  practiceParts: { id: string; label: string }[] | null;
  reviews: { requestId: string; gate: string; status: string; decision: { decision: string; comments: string | null; decidedAt: string } | null }[];
  publications: { id: string; revisionId: string; publishedAt: string; active: boolean }[];
  attached: AttachedVisual[];
  permissions: { edit: boolean; publish: boolean; archive: boolean };
}

interface Objective {
  id: string;
  code: string;
  text: string;
  nodeTitle: string;
}

const normalise = (c: Partial<DraftContent> | undefined): DraftContent => ({
  schemaVersion: '1.0',
  summary: c?.summary ?? '',
  sections: (c?.sections ?? []).map((s) => ({ ...s, required: s.required ?? true })),
  objectiveIds: c?.objectiveIds ?? [],
  completion: c?.completion ?? {},
});

const sectionKey = (heading: string, taken: Set<string>) => {
  const base = heading.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 56) || 'section';
  let k = base;
  for (let i = 2; taken.has(k); i++) k = `${base}-${i}`;
  return k;
};

const errorText = (e: unknown) => {
  if (!(e instanceof CeeAdminError)) return String(e);
  const issues = (e.details.issues as { path: string; message: string }[] | undefined) ?? [];
  return issues.length ? `${e.message} ${issues.map((i) => `${i.path || 'lesson'}: ${i.message}`).join('; ')}` : e.message;
};

export default function LessonEditorClient({ lessonId }: { lessonId: string }) {
  const detail = useCeeData<Detail>(`/lessons/${lessonId}`);
  const d = detail.data;
  const latest = d?.latest ?? null;
  const editable = Boolean(latest && latest.status === 'DRAFT' && d?.permissions.edit);
  const available = d?.objectives ?? [];
  const objectiveById = new Map(available.map((o) => [o.id, o]));
  // Questions can only point at objectives the server has saved for this draft.
  const [savedObjectives, setSavedObjectives] = useState<string[]>([]);
  const savedObjectiveIds = savedObjectives.filter((id) => objectiveById.has(id));
  const linkedObjectives = new Set((d?.questions ?? []).map((x) => x.objectiveId).filter(Boolean));

  const [content, setContent] = useState<DraftContent>(normalise(undefined));
  const [baseUpdatedAt, setBaseUpdatedAt] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const publishKey = useRef<string | null>(null);

  // Which saved version of the revision the editor's text came from. Every action
  // reloads the lesson; a reload of what is already here must never replace text
  // the editor hasn't saved yet.
  const synced = useRef<{ id: string; updatedAt: string } | null>(null);
  const dirtyRef = useRef(false);
  dirtyRef.current = dirty;
  useEffect(() => {
    if (!latest) return;
    const sameRevision = synced.current?.id === latest.id;
    if (sameRevision && synced.current?.updatedAt === latest.updatedAt) return; // nothing new on the server
    if (sameRevision && dirtyRef.current) return; // saved elsewhere: keep local edits; saving will report the conflict
    synced.current = { id: latest.id, updatedAt: latest.updatedAt };
    setContent(normalise(latest.content));
    setSavedObjectives(normalise(latest.content).objectiveIds);
    setBaseUpdatedAt(latest.updatedAt);
    setDirty(false);
  }, [latest]);

  const edit = (next: Partial<DraftContent>) => {
    setContent((c) => ({ ...c, ...next }));
    setDirty(true);
  };
  const toggleObjective = (id: string, on: boolean) => {
    const chosen = new Set(content.objectiveIds);
    if (on) chosen.add(id);
    else chosen.delete(id);
    // Keep syllabus order, so students see them in the order the syllabus lists them.
    edit({ objectiveIds: available.filter((o) => chosen.has(o.id)).map((o) => o.id) });
  };
  const editSection = (i: number, next: Partial<Section>) =>
    edit({ sections: content.sections.map((s, j) => (j === i ? { ...s, ...next } : s)) });
  const moveSection = (i: number, by: number) => {
    const s = [...content.sections];
    const j = i + by;
    if (j < 0 || j >= s.length) return;
    [s[i], s[j]] = [s[j], s[i]];
    edit({ sections: s });
  };

  const run = async (label: string, fn: () => Promise<string | void>) => {
    setBusy(label);
    setMessage(null);
    try {
      const text = await fn();
      if (text) setMessage({ tone: 'ok', text });
    } catch (e) {
      setMessage({ tone: 'error', text: errorText(e) });
    } finally {
      setBusy(null);
    }
  };

  const save = () =>
    run('save', async () => {
      if (!latest || !baseUpdatedAt) return;
      try {
        const r = await ceeAdmin<{ updatedAt: string }>(`/lesson-revisions/${latest.id}`, { method: 'PATCH', json: { content, baseUpdatedAt } });
        setBaseUpdatedAt(r.updatedAt);
        synced.current = { id: latest.id, updatedAt: r.updatedAt };
        setSavedObjectives(content.objectiveIds);
        setDirty(false);
        return `Saved at ${new Date(r.updatedAt).toLocaleTimeString()}.`;
      } catch (e) {
        if (e instanceof CeeAdminError && e.code === 'REVISION_CONFLICT') {
          throw new CeeAdminError('Someone else saved this draft after you opened it. Copy your changes, then reload to see theirs.', e.code, e.status);
        }
        throw e;
      }
    });

  const blankQuestion = { stem: '', options: ['', '', '', ''], answerKey: 'A', rationale: '', objectiveId: '' };
  const [q, setQ] = useState(blankQuestion);
  const blankPractice = { prompt: '', targetHotspotId: '', explanation: '' };
  const [pt, setPt] = useState(blankPractice);
  const addPractice = () =>
    run('practice', async () => {
      if (!latest) return;
      await ceeAdmin(`/lesson-revisions/${latest.id}/practice`, {
        method: 'POST',
        json: { prompt: pt.prompt.trim(), targetHotspotId: pt.targetHotspotId, ...(pt.explanation.trim() ? { explanation: pt.explanation.trim() } : {}) },
      });
      setPt(blankPractice);
      await detail.reload();
      return 'Practice task added.';
    });
  const removePractice = (taskId: string) =>
    run('practice', async () => {
      if (!latest) return;
      await ceeAdmin(`/lesson-revisions/${latest.id}/practice/${taskId}`, { method: 'DELETE' });
      await detail.reload();
      return 'Practice task removed.';
    });

  const addQuestion = () =>
    run('question', async () => {
      if (!latest) return;
      await ceeAdmin(`/lesson-revisions/${latest.id}/questions`, {
        method: 'POST',
        json: { ...q, options: q.options.map((o) => o.trim()), objectiveId: q.objectiveId || null },
      });
      setQ(blankQuestion);
      await detail.reload();
      return 'Question added.';
    });
  const setScene = (id: string, revisitStep: number | null) =>
    run('scene', async () => {
      if (!latest) return;
      await ceeAdmin(`/lesson-revisions/${latest.id}/questions/${id}`, { method: 'PATCH', json: { revisitStep } });
      await detail.reload();
      return revisitStep === null ? 'The question no longer links to a scene.' : `A wrong answer will offer scene ${revisitStep + 1} to review.`;
    });
  const removeQuestion = (id: string) =>
    run('remove', async () => {
      if (!latest) return;
      await ceeAdmin(`/lesson-revisions/${latest.id}/questions/${id}`, { method: 'DELETE' });
      await detail.reload();
      return 'Question removed from this draft.';
    });

  const submit = () =>
    run('submit', async () => {
      if (!latest) return;
      if (dirty) throw new CeeAdminError('Save your changes before submitting.', 'UNSAVED', 0);
      await ceeAdmin(`/lesson-revisions/${latest.id}/submit`, { method: 'POST' });
      await detail.reload();
      return 'Submitted. Reviewers can now see this revision.';
    });

  const newRevision = () =>
    run('revision', async () => {
      const r = await ceeAdmin<{ number: number }>(`/lessons/${lessonId}/revisions`, { method: 'POST' });
      await detail.reload();
      return `Revision ${r.number} started as a draft.`;
    });

  const publish = () =>
    run('publish', async () => {
      if (!latest) return;
      publishKey.current ??= `pub_${crypto.randomUUID().replace(/-/g, '')}`;
      await ceeAdmin('/publications', { method: 'POST', json: { revisionId: latest.id }, headers: { 'Idempotency-Key': publishKey.current } });
      publishKey.current = null;
      await detail.reload();
      return 'Published. Students can open this revision now.';
    });

  const [offline, setOffline] = useState<{ open: boolean; reason: string }>({ open: false, reason: '' });
  const takeOffline = (publicationId: string) =>
    run('archive', async () => {
      await ceeAdmin(`/publications/${publicationId}/archive`, { method: 'POST', json: { reason: offline.reason.trim() } });
      setOffline({ open: false, reason: '' });
      await detail.reload();
      return 'Taken offline. Students can no longer open this lesson; their progress is kept. To bring it back, start a new revision and send it through review.';
    });

  const approvedGates = useMemo(() => (d?.reviews ?? []).filter((r) => r.decision?.decision === 'APPROVE').length, [d?.reviews]);
  const active = d?.publications.find((p) => p.active);

  if (detail.error) {
    return (
      <PageShell title="Lesson" description="">
        <AccessNotice error={detail.error} />
      </PageShell>
    );
  }
  if (!d) {
    return (
      <PageShell title="Lesson" description="Loading…">
        <p className="text-sm text-muted-foreground">Loading…</p>
      </PageShell>
    );
  }

  return (
    <PageShell
      title={d.lesson.title}
      description={d.lesson.topic ? d.lesson.topic.path.join(' › ') : 'Not mapped to a syllabus topic'}
      actions={
        <>
          {active && (
            <Link href={`/cee/visual/${d.lesson.id}`} target="_blank" className={buttonSecondary}>
              View as student
            </Link>
          )}
          <Link href="/admin/cee-visual/lessons" className={buttonSecondary}>
            All lessons
          </Link>
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-3 text-sm">
        {latest && (
          <>
            <span className="font-medium">Revision {latest.number}</span>
            <StatusBadge status={latest.status} />
          </>
        )}
        {active && <span className="text-muted-foreground">Live since {new Date(active.publishedAt).toLocaleDateString()}</span>}
      </div>

      {message && (
        <p role={message.tone === 'error' ? 'alert' : 'status'} className={`rounded-lg border px-4 py-3 text-sm ${message.tone === 'error' ? 'border-error bg-error-light' : 'border-success bg-success-light'}`}>
          {message.text}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <section className="rounded-xl border border-border bg-card p-5 space-y-4" aria-labelledby="content-h">
            <div className="flex items-center justify-between gap-3">
              <h2 id="content-h" className="text-lg font-semibold">
                Lesson text
              </h2>
              {editable && (
                <button type="button" className={buttonPrimary} onClick={save} disabled={busy !== null || !dirty}>
                  {busy === 'save' ? 'Saving…' : dirty ? 'Save draft' : 'Saved'}
                </button>
              )}
            </div>
            {!editable && latest && (
              <p className="text-sm text-muted-foreground">
                {latest.status === 'DRAFT' ? 'You can read this draft but not edit it.' : 'This revision is locked. Start a new revision to change anything.'}
              </p>
            )}
            <label className="block space-y-1">
              <span className="text-sm font-medium">Summary</span>
              <textarea className={inputClass} rows={3} maxLength={2000} readOnly={!editable} value={content.summary} onChange={(e) => edit({ summary: e.target.value })} />
            </label>

            {content.sections.map((s, i) => (
              <fieldset key={s.key} className="rounded-lg border border-border p-4 space-y-3">
                <legend className="px-1 text-sm font-medium">Section {i + 1}</legend>
                <input className={inputClass} aria-label={`Section ${i + 1} heading`} readOnly={!editable} maxLength={200} value={s.heading} onChange={(e) => editSection(i, { heading: e.target.value })} />
                <textarea
                  className={inputClass}
                  aria-label={`Section ${i + 1} text (Markdown)`}
                  rows={6}
                  readOnly={!editable}
                  maxLength={20000}
                  value={s.body}
                  onChange={(e) => editSection(i, { body: e.target.value })}
                />
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <label className="inline-flex items-center gap-2">
                    <input type="checkbox" disabled={!editable} checked={s.required} onChange={(e) => editSection(i, { required: e.target.checked })} />
                    Students must read this to complete the lesson
                  </label>
                  {editable && (
                    <span className="ml-auto flex gap-2">
                      <button type="button" className={buttonSecondary} onClick={() => moveSection(i, -1)} disabled={i === 0}>
                        Move up
                      </button>
                      <button type="button" className={buttonSecondary} onClick={() => moveSection(i, 1)} disabled={i === content.sections.length - 1}>
                        Move down
                      </button>
                      <button type="button" className={buttonSecondary} onClick={() => edit({ sections: content.sections.filter((_, j) => j !== i) })}>
                        Remove
                      </button>
                    </span>
                  )}
                </div>
              </fieldset>
            ))}
            {editable && (
              <button
                type="button"
                className={buttonSecondary}
                onClick={() =>
                  edit({ sections: [...content.sections, { key: sectionKey(`section-${content.sections.length + 1}`, new Set(content.sections.map((s) => s.key))), heading: '', body: '', required: true }] })
                }
              >
                Add section
              </button>
            )}

            <label className="block space-y-1 max-w-xs">
              <span className="text-sm font-medium">Pass mark for the questions (optional, %)</span>
              <input
                className={inputClass}
                type="number"
                min={0}
                max={100}
                readOnly={!editable}
                value={content.completion.minScorePercent ?? ''}
                onChange={(e) => edit({ completion: { ...content.completion, minScorePercent: e.target.value === '' ? undefined : Number(e.target.value) } })}
              />
            </label>
          </section>

          <section className="rounded-xl border border-border bg-card p-5 space-y-3" aria-labelledby="obj-h">
            <h2 id="obj-h" className="text-lg font-semibold">
              Learning objectives
            </h2>
            <p className="text-sm text-muted-foreground">
              Students see the ticked objectives at the top of the lesson. An objective counts as met when they answer every question linked to it correctly, or, if no question is linked, when they complete the lesson.
            </p>
            {available.length === 0 ? (
              <p className="text-sm">
                {d.lesson.topic ? 'No objectives are written for this topic yet. ' : 'Map this lesson to a syllabus topic first. '}
                Objectives are written on the{' '}
                <Link href="/admin/cee-visual/curriculum" className="text-primary underline">
                  Syllabus page
                </Link>
                , under the chapter or topic they belong to.
              </p>
            ) : (
              <ul className="space-y-2">
                {available.map((o, i) => (
                  <li key={o.id}>
                    {(i === 0 || available[i - 1].nodeTitle !== o.nodeTitle) && <p className="mt-2 text-xs font-medium text-muted-foreground">{o.nodeTitle}</p>}
                    <label className="flex items-start gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="mt-1"
                        checked={content.objectiveIds.includes(o.id)}
                        disabled={!editable || (linkedObjectives.has(o.id) && content.objectiveIds.includes(o.id))}
                        title={linkedObjectives.has(o.id) ? 'A question in this draft checks this objective.' : undefined}
                        onChange={(e) => toggleObjective(o.id, e.target.checked)}
                      />
                      <span>
                        <span className="font-medium">{o.code}</span> {o.text}
                        {editable && linkedObjectives.has(o.id) && content.objectiveIds.includes(o.id) && (
                          <span className="text-muted-foreground"> (a question checks this; remove the question to untick it)</span>
                        )}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
            {content.objectiveIds.some((id) => !objectiveById.has(id)) && (
              <p className="rounded-lg bg-warning-light p-3 text-sm">
                This draft lists an objective that no longer belongs to the lesson’s topic. Untick and re-tick any objective, then save, to clear it.
              </p>
            )}
          </section>

          <section className="rounded-xl border border-border bg-card p-5 space-y-4" aria-labelledby="q-h">
            <h2 id="q-h" className="text-lg font-semibold">
              Questions
            </h2>
            {d.questions.length === 0 && <p className="text-sm text-muted-foreground">No questions in this revision.</p>}
            <ol className="space-y-4">
              {d.questions.map((qq, i) => (
                <li key={qq.id} className="rounded-lg border border-border p-4 text-sm space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-medium">
                      {i + 1}. {qq.stem}
                    </p>
                    <StatusBadge status={qq.status === 'APPROVED' ? 'APPROVED' : qq.status} />
                  </div>
                  <ul className="space-y-1">
                    {qq.options.map((o, k) => {
                      const key = 'ABCD'[k];
                      return (
                        <li key={key} className={key === qq.answerKey ? 'font-semibold' : 'text-muted-foreground'}>
                          {key}. {o}
                          {key === qq.answerKey && ' (correct)'}
                        </li>
                      );
                    })}
                  </ul>
                  <p className="text-muted-foreground">Why: {qq.rationale}</p>
                  {qq.objectiveId && objectiveById.has(qq.objectiveId) && (
                    <p className="text-muted-foreground">
                      Checks: <span className="font-medium text-foreground">{objectiveById.get(qq.objectiveId)!.code}</span> {objectiveById.get(qq.objectiveId)!.text}
                    </p>
                  )}
                  {(d.scenes.length > 0 || qq.revisitStep !== null) &&
                    (editable ? (
                      <label className="flex flex-wrap items-center gap-2">
                        <span className="text-muted-foreground">If answered wrongly, offer to review:</span>
                        <select
                          className="rounded-md border border-border bg-background px-2 py-1 text-sm"
                          value={qq.revisitStep ?? ''}
                          disabled={busy !== null}
                          onChange={(e) => setScene(qq.id, e.target.value === '' ? null : Number(e.target.value))}
                        >
                          <option value="">No scene</option>
                          {d.scenes.map((sc) => (
                            <option key={sc.index} value={sc.index}>
                              Scene {sc.index + 1}: {sc.title}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : (
                      qq.revisitStep !== null && (
                        <p className="text-muted-foreground">
                          Review scene if wrong: {d.scenes[qq.revisitStep] ? `${qq.revisitStep + 1}. ${d.scenes[qq.revisitStep].title}` : `${qq.revisitStep + 1} (not in the main visual)`}
                        </p>
                      )
                    ))}
                  {editable && (
                    <button type="button" className={buttonSecondary} onClick={() => removeQuestion(qq.id)} disabled={busy !== null}>
                      Remove from this draft
                    </button>
                  )}
                </li>
              ))}
            </ol>
            {editable && (
              <fieldset className="rounded-lg border border-dashed border-border p-4 space-y-3">
                <legend className="px-1 text-sm font-medium">Add a question</legend>
                <textarea className={inputClass} aria-label="Question" rows={2} placeholder="Question" value={q.stem} onChange={(e) => setQ({ ...q, stem: e.target.value })} />
                {q.options.map((o, k) => (
                  <label key={k} className="flex items-center gap-2 text-sm">
                    <input type="radio" name="correct" checked={q.answerKey === 'ABCD'[k]} onChange={() => setQ({ ...q, answerKey: 'ABCD'[k] })} aria-label={`Option ${'ABCD'[k]} is correct`} />
                    <span className="w-5 font-medium">{'ABCD'[k]}.</span>
                    <input className={inputClass} aria-label={`Option ${'ABCD'[k]}`} value={o} onChange={(e) => setQ({ ...q, options: q.options.map((x, j) => (j === k ? e.target.value : x)) })} />
                  </label>
                ))}
                <textarea className={inputClass} aria-label="Why the correct answer is correct" rows={2} placeholder="Why the correct answer is correct" value={q.rationale} onChange={(e) => setQ({ ...q, rationale: e.target.value })} />
                <label className="block space-y-1 text-sm">
                  <span className="font-medium">Objective this question checks (optional)</span>
                  <select className={inputClass} value={q.objectiveId} onChange={(e) => setQ({ ...q, objectiveId: e.target.value })}>
                    <option value="">None</option>
                    {savedObjectiveIds.map((id) => (
                      <option key={id} value={id}>
                        {objectiveById.get(id)!.nodeTitle}, {objectiveById.get(id)!.code}: {objectiveById.get(id)!.text}
                      </option>
                    ))}
                  </select>
                  {dirty && content.objectiveIds.some((id) => !savedObjectiveIds.includes(id)) && (
                    <span className="block text-muted-foreground">Save the draft to link questions to objectives you’ve just ticked.</span>
                  )}
                </label>
                <button type="button" className={buttonSecondary} onClick={addQuestion} disabled={busy !== null || !q.stem.trim() || q.options.some((o) => !o.trim()) || !q.rationale.trim()}>
                  {busy === 'question' ? 'Adding…' : 'Add question'}
                </button>
              </fieldset>
            )}
          </section>

          {latest && (
            <LessonVisuals revisionId={latest.id} program={d.lesson.program} editable={editable} attached={d.attached ?? []} onChanged={detail.reload} />
          )}

          <section className="rounded-xl border border-border bg-card p-5 space-y-3" aria-labelledby="practice-h">
            <h2 id="practice-h" className="text-lg font-semibold">
              Find-the-part practice
            </h2>
            <p className="text-sm text-muted-foreground">
              Students are asked for a part and click it in the 3D model; the answer stays on the server until they’ve clicked. Practice only: it doesn’t count toward finishing the lesson.
            </p>
            {d.practiceTasks.length > 0 && (
              <ol className="space-y-2 text-sm">
                {d.practiceTasks.map((t, i) => (
                  <li key={t.id} className="rounded-lg border border-border p-3">
                    <p className="font-medium">
                      {i + 1}. {t.prompt}
                    </p>
                    {t.targetLabel ? (
                      <p className="text-muted-foreground">
                        Answer: <span className="font-medium text-foreground">{t.targetLabel}</span>
                      </p>
                    ) : (
                      <p className="text-error-strong">The main visual no longer lists this part ({t.targetHotspotId}). Remove this task, or attach a version that has it.</p>
                    )}
                    {t.explanation && <p className="text-muted-foreground">After answering: {t.explanation}</p>}
                    {editable && (
                      <button type="button" className="mt-1 text-xs text-error-strong hover:underline" disabled={busy !== null} onClick={() => removePractice(t.id)}>
                        Remove task {i + 1}
                      </button>
                    )}
                  </li>
                ))}
              </ol>
            )}
            {d.practiceParts === null ? (
              <p className="text-sm">Attach a 3D model as the main visual to write practice tasks.</p>
            ) : d.practiceParts.length === 0 ? (
              <p className="text-sm">The main visual lists no parts yet. Parts are added in Visuals → Parts, layers and tour, before the version is reviewed.</p>
            ) : editable ? (
              <fieldset className="space-y-2 border-t border-border pt-3">
                <legend className="text-sm font-medium">Add a practice task</legend>
                <label className="block space-y-1 text-sm">
                  <span>What to find, as students read it</span>
                  <input className={inputClass} maxLength={300} value={pt.prompt} onChange={(e) => setPt({ ...pt, prompt: e.target.value })} />
                </label>
                <label className="block space-y-1 text-sm">
                  <span>The part that answers it</span>
                  <select className={inputClass} value={pt.targetHotspotId} onChange={(e) => setPt({ ...pt, targetHotspotId: e.target.value })}>
                    <option value="">Choose a part</option>
                    {d.practiceParts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1 text-sm">
                  <span>Shown after answering (optional)</span>
                  <textarea className={inputClass} rows={2} maxLength={1000} value={pt.explanation} onChange={(e) => setPt({ ...pt, explanation: e.target.value })} />
                </label>
                <button type="button" className={buttonPrimary} disabled={busy !== null || pt.prompt.trim().length < 3 || !pt.targetHotspotId} onClick={addPractice}>
                  {busy === 'practice' ? 'Adding…' : 'Add practice task'}
                </button>
              </fieldset>
            ) : null}
          </section>
        </div>

        <aside className="space-y-4">
          <section className="rounded-xl border border-border bg-card p-5 space-y-3" aria-labelledby="next-h">
            <h2 id="next-h" className="font-semibold">
              Next step
            </h2>
            {latest?.status === 'DRAFT' && editable && (
              <>
                <p className="text-sm text-muted-foreground">When the text and questions are ready, send this revision for review. It can’t be edited after that.</p>
                <button type="button" className={buttonPrimary} onClick={submit} disabled={busy !== null}>
                  {busy === 'submit' ? 'Submitting…' : 'Submit for review'}
                </button>
              </>
            )}
            {latest?.status === 'IN_REVIEW' && <p className="text-sm text-muted-foreground">Waiting for reviewers: {approvedGates} of 6 gates approved.</p>}
            {latest?.status === 'APPROVED' &&
              (d.permissions.publish ? (
                <>
                  <p className="text-sm text-muted-foreground">All six gates are approved. Publishing makes this revision the one students see.</p>
                  <button type="button" className={buttonPrimary} onClick={publish} disabled={busy !== null}>
                    {busy === 'publish' ? 'Publishing…' : 'Publish'}
                  </button>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">Approved. A publisher who didn’t write it can now publish it.</p>
              ))}
            {latest && ['CHANGES_REQUESTED', 'PUBLISHED', 'SUPERSEDED', 'ARCHIVED'].includes(latest.status) && d.permissions.edit && (
              <>
                <p className="text-sm text-muted-foreground">
                  {latest.status === 'CHANGES_REQUESTED'
                    ? 'Reviewers asked for changes. Start a new revision to make them.'
                    : latest.status === 'ARCHIVED'
                      ? 'This lesson was taken offline. Start a new revision to bring it back through review.'
                      : 'Start a new revision to change this lesson.'}
                </p>
                <button type="button" className={buttonPrimary} onClick={newRevision} disabled={busy !== null}>
                  {busy === 'revision' ? 'Starting…' : 'Start new revision'}
                </button>
              </>
            )}
            {latest && ['PUBLISHED', 'SUPERSEDED', 'ARCHIVED'].includes(latest.status) && !d.permissions.edit && (
              <p className="text-sm text-muted-foreground">
                {latest.status === 'PUBLISHED'
                  ? 'This revision is live.'
                  : latest.status === 'ARCHIVED'
                    ? 'This lesson was taken offline. An editor can start a new revision to bring it back through review.'
                    : 'A newer revision replaced this one.'}
              </p>
            )}
          </section>

          {active && d.permissions.archive && (
            <section className="rounded-xl border border-border bg-card p-5 space-y-3" aria-labelledby="live-h">
              <h2 id="live-h" className="font-semibold">
                Live lesson
              </h2>
              <p className="text-sm text-muted-foreground">
                Students can open revision {d.revisions.find((r) => r.id === active.revisionId)?.number ?? '?'}, live since{' '}
                {new Date(active.publishedAt).toLocaleDateString()}.
              </p>
              {!offline.open ? (
                <button type="button" className={buttonSecondary} onClick={() => setOffline({ open: true, reason: '' })} disabled={busy !== null}>
                  Take offline
                </button>
              ) : (
                <div className="space-y-2">
                  <label className="block space-y-1">
                    <span className="text-sm font-medium">Why is it coming offline? (recorded in the audit log)</span>
                    <textarea className={inputClass} rows={3} maxLength={500} value={offline.reason} onChange={(e) => setOffline({ open: true, reason: e.target.value })} />
                  </label>
                  <p className="text-xs text-muted-foreground">Students stop seeing it at once and keep their progress. Bringing it back means a new revision through review.</p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={buttonPrimary} onClick={() => takeOffline(active.id)} disabled={busy !== null || offline.reason.trim().length < 10}>
                      {busy === 'archive' ? 'Taking offline…' : 'Take this lesson offline'}
                    </button>
                    <button type="button" className={buttonSecondary} onClick={() => setOffline({ open: false, reason: '' })}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {d.reviews.length > 0 && (
            <section className="rounded-xl border border-border bg-card p-5" aria-labelledby="rev-h">
              <h2 id="rev-h" className="font-semibold">
                Reviews of revision {latest?.number}
              </h2>
              <ul className="mt-3 space-y-3 text-sm">
                {d.reviews.map((r) => (
                  <li key={r.requestId}>
                    <div className="flex items-center justify-between gap-2">
                      <span>{GATE_LABEL[r.gate] ?? r.gate}</span>
                      <StatusBadge status={r.decision ? (r.decision.decision === 'APPROVE' ? 'APPROVED' : 'CHANGES_REQUESTED') : r.status} />
                    </div>
                    {r.decision?.comments && <p className="mt-1 text-muted-foreground">{r.decision.comments}</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="rounded-xl border border-border bg-card p-5" aria-labelledby="hist-h">
            <h2 id="hist-h" className="font-semibold">
              Revisions
            </h2>
            <ul className="mt-3 space-y-2 text-sm">
              {d.revisions.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2">
                  <span>
                    #{r.number} <span className="text-muted-foreground">{new Date(r.createdAt).toLocaleDateString()}</span>
                  </span>
                  <StatusBadge status={r.status} />
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </PageShell>
  );
}
