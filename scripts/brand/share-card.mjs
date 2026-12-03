// Renders public/og-image.png, the 1200 x 630 picture shown when a samyakcee.com
// link is shared (WhatsApp, Facebook, X). A plain text card: the "S" monogram the
// site uses until the real logo arrives (owner decision, 2 Dec 2026), the site
// name and the address, on the brand violet. Re-run it after changing the text.
//
//   node scripts/brand/share-card.mjs      # needs playwright-core and Chrome
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { readFileSync } from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const font = path.join(root, 'src/app/fonts/plus-jakarta-sans-latin-wght-normal.woff2');
const out = path.join(root, 'public/og-image.png');
// Embedded: a page set from a string can't load file:// fonts.
const fontData = readFileSync(font).toString('base64');

const html = `<!doctype html><html><head><style>
@font-face { font-family: Jakarta; src: url(data:font/woff2;base64,${fontData}) format('woff2'); font-weight: 200 800; }
* { margin: 0; box-sizing: border-box; }
body { width: 1200px; height: 630px; background: #5243E0; color: #fff; font-family: Jakarta, sans-serif;
  display: flex; flex-direction: column; justify-content: space-between; padding: 88px 96px 72px; }
.mark { width: 128px; height: 128px; border-radius: 32px; background: #fff; color: #3F30C8;
  display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 76px; line-height: 1; }
h1 { font-weight: 800; font-size: 112px; letter-spacing: -0.03em; line-height: 1; margin-top: 44px; }
p { font-weight: 500; font-size: 36px; color: #E4E1FF; margin-top: 22px; }
footer { font-weight: 600; font-size: 30px; color: #E4E1FF; }
</style></head><body>
<div><div class="mark">S</div><h1>Samyak CEE</h1><p>Medical &amp; entrance exam preparation</p></div>
<footer>samyakcee.com</footer>
</body></html>`;

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
const loaded = await page.evaluate(() => document.fonts.check('800 112px Jakarta'));
if (!loaded) throw new Error('Plus Jakarta Sans did not load');
await page.screenshot({ path: out, type: 'png' });
await browser.close();
console.log('wrote', path.relative(root, out));
