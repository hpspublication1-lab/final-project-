/**
 * AI-generated IELTS-format Academic Reading practice. Owner decision (3 Dec
 * 2026): no Cambridge claims. These passages are not from Cambridge IELTS books,
 * so every passage is labelled as practice whatever the model returns.
 */
export const AI_PASSAGE_LABEL = 'AI-generated IELTS-format practice passage';
export const SAMPLE_PASSAGE_LABEL = 'Sample IELTS-format practice passage';

export interface IeltsReadingPassage {
  id: string;
  /** Where the passage comes from, shown to the student. Always one of the labels above. */
  bookReference: string;
  title: string;
  topic: string;
  passageText: string;
  questions: Array<{
    id: number;
    type: 'true-false-not-given' | 'matching-headings' | 'summary-completion';
    questionText: string;
    options?: string[];
    correctAnswer: string;
    explanation: string;
  }>;
}
