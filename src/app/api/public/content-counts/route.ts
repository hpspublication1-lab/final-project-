import { NextResponse } from 'next/server';
import { readContentCounts } from '@/lib/content/contentCountsServer';

/**
 * GET /api/public/content-counts
 *
 * How many active notes and video lectures and published practice questions
 * the platform has, for copy that used to hard-code "1,200+ notes",
 * "300+ videos" and "15,000+ MCQs". Counts only; no content.
 */
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(await readContentCounts(), {
    headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' },
  });
}
