// Signed-in journeys, run in Chrome against a local build that points at
// scripts/qa/mock-supabase.mjs (no production data). See scripts/qa/README.md.
//
//   BASE=http://localhost:4033 node scripts/qa/journeys.browser.mjs
//
// Prints one PASS/FAIL line per check and exits 1 if any check fails.
import { chromium } from 'playwright-core';

const BASE = process.env.BASE || 'http://localhost:4033';
const b64url = (s) => Buffer.from(s).toString('base64url');
const jwt = (tok) => `${b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${b64url(JSON.stringify({ sub: tok, role: 'authenticated', exp: 4102444800 }))}.${tok}`;
const cookieValue = (tok) =>
  'base64-' + b64url(JSON.stringify({ access_token: jwt(tok), token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, refresh_token: 'r', user: { id: 'x' } }));
const cookieFor = (tok) => ({ name: 'sb-127-auth-token', value: cookieValue(tok), domain: new URL(BASE).hostname, path: '/' });

const results = [];
const check = (journey, name, ok, detail = '') => results.push({ journey, name, ok, detail });
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });

async function session(tok, { width = 1360, height = 900 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  if (tok) await ctx.addCookies([cookieFor(tok)]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 120)));
  await page.addLocatorHandler(page.getByRole('button', { name: 'Close welcome gift modal' }), (b) => b.click()).catch(() => {});
  const go = async (path) => {
    for (let i = 0; i < 3; i++) {
      try {
        const r = await page.goto(BASE + path, { waitUntil: 'load', timeout: 120000 });
        await page.waitForTimeout(900);
        return r;
      } catch (e) {
        if (i === 2) throw e;
        await page.waitForTimeout(1500);
      }
    }
  };
  const api = async (path, init = {}) => {
    const r = await ctx.request.fetch(BASE + path, { maxRedirects: 0, ...init });
    return r.status();
  };
  return { ctx, page, go, api, errors, close: () => ctx.close() };
}
const pathOf = (page) => new URL(page.url()).pathname;
const INVENTED = ['Rank #84', 'Rank #42', '14,200', '18,500', '99.2', '15,000+', '1,200+', 'Full Open Merit', 'Genetics & Linkage Maps'];

// J1 — Sign-in gates: students and visitors stay out of staff areas.
{
  const J = 'J1 sign-in gates';
  const anon = await session(null);
  await anon.go('/student-dashboard');
  check(J, 'signed out: dashboard sends you to sign in', pathOf(anon.page) === '/login', pathOf(anon.page));
  await anon.go('/admin/users');
  check(J, 'signed out: admin sends you to admin sign-in', pathOf(anon.page) === '/admin/login', pathOf(anon.page));
  await anon.close();

  const s = await session('tok-student');
  await s.go('/admin');
  check(J, 'student: /admin is refused', pathOf(s.page) !== '/admin', pathOf(s.page));
  await s.go('/teacher');
  check(J, 'student: /teacher is refused', pathOf(s.page) !== '/teacher', pathOf(s.page));
  const adminApi = await s.api('/api/admin/activation-codes/bulk');
  check(J, 'student: admin API answers 401/403', adminApi === 401 || adminApi === 403, String(adminApi));
  const arenaAdmin = await s.api('/api/arena/admin');
  check(J, 'student: arena admin API answers 401/403', arenaAdmin === 401 || arenaAdmin === 403, String(arenaAdmin));
  const otherUser = await s.api('/api/arena/notifications?userId=00000000-0000-4000-8000-0000000000a1');
  check(J, "student: another user's arena data answers 403", otherUser === 403, String(otherUser));
  check(J, 'no page errors', s.errors.length === 0, s.errors.slice(0, 2).join(' | '));
  await s.close();
}

// J2 — A new student's own pages: dashboard, progress, account. Only real figures.
{
  const J = 'J2 student pages';
  for (const [w, h] of [[1360, 900], [390, 844]]) {
    const s = await session('tok-student', { width: w, height: h });
    for (const path of ['/student-dashboard', '/progress', '/account']) {
      await s.go(path);
      await s.page.waitForTimeout(1500);
      const text = await s.page.locator('body').innerText();
      check(J, `${path} @${w}: stays signed in`, pathOf(s.page) === path, pathOf(s.page));
      const found = INVENTED.filter((x) => text.includes(x));
      check(J, `${path} @${w}: no invented figures`, found.length === 0, found.join(', '));
    }
    check(J, `@${w}: no page errors`, s.errors.length === 0, s.errors.slice(0, 2).join(' | '));
    await s.close();
  }
}

// J3 — Account: data requests open WhatsApp with the request written out.
{
  const J = 'J3 account data requests';
  const s = await session('tok-student');
  await s.go('/account');
  const privacyTab = s.page.getByRole('button', { name: /privacy/i }).first();
  if (await privacyTab.count()) await privacyTab.click().catch(() => {});
  await s.page.waitForTimeout(600);
  const exportLink = s.page.getByRole('link', { name: 'Request data export on WhatsApp' });
  const deleteLink = s.page.getByRole('link', { name: 'Request account deletion on WhatsApp' });
  const eh = (await exportLink.count()) ? await exportLink.getAttribute('href') : null;
  const dh = (await deleteLink.count()) ? await deleteLink.getAttribute('href') : null;
  check(J, 'data export link goes to WhatsApp with the request', !!eh && eh.startsWith('https://wa.me/') && decodeURIComponent(eh).includes('copy of my Samyak Guru account data'), eh ?? 'not found');
  check(J, 'deletion link goes to WhatsApp with the request', !!dh && dh.startsWith('https://wa.me/') && decodeURIComponent(dh).includes('permanently delete'), dh ?? 'not found');
  await s.close();
}

// J4 — Teacher: dashboard shows no invented classes or batches; staff menu.
{
  const J = 'J4 teacher';
  const t = await session('tok-teacher');
  await t.go('/teacher');
  await t.page.waitForTimeout(1500);
  const text = await t.page.locator('body').innerText();
  check(J, 'teacher dashboard opens', pathOf(t.page) === '/teacher', pathOf(t.page));
  const found = ['Botany: Photosynthesis', '142', 'LIVE NOW', '3 student papers'].filter((x) => text.includes(x));
  check(J, 'no invented classes, batches or counts', found.length === 0, found.join(', '));
  await t.go('/admin/questions');
  const labels = (await t.page.getByRole('navigation', { name: 'Admin' }).getByRole('link').allInnerTexts()).map((x) => x.trim());
  check(J, 'teacher gets the content menu', labels.includes('Questions') && !labels.includes('Orders'), `${labels.length} entries`);
  check(J, 'no page errors', t.errors.length === 0, t.errors.slice(0, 2).join(' | '));
  await t.close();
}

// J5 — Staff roles: each opens its own pages and is refused others.
{
  const J = 'J5 staff access';
  const cases = [
    ['tok-finance', '/admin/orders', '/admin/settings'],
    ['tok-support', '/admin/doubts', '/admin/orders'],
    ['tok-content', '/admin/cee-visual/lessons', '/admin/users'],
    ['tok-admin', '/admin/settings', null],
  ];
  for (const [tok, allowed, refused] of cases) {
    const s = await session(tok);
    await s.go(allowed);
    check(J, `${tok}: opens ${allowed}`, pathOf(s.page) === allowed, pathOf(s.page));
    if (refused) {
      const status = await s.api(refused);
      check(J, `${tok}: ${refused} is refused (redirect)`, status === 307 || status === 302, String(status));
    }
    await s.close();
  }
}

// J6 — Public pages a visitor sees: real counts, no unconfirmed testimonials.
{
  const J = 'J6 public pages';
  const v = await session(null);
  for (const path of ['/', '/about', '/pricing', '/question-bank', '/results', '/does-not-exist']) {
    await v.go(path);
    await v.page.waitForTimeout(1200);
    const text = await v.page.locator('body').innerText();
    const found = INVENTED.concat(['Aayush Adhikari', 'Sushila Karki', 'over 15,000']).filter((x) => text.includes(x));
    check(J, `${path}: no invented figures or unconfirmed names`, found.length === 0, found.join(', '));
  }
  const meta = await (await v.ctx.request.get(BASE + '/')).text();
  check(J, 'home page metadata has no "15,000+"', !meta.includes('15,000+'));
  check(J, 'home page publishes no named reviews to search engines', !meta.includes('Prashant Adhikari'));
  check(J, 'no page errors', v.errors.length === 0, v.errors.slice(0, 2).join(' | '));
  await v.close();
}

await browser.close();
let failed = 0;
for (const r of results) {
  if (!r.ok) failed++;
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  [${r.journey}] ${r.name}${r.detail ? '  — ' + r.detail : ''}`);
}
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
