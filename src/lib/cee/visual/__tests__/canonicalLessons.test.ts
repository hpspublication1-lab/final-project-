import { describe, it, expect } from 'vitest';
import {
  CANONICAL_LESSONS_MAP,
  CANONICAL_LESSONS_LIST,
} from '../canonicalLessons';
import { VisualAssetManifestSchema } from '../manifestSchema';

describe('Canonical CEE Visual Lessons Suite (Phase 3)', () => {
  it('contains exactly 8 published canonical lessons', () => {
    expect(Object.keys(CANONICAL_LESSONS_MAP)).toHaveLength(8);
    expect(CANONICAL_LESSONS_LIST).toHaveLength(8);
  });

  const expectedSlugs = [
    'human-heart',
    'nephron',
    'gas-exchange',
    'synapse',
    'reflex-arc',
    'neuron',
    'human-brain',
    'sense-organs',
  ];

  it('maps all expected CEE high-yield slugs', () => {
    expectedSlugs.forEach((slug) => {
      expect(CANONICAL_LESSONS_MAP[slug]).toBeDefined();
      expect(CANONICAL_LESSONS_MAP[slug].slug).toBe(slug);
      expect(CANONICAL_LESSONS_MAP[slug].status).toBe('PUBLISHED');
    });
  });

  it('ensures all lesson IDs and publication IDs are unique', () => {
    const lessonIds = new Set(CANONICAL_LESSONS_LIST.map((l) => l.lessonId));
    const publicationIds = new Set(CANONICAL_LESSONS_LIST.map((l) => l.publicationId));

    expect(lessonIds.size).toBe(8);
    expect(publicationIds.size).toBe(8);
  });

  describe('Manifest Schema Validation', () => {
    CANONICAL_LESSONS_LIST.forEach((lesson) => {
      it(`validates manifest for "${lesson.title}" (${lesson.slug})`, () => {
        const parseResult = VisualAssetManifestSchema.safeParse(lesson.manifest);
        if (!parseResult.success) {
          console.error(lesson.slug, parseResult.error.format());
        }
        expect(parseResult.success).toBe(true);

        // Core integrity checks
        expect(lesson.manifest.kind).toBe('SIMULATION');
        expect(lesson.manifest.fallbackUrl).toBeTruthy();
        expect(lesson.manifest.accessibility.description).toBeTruthy();
        expect(lesson.manifest.accessibility.reducedMotionSupported).toBe(true);
        expect(Array.isArray(lesson.manifest.accessibility.screenReaderKeyPoints)).toBe(true);
      });
    });
  });

  describe('Pedagogical Content Integrity', () => {
    CANONICAL_LESSONS_LIST.forEach((lesson) => {
      it(`validates objectives and simulation steps for "${lesson.slug}"`, () => {
        expect(lesson.objectives.length).toBeGreaterThanOrEqual(3);
        lesson.objectives.forEach((obj) => {
          expect(obj.trim().length).toBeGreaterThan(10);
        });

        // Simulation steps
        const steps = lesson.manifest.simulation?.steps ?? [];
        expect(steps.length).toBeGreaterThanOrEqual(3);
        steps.forEach((step) => {
          expect(step.label.trim().length).toBeGreaterThan(0);
          expect(step.note.trim().length).toBeGreaterThan(10);
          expect(step.drift).toBeTruthy();
        });

        // Hotspots
        const hotspots = lesson.manifest.hotspots ?? [];
        expect(hotspots.length).toBeGreaterThanOrEqual(3);
        hotspots.forEach((h) => {
          expect(h.id).toBeTruthy();
          expect(h.label.trim().length).toBeGreaterThan(0);
          if (h.explanation) {
            expect(h.explanation.trim().length).toBeGreaterThan(10);
          }
          if (h.position) {
            expect(h.position).toHaveLength(3);
          }
        });
      });

      it(`validates practice questions for "${lesson.slug}"`, () => {
        expect(lesson.practiceQuestions.length).toBeGreaterThanOrEqual(2);
        lesson.practiceQuestions.forEach((q) => {
          expect(q.prompt.trim().length).toBeGreaterThan(15);
          expect(q.choices.length).toBeGreaterThanOrEqual(3);
          expect(q.explanation.trim().length).toBeGreaterThan(20);

          // Verify the correctAnswer exists among choices
          const choiceIds = q.choices.map((c) => c.id);
          expect(choiceIds).toContain(q.correctAnswer);
        });
      });
    });
  });
});
