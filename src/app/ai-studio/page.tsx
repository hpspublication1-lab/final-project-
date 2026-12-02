import { redirect } from 'next/navigation';

/**
 * AI Studio answered every question with the same template ("Based on
 * verified textbook data from <source>, page 156, 97.8% similarity") and
 * listed sources that were never indexed, including a named doctor's notes
 * and publisher textbooks. It is not connected to any model or index.
 * Students go to the AI Tutor, which is. The studio's code is kept in
 * ./components until it is rebuilt on real retrieval (platform audit,
 * 2 Dec 2026).
 */
export default function AiStudioPage() {
  redirect('/ai-tutor');
}
