import { describe, expect, it } from 'vitest';
import { POST } from '../route';

const post = (body: unknown) => new Request('http://x', { method: 'POST', body: JSON.stringify(body) });

describe('POST /api/arena/ai-coach', () => {
  it('states only what it was given: no invented timings, strengths or tips', async () => {
    const { report } = await (await POST(post({ subject: 'Biology', accuracy: 60 }))).json();
    expect(report.summary).toBe('You completed the Biology with 60% accuracy.');
    expect(JSON.stringify(report)).not.toMatch(/14s|Organic Reactions|dimensional elimination|75%/);
    expect(report.strengths).toEqual([]);
    expect(report.recommendedTopics).toEqual([]);
    expect(report.aiTip).toBeNull();
  });

  it('does not invent an accuracy when none is sent', async () => {
    const { report } = await (await POST(post({}))).json();
    expect(report.summary).toBe('You completed the battle.');
  });
});
