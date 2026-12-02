import { chromium } from 'playwright-core';
import { USERS } from './fixtures.mjs';
const BASE = process.env.BASE || 'http://localhost:4032';
const b64url = (s) => Buffer.from(s).toString('base64url');
const jwt = (tok) => `${b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${b64url(JSON.stringify({ sub: tok, role: 'authenticated', aud: 'authenticated', exp: 4102444800 }))}.${tok}`;
function cookieFor(tok) {
  const session = { access_token: jwt(tok), token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, refresh_token: 'r', user: { id: USERS[tok].id, email: USERS[tok].email } };
  return { name: 'sb-127-auth-token', value: 'base64-' + b64url(JSON.stringify(session)), domain: 'localhost', path: '/' };
}
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const out = [];
const check = (name, ok, detail = '') => out.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
const go = async (page, path) => { for (let i = 0; i < 3; i++) { try { await page.goto(BASE + path, { waitUntil: 'load', timeout: 120000 }); await page.waitForTimeout(700); return; } catch (e) { if (i === 2) throw e; await page.waitForTimeout(1500); } } };

const cases = [
  { tok: 'tok-admin', who: 'admin', start: '/admin/users', must: ['Command centre', 'Settings', 'Activation codes', 'Visual lessons', 'Chapters'], mustNot: [] },
  { tok: 'tok-finance', who: 'payment staff', start: '/admin/orders', must: ['Command centre', 'Orders', 'Activation codes', 'Pre-bookings', 'Users'], mustNot: ['Settings', 'Roles & permissions', 'Questions', 'Billing'] },
  { tok: 'tok-support', who: 'support staff', start: '/admin/doubts', must: ['Doubts', 'Leads', 'Users', 'Announcements'], mustNot: ['Command centre', 'Orders', 'Settings'] },
  { tok: 'tok-content', who: 'content manager', start: '/admin/questions', must: ['Questions', 'Chapters', 'Flashcards', 'Uploads', 'Visual lessons', 'Doubts'], mustNot: ['Command centre', 'Orders', 'Settings', 'Users'] },
];
for (const c of cases) {
  for (const [w, h] of [[1360, 900], [390, 844]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    await ctx.addCookies([cookieFor(c.tok)]);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 100)));
    await go(page, c.start);
    const tag = `${c.who} @${w}`;
    check(`${tag}: stays on ${c.start}`, new URL(page.url()).pathname === c.start, new URL(page.url()).pathname);
    if (w < 1024) {
      const btn = page.getByRole('button', { name: 'Open admin menu' });
      check(`${tag}: menu button shown`, await btn.isVisible());
      await btn.click();
      await page.waitForTimeout(300);
    }
    const nav = page.getByRole('navigation', { name: 'Admin' }).last();
    const labels = (await nav.getByRole('link').allInnerTexts()).map((s) => s.trim());
    const missing = c.must.filter((m) => !labels.includes(m));
    const extra = c.mustNot.filter((m) => labels.includes(m));
    check(`${tag}: menu has the role's pages`, missing.length === 0, missing.length ? 'missing ' + missing.join(', ') : `${labels.length} entries`);
    check(`${tag}: menu hides other roles' pages`, extra.length === 0, extra.join(', '));
    const current = await nav.locator('[aria-current="page"]').allInnerTexts();
    check(`${tag}: current page highlighted`, current.length === 1, current.join('|'));
    if (w >= 1024) await page.screenshot({ path: `/tmp/admin-menu-${c.tok}.png` });
    else await page.screenshot({ path: `/tmp/admin-menu-${c.tok}-phone.png` });
    check(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
    await ctx.close();
  }
}
// Payment staff can no longer open admin-only pages; signed-out sign-in page has no menu.
{
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  await ctx.addCookies([cookieFor('tok-finance')]);
  const page = await ctx.newPage();
  await go(page, '/admin/settings');
  const u = new URL(page.url());
  // The middleware answers 307 to /admin?error=finance_role_restricted; the command centre then tidies the address.
  check('payment staff opening /admin/settings is sent back', u.pathname === '/admin', u.pathname + u.search);
  await ctx.close();
  const anon = await (await browser.newContext()).newPage();
  await go(anon, '/admin/login');
  check('sign-in page shows no admin menu', (await anon.getByRole('navigation', { name: 'Admin' }).count()) === 0);
}
await browser.close();
console.log(out.join('\n'));
