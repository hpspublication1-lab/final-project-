import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('student navigation', () => {
  it('does not link to the simulated AI Studio', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'DashboardLayout.tsx'), 'utf8');
    expect(src).not.toContain("'/ai-studio'");
  });

  it('/ai-studio redirects to the real AI Tutor', () => {
    const page = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'ai-studio', 'page.tsx'), 'utf8');
    expect(page).toContain("redirect('/ai-tutor')");
  });
});
