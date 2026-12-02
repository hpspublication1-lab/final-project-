import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

/**
 * A student who hasn't done anything must see empty figures, not someone's
 * invented rank, score or streak.
 */

vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({ auth: { getUser: async () => ({ data: { user: null } }) }, from: () => ({}) }) }));

import StudentAnalyticsPanel from '@/components/StudentAnalyticsPanel';
import AnalyticsBentoCockpit from '@/app/student-dashboard/components/AnalyticsBentoCockpit';

const INVENTED = ['Rank #42', 'Rank #84', '14,200', '18,500', '99.2', '162', '78.4', '1420', '48.5h', '108/147', 'Top 8%', 'Full Open Merit', '38 days', '+14 pts', 'Opt Math: Vector Proofs', '82.5%', '24/30'];

describe('no invented student numbers', () => {
  it('progress panel with no data shows dashes and "not ranked"', () => {
    const html = renderToStaticMarkup(React.createElement(StudentAnalyticsPanel, { displayName: 'Asha' }));
    for (const s of INVENTED) expect(html, s).not.toContain(s);
    expect(html).toContain('Not ranked yet');
    expect(html).toContain('None detected yet');
    expect(html).not.toContain('PREDICTED READINESS');
  });

  it('progress panel shows the real figures it is given', () => {
    const html = renderToStaticMarkup(
      React.createElement(StudentAnalyticsPanel, { displayName: 'Asha', testScoreAvg: 61, accuracyPct: 58, streakDays: 1, questionsSolved: 25, rankTitle: 'Rank #310' })
    );
    expect(html).toContain('61%');
    expect(html).toContain('58%');
    expect(html).toContain('1 Day');
    expect(html).toContain('Rank #310');
  });

  it('dashboard analytics with no data: no score, rank, cohort or eligibility claims', () => {
    const html = renderToStaticMarkup(React.createElement(AnalyticsBentoCockpit, { track: 'cee_medical' as any }));
    for (const s of INVENTED) expect(html, s).not.toContain(s);
    expect(html).toContain('No mock test yet');
    expect(html).toContain('Not ranked yet');
    expect(html).not.toContain('College Eligibility Standing');
  });

  it('dashboard analytics shows the latest real score, unscaled', () => {
    const html = renderToStaticMarkup(
      React.createElement(AnalyticsBentoCockpit, { track: 'cee_medical' as any, score: 120, totalMarks: 200, accuracy: 55, rankEstimate: 512 })
    );
    expect(html).toContain('>120<');
    expect(html).toContain('60% Score');
    expect(html).toContain('55.0%');
    expect(html).toContain('#512');
  });
});
