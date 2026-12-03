// Phone-to-desktop layout check, run in Chrome against a local build that points
// at scripts/qa/mock-supabase.mjs (no production data). See scripts/qa/README.md.
//
//   BASE=http://localhost:4038 OUT=/tmp/resp node scripts/qa/responsive.browser.mjs
//
// For each page and width it records:
// - sideways scrolling: how far the page is wider than the screen, and the
//   outermost elements that stick out (ignoring content inside a scroll box);
// - page errors;
// - on phone widths, buttons and links smaller than 24 x 24 px (WCAG 2.2 target
//   size), as a count with a few examples.
// Writes results.json and a screenshot per page at 375 and 1440 to OUT, and
// exits 1 if any page scrolls sideways or throws.
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { USERS } from './fixtures.mjs';

const BASE = process.env.BASE || 'http://localhost:4038';
const OUT = process.env.OUT || '/tmp/resp';
const WIDTHS = (process.env.WIDTHS || '320,375,768,1024,1440,1920').split(',').map(Number);
const SHOTS = new Set([375, 1440]);
mkdirSync(OUT, { recursive: true });

const PAGES = {
  visitor: ['/', '/about', '/pricing', '/cee-medical-entrance', '/ielts-preparation', '/see', '/question-bank', '/login', '/faq', '/contact', '/blog'],
  'tok-student': ['/student-dashboard', '/mock-tests', '/practice', '/progress', '/account', '/lecture-videos', '/study-plan', '/leaderboard'],
  'tok-teacher': ['/teacher'],
  'tok-admin': ['/admin', '/admin/users', '/admin/questions'],
};

const b64url = (s) => Buffer.from(s).toString('base64url');
const jwt = (tok) => `${b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${b64url(JSON.stringify({ sub: tok, role: 'authenticated', exp: 4102444800 }))}.${tok}`;
const cookieFor = (tok) => ({
  name: 'sb-127-auth-token',
  value: 'base64-' + b64url(JSON.stringify({ access_token: jwt(tok), token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, refresh_token: 'r', user: { id: USERS[tok].id, email: USERS[tok].email } })),
  domain: new URL(BASE).hostname,
  path: '/',
});

// Runs in the page.
function measure(isPhone) {
  const vw = document.documentElement.clientWidth;
  const overflow = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - vw;
  const scrollBox = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const ox = getComputedStyle(p).overflowX;
      if (ox === 'auto' || ox === 'scroll' || ox === 'hidden' || ox === 'clip') return true;
    }
    return false;
  };
  const describe = (el) => {
    const id = el.id ? `#${el.id}` : '';
    const cls = typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.') : '';
    const text = (el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    return `${el.tagName.toLowerCase()}${id}${cls === '.' ? '' : cls}${text ? ` "${text}"` : ''}`;
  };
  const offenders = [];
  if (overflow > 1) {
    const sticking = [...document.body.querySelectorAll('*')].filter((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return false;
      const st = getComputedStyle(el);
      if (st.visibility === 'hidden' || st.display === 'none' || st.position === 'fixed') return false;
      return (r.right > vw + 1 || r.left < -1) && !scrollBox(el);
    });
    // Outermost only: drop elements whose ancestor also sticks out.
    const set = new Set(sticking);
    for (const el of sticking) {
      let p = el.parentElement, nested = false;
      while (p) { if (set.has(p)) { nested = true; break; } p = p.parentElement; }
      if (!nested) offenders.push(`${describe(el)} (right ${Math.round(el.getBoundingClientRect().right)}px)`);
    }
  }
  let small = [];
  if (isPhone) {
    small = [...document.querySelectorAll('a[href], button, [role="button"], input:not([type="hidden"]), select')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        // Visually hidden until focused (e.g. "Skip to main content"): not a tap target.
        if (r.width <= 1 || r.height <= 1) return false;
        const st = getComputedStyle(el);
        if (st.visibility === 'hidden' || st.display === 'none') return false;
        // Links inside running text are exempt (WCAG 2.5.8 inline exception).
        if (el.tagName === 'A' && st.display === 'inline' && el.parentElement && /^(P|LI|SPAN)$/.test(el.parentElement.tagName)) return false;
        return r.width < 24 || r.height < 24;
      })
      .map((el) => `${describe(el)} ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`);
  }
  return { overflow, offenders: offenders.slice(0, 6), smallTargets: small.length, smallExamples: small.slice(0, 5) };
}

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
const results = [];
for (const [who, paths] of Object.entries(PAGES)) {
  for (const width of WIDTHS) {
    const isPhone = width < 768;
    const ctx = await browser.newContext({ viewport: { width, height: isPhone ? 740 : 900 }, bypassCSP: true, isMobile: isPhone, hasTouch: isPhone, deviceScaleFactor: 1 });
    if (who !== 'visitor') await ctx.addCookies([cookieFor(who)]);
    const page = await ctx.newPage();
    await page.addLocatorHandler(page.getByRole('button', { name: 'Close welcome gift modal' }), (b) => b.click()).catch(() => {});
    for (const path of paths) {
      const errors = [];
      const onError = (e) => errors.push(String(e.message).slice(0, 120));
      page.on('pageerror', onError);
      let status = 0;
      try {
        const r = await page.goto(BASE + path, { waitUntil: 'load', timeout: 120000 });
        status = r?.status() ?? 0;
        await page.waitForTimeout(1500);
        await page.getByRole('button', { name: 'Close welcome gift modal' }).click({ timeout: 500 }).catch(() => {});
        await page.waitForTimeout(300);
      } catch (e) {
        errors.push(`load: ${String(e.message).slice(0, 80)}`);
      }
      const m = await page.evaluate(measure, isPhone).catch((e) => ({ overflow: -1, offenders: [`measure failed: ${e.message}`], smallTargets: 0, smallExamples: [] }));
      const landed = new URL(page.url()).pathname;
      if (SHOTS.has(width)) {
        await page.screenshot({ path: `${OUT}/${who.replace('tok-', '')}${path.replace(/\//g, '_') || '_home'}@${width}.png`, fullPage: false }).catch(() => {});
      }
      results.push({ who, path, landed, width, status, ...m, errors });
      page.off('pageerror', onError);
    }
    await ctx.close();
  }
}
await browser.close();
writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 2));

let bad = 0;
for (const r of results) {
  const problems = [];
  if (r.overflow > 1) problems.push(`scrolls sideways by ${r.overflow}px: ${r.offenders.join('; ')}`);
  if (r.errors.length) problems.push(`errors: ${r.errors.join(' | ')}`);
  if (problems.length) bad++;
  const note = r.landed !== r.path ? ` (landed on ${r.landed})` : '';
  const small = r.smallTargets ? `  [${r.smallTargets} small targets]` : '';
  console.log(`${problems.length ? 'FAIL' : 'PASS'}  ${r.who.replace('tok-', '')} ${r.path}${note} @${r.width}${small}${problems.length ? '  — ' + problems.join(' · ') : ''}`);
}
console.log(`\n${results.length - bad}/${results.length} page-widths without sideways scrolling or errors`);
process.exit(bad ? 1 : 0);
