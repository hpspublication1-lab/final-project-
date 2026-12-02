/**
 * Which built-in mock exams (CANONICAL_EXAM_CATALOG) a course's students are
 * shown. The catalog is CEE's and SEE's only: every other course gets none.
 * Shared by the mock-tests page and the course-page counts so both agree.
 */
export type CatalogExamLike = { id: string; category: string; isFreeDiagnostic?: boolean };

export function isCatalogExamForCourse(exam: CatalogExamLike, course: string): boolean {
  if (course === 'see_class_10') {
    return exam.category === 'see_model' || exam.category === 'see_subject' || exam.id.startsWith('see-') || !!exam.isFreeDiagnostic;
  }
  if (course === 'cee_medical') {
    return (
      exam.category === 'cee_full_200' ||
      exam.category === 'cee_subject' ||
      exam.category === 'chapter_test' ||
      exam.category === 'scheduled_test' ||
      exam.category === 'practice_test' ||
      exam.id.startsWith('cee-')
    );
  }
  return false;
}
