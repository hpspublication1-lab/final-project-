'use client';

import { useEffect, useState } from 'react';

export type ContentCounts = { notes: number | null; videoLectures: number | null };

let cached: Promise<ContentCounts> | null = null;

/** Live counts of published notes and video lectures (fetched once per page load). */
export function useContentCounts(): ContentCounts {
  const [counts, setCounts] = useState<ContentCounts>({ notes: null, videoLectures: null });
  useEffect(() => {
    cached ??= fetch('/api/public/content-counts')
      .then((r) => (r.ok ? r.json() : { notes: null, videoLectures: null }))
      .catch(() => ({ notes: null, videoLectures: null }));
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
