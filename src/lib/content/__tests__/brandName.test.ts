import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

// Owner decision (3 Dec 2026): the brand is "Samyak CEE". "Samyak Tutor" was the
// wrong name and must not come back in pages, emails, titles or the app manifest.
const root = path.resolve(__dirname, '../../../..');
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name);
    if (name === 'node_modules' || name === '__tests__') return [];
    return statSync(p).isDirectory() ? files(p) : /\.(tsx?|json)$/.test(name) ? [p] : [];
  });
}

describe('brand name', () => {
  it('no "Samyak Tutor" in src/ or the web app manifest', () => {
    const hits = [...files(path.join(root, 'src')), path.join(root, 'public/manifest.json')]
      .filter((f) => /samyak\s*tutor/i.test(readFileSync(f, 'utf8')))
      .map((f) => path.relative(root, f));
    expect(hits).toEqual([]);
  });
});
