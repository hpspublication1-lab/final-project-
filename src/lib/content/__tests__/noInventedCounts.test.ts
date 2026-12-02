import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Hard-coded size claims that turned out false (2 Dec 2026): the database had
 * 3,267 published questions, 151 notes and 297 video lectures, and no source
 * for the student counts. Copy now uses live counts or no number. This test
 * keeps the old figures from coming back in code that is shown to people.
 */
const SRC = path.resolve(__dirname, '../../..');
const BANNED = /15,000\+|15K\+|1,200\+ ?(Sub-Chapter |premium )?(Notes|notes|Summaries)|14,200|18,?500|40,000\+/;

// Components that are not rendered anywhere, checked for static and dynamic
// imports (listed in docs/platform/PLATFORM_AUDIT.md for removal), and the
// unpublished review schema.
const NOT_RENDERED = [
  'app/components/StatsSection.tsx',
  'app/components/PlatformFeaturesSection.tsx',
  'app/components/SectorsShowcase.tsx',
  'app/components/MCQPreviewSection.tsx',
  'app/components/FlagshipDemoSection.tsx',
  'app/components/SubjectsSection.tsx',
  'app/student-dashboard/components/CeeDashboardView.tsx',
  'app/student-dashboard/components/TremorKPICards.tsx',
  'app/student-dashboard/components/CollegeAdmissionPredictor.tsx',
  'lib/seo/structuredData.ts',
];

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === '__tests__' || e.name === 'node_modules' ? [] : files(p);
    return /\.(ts|tsx)$/.test(e.name) ? [p] : [];
  });
}

describe('no invented size claims in shown code', () => {
  it('only explanatory comments mention the old figures', () => {
    const offenders: string[] = [];
    for (const f of files(SRC)) {
      const rel = path.relative(SRC, f).split(path.sep).join('/');
      if (NOT_RENDERED.includes(rel)) continue;
      fs.readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        if (!BANNED.test(line)) return;
        const isComment = /^\s*(\/\/|\*|\/\*)/.test(line) || /\/\/.*(was|said|used to|claim)/.test(line);
        if (!isComment) offenders.push(`${rel}:${i + 1}: ${line.trim().slice(0, 100)}`);
      });
    }
    expect(offenders).toEqual([]);
  });

  it('the home testimonials stay hidden until confirmed', () => {
    const t = fs.readFileSync(path.join(SRC, 'app/components/TestimonialsSection.tsx'), 'utf8');
    expect(t).toMatch(/const SHOW_REVIEWS = false;/);
  });

  it('the unconfirmed named reviews are not published on the home page', () => {
    const page = fs.readFileSync(path.join(SRC, 'app/page.tsx'), 'utf8');
    expect(page).not.toMatch(/^\s*getTestimonialsReviewsSchema\(\),/m);
  });
});
