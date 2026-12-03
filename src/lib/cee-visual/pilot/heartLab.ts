/**
 * Human Heart pilot, for previews only.
 *
 * Geometry: BodyParts3D 4.0 (CC BY 4.0), selected and repackaged by
 * scripts/cee/pilot/build_heart_glb.py, which also writes heart.manifest.json
 * from the draft lesson in content/cee-visual-pilot/heart/draft/.
 *
 * Every word of teaching text here is a DRAFT awaiting expert review. Nothing
 * in this file is used by production: the pages that import it answer 404 there.
 */
import draft from '../../../../content/cee-visual-pilot/heart/draft/heart-lesson.draft.json';
import { computeCompletion, type AttemptSummary, type StoredEvent } from '../completion';
import { LessonContent, VisualAssetManifest, type Choice, type ResolvedVisual } from '../schemas';
import rawManifest from './heart.manifest.json';

export const HEART_ASSET_VERSION_ID = '6b0e3f1c-5a2d-4e8f-9c71-2d4a8b6e0f01';
export const HEART_MODEL_FILE = 'heart-bp3d4.glb';
export const HEART_FALLBACK_FILE = 'heart-bp3d4-front.png';

export const heartManifest: VisualAssetManifest = VisualAssetManifest.parse(rawManifest);
const SCENES = heartManifest.sequences[0];

export const HEART_NOTICE =
  'Preview: draft lesson awaiting expert review. 3D model: BodyParts3D 4.0, awaiting rights review. Not shown to students.';

export const heartVisual: ResolvedVisual = {
  assetVersionId: HEART_ASSET_VERSION_ID,
  manifest: heartManifest,
  modelUrl: `/cee/visual/lab/assets/${HEART_MODEL_FILE}`,
  fallbackUrl: `/cee/visual/lab/assets/${HEART_FALLBACK_FILE}`,
  fixtureNotice: HEART_NOTICE,
};

/** Exact attribution wording required by the licensor (dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html). */
export const HEART_ATTRIBUTION = {
  credit:
    'BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International',
  licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
  sourceUrl: 'https://dbarchive.biosciencedbc.jp/en/bodyparts3d/',
  changes:
    'Adapted: heart structures selected from BodyParts3D 4.0 as simplified by the human-atlas project, recentred, rescaled, coloured and repackaged as one model.',
} as const;

export const HEART_DRAFT_STATUS: string = draft.status;
export const HEART_REFERENCES: { title: string; url: string }[] = draft.references;

// Stable preview ids (a real lesson gets database ids).
const pid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const OBJECTIVES = draft.lesson.objectives.map((text, i) => ({ id: pid(100 + i), text }));
const QUESTIONS = draft.questions.map((q, i) => ({
  ...q,
  revisionId: pid(200 + i),
  objectiveId: OBJECTIVES[q.objective].id,
}));

export const heartLessonContent: LessonContent = LessonContent.parse({
  schemaVersion: '1.0',
  summary: draft.lesson.summary,
  sections: draft.lesson.sections,
  objectiveIds: OBJECTIVES.map((o) => o.id),
  completion: { requireSequenceKey: SCENES.key, minScorePercent: 60 },
});

/** The lab page: the same model and scenes, without the lesson around it. */
export const heartLabLesson: LessonContent = LessonContent.parse({
  schemaVersion: '1.0',
  summary: draft.lesson.summary,
  sections: draft.lesson.sections.filter((s) => s.key === 'how-to-use'),
  completion: { requireSequenceKey: SCENES.key },
});

const KEYS: Choice[] = ['A', 'B', 'C', 'D'];

/** What the student lesson page receives (no answers). */
export const heartStudentLesson = {
  id: pid(1),
  slug: 'human-heart-preview',
  title: draft.lesson.title,
  program: 'cee_medical' as const,
  publicationId: pid(2),
  publishedAt: '2026-12-02T00:00:00.000Z',
  content: heartLessonContent,
  questions: QUESTIONS.map((q) => ({
    id: q.revisionId,
    stem: q.prompt,
    options: KEYS.map((k) => ({ key: k, text: q.choices[k] })),
  })),
  objectives: OBJECTIVES,
  practice: draft.practice.map((t, i) => ({ id: pid(300 + i), prompt: t.prompt })),
};

const PRACTICE = draft.practice.map((t, i) => ({ id: pid(300 + i), ...t }));

/** Lab and preview practice, checked on the page (there is no server here). */
export const HEART_LAB_PRACTICE = PRACTICE.map((t) => ({
  id: t.id,
  prompt: t.prompt,
  answer: t.answer,
  explanation: t.explanation,
}));

export function checkHeartPractice(taskId: string, hotspotId: string | null) {
  const t = PRACTICE.find((x) => x.id === taskId);
  if (!t) throw new Error('Unknown practice task');
  return {
    correct: hotspotId === t.answer,
    correctHotspotId: t.answer,
    explanation: t.explanation,
  };
}

export interface PreviewGraded {
  score: number;
  maxScore: number;
  percent: number;
  questions: {
    id: string;
    choice: string | null;
    correct: boolean;
    answerKey: string;
    rationale: string;
    revisit?: { sequenceKey: string; stepIndex: number };
  }[];
}

/** In-page stand-in for the lesson API: same completion rules as the server, nothing saved. */
export function createHeartPreviewBackend() {
  const events: StoredEvent[] = [];
  let best: (AttemptSummary & { score: number }) | null = null;
  const progress = () => ({
    ...computeCompletion({
      content: heartLessonContent,
      primaryManifest: heartManifest,
      events,
      questions: QUESTIONS.map((q) => ({ id: q.revisionId, objectiveId: q.objectiveId })),
      bestAttempt: best,
    }),
    bestScorePercent: best ? best.percent : null,
  });
  return {
    initialProgress: progress(),
    async sendEvents(batch: { type: string; payload: Record<string, unknown> }[]) {
      events.push(...batch.map((e) => ({ type: e.type, payload: e.payload })));
      return { status: 200, progress: progress() };
    },
    async submitAttempt(answers: { questionRevisionId: string; choice: string | null }[]) {
      const chosen = new Map(answers.map((a) => [a.questionRevisionId, a.choice]));
      const graded = QUESTIONS.map((q) => {
        const choice = chosen.get(q.revisionId) ?? null;
        return {
          id: q.revisionId,
          choice,
          correct: choice === q.answer,
          answerKey: q.answer,
          rationale: q.explanation,
          revisit: { sequenceKey: SCENES.key, stepIndex: q.scene },
        };
      });
      const score = graded.filter((g) => g.correct).length;
      const percent = (score / graded.length) * 100;
      if (!best || percent > best.percent)
        best = {
          percent,
          score,
          correctById: Object.fromEntries(graded.map((g) => [g.id, g.correct])),
        };
      const result: PreviewGraded = { score, maxScore: graded.length, percent, questions: graded };
      return { graded: result, progress: progress() };
    },
    async practiceCheck(taskId: string, hotspotId: string | null) {
      return checkHeartPractice(taskId, hotspotId);
    },
  };
}
