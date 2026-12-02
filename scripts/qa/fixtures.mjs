// Made-up sample content for local browser checks with scripts/qa/mock-supabase.mjs.
// Every row says "QA sample" so it can never be mistaken for real content. It
// is never loaded into a real database.
const CREATED = '2026-12-01T00:00:00Z';

const subjects = [
  { id: 'qa-subj-phy', name: 'physics', display_name: 'Physics (QA sample)', program_type: 'cee', is_active: true, created_at: CREATED },
  { id: 'qa-subj-chem', name: 'chemistry', display_name: 'Chemistry (QA sample)', program_type: 'cee', is_active: true, created_at: CREATED },
];

const chapters = [
  { id: 'qa-ch-1', subject_id: 'qa-subj-phy', title: 'QA sample chapter: units', program_type: 'cee', is_active: true, created_at: CREATED },
  { id: 'qa-ch-2', subject_id: 'qa-subj-chem', title: 'QA sample chapter: moles', program_type: 'cee', is_active: true, created_at: CREATED },
];

// Six sample MCQs with known answers, so a test can answer some right and some
// wrong and check the score: 4 right, 2 wrong = 4 - 2 × 0.25 = 3.5 out of 6.
const q = (n, subject, chapter, correct) => ({
  id: `qa-q-${n}`,
  question_text: `[QA sample ${n}] Which option is correct? (answer: ${correct.toUpperCase()})`,
  options: [`QA option A for ${n}`, `QA option B for ${n}`, `QA option C for ${n}`, `QA option D for ${n}`],
  correct_answer: correct,
  explanation: `QA sample explanation ${n}`,
  difficulty: 'medium',
  subject_id: subject,
  chapter_id: chapter,
  program_type: 'cee',
  is_published: true,
  is_active: true,
  created_at: CREATED,
});
const questions = [
  q(1, 'qa-subj-phy', 'qa-ch-1', 'a'),
  q(2, 'qa-subj-phy', 'qa-ch-1', 'b'),
  q(3, 'qa-subj-phy', 'qa-ch-1', 'c'),
  q(4, 'qa-subj-chem', 'qa-ch-2', 'd'),
  q(5, 'qa-subj-chem', 'qa-ch-2', 'a'),
  q(6, 'qa-subj-chem', 'qa-ch-2', 'b'),
];

const exams = [
  {
    id: 'qa-exam-cee-1',
    title: 'QA sample mock (CEE)',
    description: 'Six made-up questions for automated checks.',
    duration_minutes: 10,
    total_marks: 6,
    subject_id: null,
    program_type: 'cee',
    is_published: true,
    created_at: '2026-12-02T00:00:00Z',
  },
];

const notes = [
  { id: 'qa-note-1', subject_id: 'qa-subj-phy', chapter_id: 'qa-ch-1', title: 'QA sample note', content: 'QA sample', is_active: true, created_at: CREATED },
];
const video_lectures = [
  { id: 'qa-video-1', subject_id: 'qa-subj-phy', chapter_id: 'qa-ch-1', title: 'QA sample lecture', video_url: null, duration_sec: 60, is_active: true, created_at: CREATED },
];

// Sign-in tokens the stand-in accepts, and who each one is. The browser scripts
// put the same id in the session cookie, as Supabase does for a real sign-in.
export const USERS = {
  'tok-admin': { id: '00000000-0000-4000-8000-0000000000a1', email: 'qa.admin@example.test', role: 'admin' },
  'tok-finance': { id: '00000000-0000-4000-8000-0000000000a2', email: 'qa.finance@example.test', role: 'payment_staff' },
  'tok-support': { id: '00000000-0000-4000-8000-0000000000a3', email: 'qa.support@example.test', role: 'support_staff' },
  'tok-content': { id: '00000000-0000-4000-8000-0000000000a4', email: 'qa.content@example.test', role: 'content_manager' },
  'tok-teacher': { id: '00000000-0000-4000-8000-0000000000a5', email: 'qa.teacher@example.test', role: 'teacher' },
  'tok-student': { id: '00000000-0000-4000-8000-0000000000b1', email: 'qa.student@example.test', role: 'student' },
};

export default { subjects, chapters, questions, exams, notes, video_lectures, exam_attempts: [], practice_attempts: [] };
