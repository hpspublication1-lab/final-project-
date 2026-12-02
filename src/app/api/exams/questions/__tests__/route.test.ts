import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Mock exam questions: real MCQs only, answers never sent, no made-up options. */

let dbRows: any[] = [];
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: () => {
      const q: any = { select: () => q, eq: () => q, limit: async () => ({ data: dbRows, error: null }) };
      return q;
    },
  }),
}));

import { GET } from '../route';
import { SEE_QUESTION_BANK } from '@/lib/data/seeQuestionBankData';

const get = (qs: string) => GET(new Request(`http://x/api/exams/questions?${qs}`) as any);
const row = (i: number) => ({ id: `db-${i}`, question_text: `Real question ${i}`, options: ['w', 'x', 'y', 'z'], difficulty: 'medium', subjects: { display_name: 'Science' } });

beforeEach(() => {
  dbRows = [];
});

describe('GET /api/exams/questions', () => {
  it('SEE: never pads with written board questions dressed up as MCQs', async () => {
    dbRows = [row(1), row(2)];
    const body = await (await get('examId=see-mock&programType=see_class_10&limit=20')).json();
    expect(body.questions.map((q: any) => q.id)).toEqual(['db-1', 'db-2']);
    const seeIds = new Set(SEE_QUESTION_BANK.map((q) => q.id));
    expect(body.questions.some((q: any) => seeIds.has(q.id))).toBe(false);
    expect(JSON.stringify(body)).not.toMatch(/Apply standard board theorem|Derive from curriculum formula/);
    expect(body.shortfall).toBe(true);
    expect(body.requestedQuestions).toBe(20);
  });

  it('SEE with no published questions: an empty list, said plainly', async () => {
    const body = await (await get('examId=see-mock&programType=see_class_10&limit=10')).json();
    expect(body.success).toBe(true);
    expect(body.questions).toEqual([]);
    expect(body.shortfall).toBe(true);
  });

  it('never sends answer keys or explanations', async () => {
    dbRows = [row(1)];
    const body = await (await get('examId=cee-grand-mock-1&programType=cee_medical&limit=5')).json();
    for (const q of body.questions) {
      expect(q.correct_option).toBe('');
      expect(q.explanation).toBe('');
    }
  });

  it('a full exam reports no shortfall', async () => {
    dbRows = Array.from({ length: 10 }, (_, i) => row(i));
    const body = await (await get('examId=x&programType=see_class_10&limit=5')).json();
    expect(body.questions).toHaveLength(5);
    expect(body.shortfall).toBe(false);
  });
});
