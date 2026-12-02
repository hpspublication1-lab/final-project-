import { describe, expect, it } from 'vitest';
import { planAfterRedeeming } from '../planExtension';

const NOW = Date.UTC(2026, 11, 2, 12, 0, 0);
const DAY = 86400000;
const iso = (t: number) => new Date(t).toISOString();

describe('planAfterRedeeming (codes add time, never take it away)', () => {
  it('no plan: the code plan starts now', () => {
    expect(planAfterRedeeming({ plan: 'free', expiresAt: null }, { plan: 'pro', durationDays: 30 }, NOW))
      .toEqual({ kind: 'started', plan: 'pro', expiresAt: iso(NOW + 30 * DAY) });
    expect(planAfterRedeeming({ plan: null, expiresAt: null }, { plan: 'student', durationDays: 90 }, NOW).kind).toBe('started');
  });

  it('expired plan: starts now, nothing carried over', () => {
    const r = planAfterRedeeming({ plan: 'pro', expiresAt: iso(NOW - 5 * DAY) }, { plan: 'student', durationDays: 30 }, NOW);
    expect(r).toEqual({ kind: 'started', plan: 'student', expiresAt: iso(NOW + 30 * DAY) });
  });

  it('the reported case: 1-year Pro + 30-day Student code keeps Pro and adds 30 days', () => {
    const end = NOW + 300 * DAY;
    expect(planAfterRedeeming({ plan: 'pro', expiresAt: iso(end) }, { plan: 'student', durationDays: 30 }, NOW))
      .toEqual({ kind: 'extended', plan: 'pro', expiresAt: iso(end + 30 * DAY) });
  });

  it('active lower plan + higher code: upgrades and adds the days to the current end', () => {
    const end = NOW + 10 * DAY;
    expect(planAfterRedeeming({ plan: 'student', expiresAt: iso(end) }, { plan: 'pro', durationDays: 30 }, NOW))
      .toEqual({ kind: 'extended', plan: 'pro', expiresAt: iso(end + 30 * DAY) });
  });

  it('plan with no end date: the code is not needed, or would replace it', () => {
    expect(planAfterRedeeming({ plan: 'pro', expiresAt: null }, { plan: 'student', durationDays: 30 }, NOW)).toEqual({ kind: 'not_needed', plan: 'pro' });
    expect(planAfterRedeeming({ plan: 'student', expiresAt: null }, { plan: 'pro', durationDays: 30 }, NOW)).toEqual({ kind: 'would_replace_lifetime', plan: 'student' });
  });

  it('is case-insensitive and treats unknown plans as free', () => {
    expect(planAfterRedeeming({ plan: 'PRO', expiresAt: iso(NOW + DAY) }, { plan: 'student', durationDays: 1 }, NOW).plan).toBe('pro');
    expect(planAfterRedeeming({ plan: 'mystery', expiresAt: iso(NOW + DAY) }, { plan: 'student', durationDays: 1 }, NOW).kind).toBe('started');
  });
});
