import { describe, it, expect } from 'vitest';
import { applyLiveStats, countCourseStats } from '../courseStats';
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
    expect(countCourseStats('cee_medical', [], videos).videoLessons).toBe(2);
  });

  it('gives null when the rows could not be read', () => {
    expect(countCourseStats('cee_medical', null, null)).toEqual({ mockTests: null, videoLessons: null });
  });
});

describe('applyLiveStats', () => {
  const stats = [
    { label: 'CEE Mock Tests', value: '', live: 'mockTests' as const },
    { label: 'Concept Video Lessons', value: '', live: 'videoLessons' as const },
    { label: 'AI Doubt Resolution', value: '24/7' },
  ];

  it('fills live tiles with the counts', () => {
    expect(applyLiveStats(stats, { mockTests: 12, videoLessons: 1297 })).toEqual([
      { label: 'CEE Mock Tests', value: '12' },
      { label: 'Concept Video Lessons', value: '1,297' },
      { label: 'AI Doubt Resolution', value: '24/7' },
    ]);
  });

  it('leaves out a tile whose count is unknown or zero instead of guessing', () => {
    expect(applyLiveStats(stats, { mockTests: null, videoLessons: 0 })).toEqual([{ label: 'AI Doubt Resolution', value: '24/7' }]);
  });

  it('the CEE course page has no hard-coded mock-test or video figures', () => {
    const cee = COURSE_LANDING_DATA['cee-medical-entrance'].stats;
    expect(cee.filter((s) => s.live).map((s) => s.live)).toEqual(['mockTests', 'videoLessons']);
    expect(cee.some((s) => /50\+|180\+/.test(s.value))).toBe(false);
  });
});
