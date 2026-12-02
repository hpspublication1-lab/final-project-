import { beforeEach, describe, expect, it, vi } from 'vitest';

let counts: Record<string, number | null> = {};
let failing = new Set<string>();
const filters: Record<string, unknown[]> = {};

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (table: string) => ({
      select: (_c: string, opts: { count: string; head: boolean }) => {
        expect(opts).toEqual({ count: 'exact', head: true }); // counts only, never rows
        return {
          eq: async (col: string, val: unknown) => {
            filters[table] = [col, val];
            return failing.has(table) ? { count: null, error: { message: 'boom' } } : { count: counts[table], error: null };
          },
        };
      },
    }),
  }),
}));

const courseCalls: string[] = [];
vi.mock('@/lib/content/courseStatsServer', () => ({
  getCourseStats: async (course: string) => {
    courseCalls.push(course);
    return { mockTests: 3, videoLessons: 57, videosBySubject: { compulsory_science: 20 } };
  },
}));

import { GET } from '../route';

const get = (query = '') => GET(new Request(`http://localhost/api/public/content-counts${query}`));
import { withCount } from '@/lib/content/contentCounts';

beforeEach(() => {
  counts = { notes: 1184, video_lectures: 292, questions: 4210 };
  failing = new Set();
});

describe('GET /api/public/content-counts', () => {
  it('returns live counts of published notes and video lectures', async () => {
    const res = await get();
    expect(await res.json()).toEqual({ notes: 1184, videoLectures: 292, practiceQuestions: 4210 });
    expect(filters.questions).toEqual(['is_published', true]);
    expect(filters.notes).toEqual(['is_active', true]);
    expect(filters.video_lectures).toEqual(['is_active', true]);
    expect(res.headers.get('cache-control')).toContain('s-maxage=3600');
  });

  it('an unreadable count is null, not a guess', async () => {
    failing.add('video_lectures');
    expect(await (await get()).json()).toEqual({ notes: 1184, videoLectures: null, practiceQuestions: 4210 });
  });
});

describe('GET /api/public/content-counts?course=', () => {
  it("adds one course's figures for a known course", async () => {
    const body = await (await get('?course=see_class_10')).json();
    expect(body.course).toEqual({ id: 'see_class_10', mockTests: 3, videoLessons: 57, videosBySubject: { compulsory_science: 20 } });
    expect(body.notes).toBe(1184);
  });

  it('ignores an unknown course (no per-course read)', async () => {
    courseCalls.length = 0;
    const body = await (await get('?course=drop%20table')).json();
    expect(body.course).toBeUndefined();
    expect(courseCalls).toEqual([]);
  });
});

describe('withCount', () => {
  it('shows the number only when it is known', () => {
    expect(withCount(1184, 'Sub-Chapter Notes')).toBe('1,184 Sub-Chapter Notes');
    expect(withCount(null, 'Video Lectures')).toBe('Video Lectures');
    expect(withCount(0, 'Video Lectures')).toBe('Video Lectures');
  });
});
