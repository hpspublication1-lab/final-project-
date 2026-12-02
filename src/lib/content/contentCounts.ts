'use client';

import { useEffect, useState } from 'react';

export type ContentCounts = { notes: number | null; videoLectures: number | null; practiceQuestions: number | null };

let cached: Promise<ContentCounts> | null = null;
const UNKNOWN: ContentCounts = { notes: null, videoLectures: null, practiceQuestions: null };

/** Live counts of notes, video lectures and practice questions (fetched once per page load). */
export function useContentCounts(): ContentCounts {
  const [counts, setCounts] = useState<ContentCounts>(UNKNOWN);
  useEffect(() => {
    cached ??= fetch('/api/public/content-counts')
      .then((r) => (r.ok ? r.json() : UNKNOWN))
      .catch(() => UNKNOWN);
    let alive = true;
    cached.then((c) => alive && setCounts(c));
    return () => {
      alive = false;
    };
  }, []);
  return counts;
}

/** "1,184 Sub-Chapter Notes", or just "Sub-Chapter Notes" when the count is unknown or zero. */
export function withCount(count: number | null, label: string): string {
  return typeof count === 'number' && count > 0 ? `${count.toLocaleString('en-US')} ${label}` : label;
}
