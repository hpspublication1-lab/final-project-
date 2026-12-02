import { describe, it, expect } from 'vitest';
import { applyLiveModules, applyLiveStats, countCourseStats, withLiveFigures } from '../courseStats';
import { CANONICAL_EXAM_CATALOG } from '@/lib/exams/examRegistry';
import { isCatalogExamForCourse } from '@/lib/exams/catalogCourse';
import { COURSE_LANDING_DATA } from '@/lib/courses/landingData';

const ceeBuiltIn = CANONICAL_EXAM_CATALOG.filter((e) => isCatalogExamForCourse(e, 'cee_medical'));

describe('isCatalogExamForCourse', () => {
  it('gives CEE and SEE their own built-in exams and other courses none', () => {
    expect(ceeBuiltIn.length).toBeGreaterThan(0);
    expect(ceeBuiltIn.every((e) => !e.category.startsWith('see_'))).toBe(true);
    const see = CANONICAL_EXAM_CATALOG.filter((e) => isCatalogExamForCourse(e, 'see_class_10'));
    expect(see.every((e) => e.category.startsWith('see_') || e.id.startsWith('see-') || e.isFreeDiagnostic)).toBe(true);
    expect(CANONICAL_EXAM_CATALOG.filter((e) => isCatalogExamForCourse(e, 'ielts_english'))).toHaveLength(0);
  });
});

describe('countCourseStats', () => {
  it('adds published CEE database exams to the built-in ones, once each', () => {
    const rows = [
      { id: 'db-1', title: 'CEE Grand Test', program_type: 'cee' },
      { id: 'db-2', title: 'Untagged chapter test' }, // no course stored: CEE, as the site assumes
      { id: 'db-3', title: 'SEE Model Paper', program_type: 'see_class_10' },
      { id: ceeBuiltIn[0].id, title: 'stored copy of a built-in exam', program_type: 'cee' },
    ];
    expect(countCourseStats('cee_medical', rows, []).mockTests).toBe(ceeBuiltIn.length + 2);
  });

  it('counts only the course’s video lectures', () => {
    const videos = [
      { id: 'v1', title: 'Kinematics part 1', program_type: 'cee' },
      { id: 'v2', title: 'Optics' },
      { id: 'v3', title: 'Science chapter 4', program_type: 'see_class_10' },
    ];
    expect(countCourseStats('cee_medical', [], videos, []).videoLessons).toBe(2);
  });

  it("a video belongs to its subject's course, even when the video row is unlabelled", () => {
    // The production case: lectures with no course of their own, filed under SEE subjects.
    const subjects = [
      { id: 's-eng', name: 'english', program_type: 'cee' }, // column default; the name decides
      { id: 's-soc', name: 'social_studies' },
      { id: 's-phy', name: 'physics' },
    ];
    const videos = [
      { id: 'v1', title: 'Tenses', subject_id: 's-eng' },
      { id: 'v2', title: 'Federalism', subject_id: 's-soc' },
      { id: 'v3', title: 'Kinematics', subject_id: 's-phy' },
      { id: 'v4', title: 'Untitled upload' }, // no subject: the row's own rule (CEE)
    ];
    expect(countCourseStats('cee_medical', [], videos, subjects)).toMatchObject({ videoLessons: 2, videosBySubject: { physics: 1 } });
    expect(countCourseStats('see_class_10', [], videos, subjects)).toMatchObject({ videoLessons: 2, videosBySubject: { english: 1, social_studies: 1 } });
  });

  it('leaves the video count out when subjects could not be read', () => {
    expect(countCourseStats('cee_medical', [], [{ id: 'v1', title: 'Optics' }], null).videoLessons).toBeNull();
  });

  it('gives null when the rows could not be read', () => {
    expect(countCourseStats('cee_medical', null, null)).toEqual({ mockTests: null, videoLessons: null, videosBySubject: null });
  });
});

describe('applyLiveStats', () => {
  const stats = [
    { label: 'CEE Mock Tests', value: '', live: 'mockTests' as const },
    { label: 'Concept Video Lessons', value: '', live: 'videoLessons' as const },
    { label: 'AI Doubt Resolution', value: '24/7' },
  ];

  it('fills live tiles with the counts', () => {
    expect(applyLiveStats(stats, { mockTests: 12, videoLessons: 1297, videosBySubject: null })).toEqual([
      { label: 'CEE Mock Tests', value: '12' },
      { label: 'Concept Video Lessons', value: '1,297' },
      { label: 'AI Doubt Resolution', value: '24/7' },
    ]);
  });

  it('leaves out a tile whose count is unknown or zero instead of guessing', () => {
    expect(applyLiveStats(stats, { mockTests: null, videoLessons: 0, videosBySubject: null })).toEqual([{ label: 'AI Doubt Resolution', value: '24/7' }]);
  });

  it('the CEE course page has no hard-coded mock-test or video figures', () => {
    const cee = COURSE_LANDING_DATA['cee-medical-entrance'].stats;
    expect(cee.filter((s) => s.live).map((s) => s.live)).toEqual(['mockTests', 'videoLessons']);
    expect(cee.some((s) => /50\+|180\+/.test(s.value))).toBe(false);
  });
});

describe('per-subject lesson counts', () => {
  const subjects = [
    { id: 's-phy', name: 'physics' },
    { id: 's-bio', name: 'Biology' },
    { id: 's-sci', name: 'compulsory_science' },
  ];
  const videos = [
    { id: 'v1', title: 'Kinematics', subject_id: 's-phy' },
    { id: 'v2', title: 'Optics', subject_id: 's-phy' },
    { id: 'v3', title: 'Cell biology', subject_id: 's-bio' },
    { id: 'v4', title: 'Class 10 science', subject_id: 's-sci', program_type: 'see_class_10' },
  ];

  it("counts the course's videos per subject name", () => {
    expect(countCourseStats('cee_medical', [], videos, subjects).videosBySubject).toEqual({ physics: 2, biology: 1 });
  });

  it('gives null per-subject counts when subjects could not be read', () => {
    expect(countCourseStats('cee_medical', [], videos, null).videosBySubject).toBeNull();
  });

  it('cards tied to a subject show its live count, or none; other cards are unchanged', () => {
    const live = { mockTests: null, videoLessons: null, videosBySubject: { physics: 2 } };
    const modules = [
      { title: 'Physics', subject: 'physics' },
      { title: 'MAT', subject: 'mental_agility', lessonsCount: 20 },
      { title: 'SEO', lessonsCount: 18 },
    ];
    expect(applyLiveModules(modules, live)).toEqual([
      { title: 'Physics', subject: 'physics', lessonsCount: 2 },
      { title: 'MAT', subject: 'mental_agility' },
      { title: 'SEO', lessonsCount: 18 },
    ]);
  });
});

describe('course pages carry no fixed figures the owner asked to replace', () => {
  it('CEE curriculum cards are tied to subjects, with no fixed lesson counts', () => {
    const cards = COURSE_LANDING_DATA['cee-medical-entrance'].curriculum;
    expect(cards.map((c) => c.subject)).toEqual(['biology', 'chemistry', 'physics', 'mental_agility']);
    expect(cards.every((c) => c.lessonsCount === undefined)).toBe(true);
  });

  it('IELTS: no "Cambridge", no fixed test or drill counts, no fixed lesson counts', () => {
    const ielts = COURSE_LANDING_DATA['ielts-preparation'];
    expect(JSON.stringify(ielts)).not.toMatch(/Cambridge/);
    expect(ielts.stats.some((s) => /\d+\+/.test(s.value) && !/Band/.test(s.label))).toBe(false);
    expect(ielts.curriculum.every((c) => c.lessonsCount === undefined)).toBe(true);
    // With no published IELTS tests the practice-test tile is left out.
    const shown = withLiveFigures(ielts, { mockTests: 0, videoLessons: null, videosBySubject: null });
    expect(shown.stats.map((s) => s.label)).not.toContain('Practice Tests');
  });
});
