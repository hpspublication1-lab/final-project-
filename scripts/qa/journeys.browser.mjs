// Signed-in journeys, run in Chrome against a local build that points at
// scripts/qa/mock-supabase.mjs (no production data). See scripts/qa/README.md.
//
//   BASE=http://localhost:4033 node scripts/qa/journeys.browser.mjs
//
// Prints one PASS/FAIL line per check and exits 1 if any check fails.
import { chromium } from 'playwright-core';
import { USERS } from './fixtures.mjs';

const BASE = process.env.BASE || 'http://localhost:4033';
const b64url = (s) => Buffer.from(s).toString('base64url');
const jwt = (tok) => `${b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${b64url(JSON.stringify({ sub: tok, role: 'authenticated', exp: 4102444800 }))}.${tok}`;
const cookieValue = (tok) =>
  'base64-' + b64url(JSON.stringify({ access_token: jwt(tok), token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, refresh_token: 'r', user: { id: USERS[tok].id, email: USERS[tok].email } }));
const cookieFor = (tok) => ({ name: 'sb-127-auth-token', value: cookieValue(tok), domain: new URL(BASE).hostname, path: '/' });

const results = [];
const check = (journey, name, ok, detail = '') => results.push({ journey, name, ok, detail });
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });

async function session(tok, { width = 1360, height = 900 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, bypassCSP: true });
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

// The sample exam in scripts/qa/fixtures.mjs: six questions, keys A B C D A B,
// +1 / -0.25. Answering 1-4 right and 5-6 wrong scores 4 - 0.5 = 3.5 of 6.
const MOCK_DB = process.env.MOCK_DB || 'http://127.0.0.1:54399';
const QA_KEY = { 1: 'A', 2: 'B', 3: 'C', 4: 'D', 5: 'A', 6: 'B' };
const QA_WRONG = { 5: 'C', 6: 'D' };
async function startSampleExam(page) {
  await page.getByText('QA sample mock (CEE)', { exact: true }).waitFor({ timeout: 60000 });
  const card = page
    .locator('div')
    .filter({ has: page.getByText('QA sample mock (CEE)', { exact: true }) })
    .filter({ has: page.getByRole('button', { name: /View Instructions/ }) })
    .last();
  await card.getByRole('button', { name: /View Instructions/ }).click();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Begin Examination' }).click();
  await page.getByText(/\[QA sample \d\]/).first().waitFor({ timeout: 30000 });
}
async function answerSampleExam(page) {
  const seen = [];
  for (let i = 0; i < 6; i++) {
    const stem = await page.getByText(/\[QA sample \d\]/).first().innerText();
    const n = Number(stem.match(/QA sample (\d)/)[1]);
    seen.push(n);
    await page.getByRole('button', { name: new RegExp(`QA option ${QA_WRONG[n] ?? QA_KEY[n]} for ${n}$`) }).click();
    await page.getByRole('button', { name: /Save & Next/ }).click();
    await page.waitForTimeout(300);
  }
  return seen;
}
async function submitSampleExam(page) {
  await page.getByRole('button', { name: 'Final Submit' }).click();
  const response = page.waitForResponse((r) => r.url().includes('/api/exams/submit'), { timeout: 30000 });
  await page.getByRole('button', { name: 'Yes, Submit Exam' }).click();
  return response;
}
const studentAttempts = async () =>
  (await (await fetch(`${MOCK_DB}/__qa/tables/exam_attempts`)).json()).filter((a) => a.student_id === USERS['tok-student'].id);

// J7 — Mock exam: a student takes the sample exam and the server scores it.
{
  const J = 'J7 mock exam';
  const s = await session('tok-student');
  s.page.setDefaultTimeout(20000);
  const before = (await studentAttempts()).length;
  await s.go('/mock-tests');
  await startSampleExam(s.page);
  check(J, 'sample exam opens with its 6 questions', (await s.page.getByRole('button', { name: /^[1-6]$/ }).count()) === 6);
  const seen = await answerSampleExam(s.page);
  check(J, 'every question was shown once', [...seen].sort().join('') === '123456', seen.join(','));
  const r = await submitSampleExam(s.page);
  const body = await r.json().catch(() => ({}));
  const res = body.result || body;
  check(J, 'server accepts the submission', r.status() === 200 && body.success === true, `${r.status()} ${body.error || ''}`);
  check(J, 'server scores 3.5 of 6 (4 right, 2 wrong)', res.score === 3.5 && res.correctAnswers === 4 && res.incorrectAnswers === 2, JSON.stringify({ score: res.score, c: res.correctAnswers, w: res.incorrectAnswers }));
  await s.page.getByRole('button', { name: /Back to Mock Tests/ }).waitFor({ timeout: 20000 });
  const text = await s.page.locator('body').innerText();
  check(J, 'result page shows the server score', /3\.5/.test(text));
  check(J, 'result page has no rank-predictor card (hidden by the owner)', !/Verified Benchmark|Scholarship Probability|All-Nepal Rank:/.test(text));
  const attempts = await studentAttempts();
  const latest = attempts[attempts.length - 1];
  check(J, 'attempt saved for this student with that score', attempts.length > before && Number(latest?.score) === 3.5, JSON.stringify(latest || {}).slice(0, 160));
  check(J, 'no page errors', s.errors.length === 0, s.errors.slice(0, 2).join(' | '));
  await s.close();
}

// J8 — Submission fails once: no made-up score, answers kept, retry succeeds.
{
  const J = 'J8 failed submission';
  const s = await session('tok-student');
  s.page.setDefaultTimeout(20000);
  let refuseNext = true;
  await s.page.route('**/api/exams/submit', async (route) => {
    if (refuseNext) {
      refuseNext = false;
      return route.fulfill({ status: 502, contentType: 'text/html', body: '<html>Bad gateway</html>' });
    }
    return route.continue();
  });
  await s.go('/mock-tests');
  await startSampleExam(s.page);
  await answerSampleExam(s.page);
  const first = await submitSampleExam(s.page);
  check(J, 'first submission fails (simulated 502)', first.status() === 502, String(first.status()));
  const panel = s.page.getByRole('alertdialog');
  await panel.waitFor({ timeout: 10000 }).catch(() => {});
  check(J, 'student is told the exam was not submitted', await panel.getByText('Your exam was not submitted').isVisible().catch(() => false));
  const panelText = (await panel.innerText().catch(() => '')).replace(/\s+/g, ' ');
  check(J, 'the 6 answers are reported as kept', panelText.includes('Your 6 answers are still saved'), panelText.slice(0, 160));
  const shownResult = await s.page.getByRole('button', { name: /Back to Mock Tests|Retake Examination/ }).count();
  check(J, 'no score is shown for the failed submission', shownResult === 0);
  const retryButton = panel.getByRole('button', { name: 'Try Submitting Again' });
  if (await retryButton.count()) {
    const retry = s.page.waitForResponse((r) => r.url().includes('/api/exams/submit'), { timeout: 30000 });
    await retryButton.click();
    const second = await retry;
    const body = await second.json().catch(() => ({}));
    const res = body.result || body;
    check(J, 'retry is accepted and scores the kept answers 3.5', second.status() === 200 && res.score === 3.5, `${second.status()} ${res.score}`);
    await s.page.getByRole('button', { name: /Back to Mock Tests/ }).waitFor({ timeout: 20000 }).catch(() => {});
    check(J, 'result page appears after the retry', (await s.page.getByRole('button', { name: /Back to Mock Tests/ }).count()) > 0);
  } else {
    check(J, 'retry is offered', false, 'no "Try Submitting Again" button');
  }
  check(J, 'no page errors', s.errors.length === 0, s.errors.slice(0, 2).join(' | '));
  await s.close();
}

// J9 — Course pages show counted figures only, and the share card is served.
{
  const J = 'J9 course figures';
  const v = await session(null);
  await v.go('/cee-medical-entrance');
  const tile = async (label) => {
    const box = v.page.locator('div').filter({ has: v.page.getByText(label, { exact: true }) }).last();
    return (await box.innerText().catch(() => '')).replace(label, '').trim();
  };
  const mocks = await tile('CEE Mock Tests');
  const videos = await tile('Concept Video Lessons');
  const body = await v.page.locator('body').innerText();
  check(J, 'no "50+" or "180+" on the CEE course page', !/\b50\+|180\+/.test(body));
  check(J, 'video tile shows the live count (1 sample lecture)', videos === '1', videos);
  const modules = (await v.page.getByText(/^MODULE \d/).allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
  check(J, 'curriculum: only Physics has a count, from its 1 sample video', modules.join(' | ') === 'MODULE 1 | MODULE 2 | MODULE 3 · 1 LESSON | MODULE 4', modules.join(' | '));

  await v.go('/ielts-preparation');
  const ielts = await v.page.locator('body').innerText();
  check(J, 'IELTS page: no "Cambridge" and no fixed test or drill counts', !/Cambridge|40\+|100\+/.test(ielts));
  check(J, 'IELTS page: no practice-test tile while there are no IELTS tests', !ielts.includes('Practice Tests'));

  const old = await v.ctx.request.get(BASE + '/english/cambridge', { maxRedirects: 0 });
  check(J, '/english/cambridge redirects to /english/ielts-practice', [301, 308].includes(old.status()) && (old.headers()['location'] || '').endsWith('/english/ielts-practice'), `${old.status()} ${old.headers()['location']}`);
  for (const path of ['/english', '/english/ielts-practice', '/english/syllabus', '/faq']) {
    await v.go(path);
    check(J, `${path}: no "Cambridge"`, !/Cambridge/.test(await v.page.locator('body').innerText()));
  }
  await v.go('/cee-medical-entrance');
  check(J, 'CEE page no longer promises chapter video lectures', !/chapter video/i.test(await v.page.locator('body').innerText()));

  await v.go('/see');
  await v.page.waitForTimeout(1500);
  const see = await v.page.locator('body').innerText();
  check(J, 'SEE page: no fixed figures (200+, 10,000+, 10K+, 80+, 10-year, 2072)', !/200\+|10,000\+|10K\+|80\+|10-year|10-Year|2072/.test(see));
  check(J, 'SEE page: past-paper figures come from the data (8 papers, 5 years)', see.includes('8 past papers from 2077–2081 BS') && see.includes('5-Year Solution Vault'));

  const card = await v.ctx.request.get(BASE + '/og-image.png');
  check(J, 'share card is served as a PNG', card.status() === 200 && card.headers()['content-type'] === 'image/png', `${card.status()} ${card.headers()['content-type']}`);
  await v.close();

  const s = await session('tok-student');
  await s.go('/mock-tests');
  await s.page.getByText('QA sample mock (CEE)', { exact: true }).waitFor({ timeout: 60000 }).catch(() => {});
  const all = (await s.page.getByRole('button', { name: /^All Tests \(\d+\)$/ }).innerText().catch(() => '')).match(/\d+/)?.[0];
  check(J, 'mock-test tile equals the tests a CEE student sees', !!mocks && mocks === all, `page ${mocks}, mock-tests ${all}`);
  await s.close();
}

await browser.close();
let failed = 0;
for (const r of results) {
  if (!r.ok) failed++;
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  [${r.journey}] ${r.name}${r.detail ? '  — ' + r.detail : ''}`);
}
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
