import { NextResponse } from 'next/server';

/**
 * Post-battle coach report. It used to return the same invented analysis for
 * everyone (a 14-second average response time, fixed strengths, weaknesses
 * and tips). Nothing in the web app calls it; the response keeps its shape
 * for any other client but contains only what the request itself states.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const subject = typeof body.subject === 'string' && body.subject.trim() ? body.subject.trim() : null;
    const accuracy = Number.isFinite(Number(body.accuracy)) && body.accuracy !== null && body.accuracy !== '' ? Number(body.accuracy) : null;

    const report = {
      summary:
        accuracy !== null
          ? `You completed the ${subject ?? 'battle'} with ${accuracy}% accuracy.`
          : `You completed the ${subject ?? 'battle'}.`,
      strengths: [] as string[],
      weaknesses: [] as string[],
      recommendedTopics: [] as { topic: string; type: string; url: string }[],
      aiTip: null as string | null,
      available: false,
      note: 'Personalised coaching is not available yet.',
    };

    return NextResponse.json({ report });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'AI Coach analysis failed' }, { status: 500 });
  }
}
