# Signed-in browser checks without a real database

`mock-supabase.mjs` stands in for Supabase auth and REST on `127.0.0.1:54399`.
It knows six users (admin, payment staff, support staff, content manager,
teacher, student), chosen by the access token in the session cookie, and keeps
an in-memory copy of the made-up sample data in `fixtures.mjs`: two subjects,
two chapters, six questions, one mock exam, one note and one video. Everything
is labelled "QA sample", lives only in this process, and is gone when it stops.
No production data is involved.

The stand-in answers the PostgREST calls the site makes: `eq/neq/gt/gte/lt/lte/
in/is/like/ilike/not.` filters, `order`, `limit`/`offset`/`Range`, counts,
single-row reads, inserts, upserts, updates, deletes and a few RPCs. It ignores
column lists and returns whole rows. To see what a test wrote:

```bash
curl http://127.0.0.1:54399/__qa/tables/exam_attempts
QA_LOG=1 node scripts/qa/mock-supabase.mjs   # print every request
```

The browser scripts open pages with `bypassCSP`, because the site's
Content-Security-Policy only allows `https://` for the database host and the
stand-in is plain `http://`. The site's headers are unchanged.

```bash
node scripts/qa/mock-supabase.mjs &
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 NEXT_PUBLIC_SUPABASE_ANON_KEY=x SUPABASE_SERVICE_ROLE_KEY=x npx next build
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 NEXT_PUBLIC_SUPABASE_ANON_KEY=x SUPABASE_SERVICE_ROLE_KEY=x npx next start -p 4032 &
node scripts/qa/admin-menu.browser.mjs   # needs playwright-core and Chrome
```

## Signed-in journeys

`journeys.browser.mjs` runs 68 checks in nine journeys against such a build:

| Journey | What it checks |
|---|---|
| J1 sign-in gates | Visitors and students stay out of staff areas and admin APIs, and can't read another user's arena data |
| J2 student pages | Dashboard, Progress and Account stay signed in and show no invented figures (desktop and phone) |
| J3 account data requests | Data export and deletion open WhatsApp with the request written out |
| J4 teacher | Teacher dashboard has no invented classes or batches; teacher gets the content menu |
| J5 staff access | Payment, support and content staff open their own pages and are redirected from others |
| J6 public pages | No invented figures or unconfirmed testimonials; metadata has no "15,000+"; no named reviews for search engines |
| J7 mock exam | A student takes the sample exam (4 right, 2 wrong); the server scores it 3.5 / 6, the result page shows that with no rank-predictor card, and the attempt is saved for that student |
| J8 failed submission | The first submit gets a 502: the student is told it was not submitted, the 6 answers are kept, no score is shown, and the retry scores 3.5 |
| J9 course figures | CEE: no "50+"/"180+", live video tile, mock-test tile equals the tests a CEE student sees, curriculum counts from per-subject videos. IELTS: no "Cambridge" or fixed counts. SEE: past-paper figures from the data, no fixed claims. The share card is served |

```bash
BASE=http://localhost:4033 node scripts/qa/journeys.browser.mjs   # exits 1 if any check fails
```

Not covered yet: enrolment, opening a lesson, and payment. Payment checks wait
until the Preview Fonepay settings are confirmed as the test merchant.

## Phone-to-desktop layout

`responsive.browser.mjs` opens 23 pages (11 public, 8 student, the teacher
dashboard and 3 admin pages) at 320, 375, 768, 1024, 1440 and 1920 px wide.
It fails a page-width that scrolls sideways (naming the elements that stick
out, ignoring content inside a scroll box) or throws an error. On phone widths
it also counts buttons and links smaller than 24 x 24 px as candidates to
review, since text links in a list are usually covered by WCAG's spacing
exception. Screenshots at 375 and 1440 go to `OUT`.

```bash
BASE=http://localhost:4038 OUT=/tmp/resp node scripts/qa/responsive.browser.mjs   # exits 1 on any failure
```
