# Signed-in browser checks without a real database

`mock-supabase.mjs` stands in for Supabase auth and REST on `127.0.0.1:54399`.
It has four staff users (admin, payment staff, support staff, content
manager), selected by the access token in the session cookie, and returns
empty data for every table. That makes it possible to render admin pages as
each role and check menus and access rules, with no production data involved.

```bash
node scripts/qa/mock-supabase.mjs &
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 NEXT_PUBLIC_SUPABASE_ANON_KEY=x SUPABASE_SERVICE_ROLE_KEY=x npx next build
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 NEXT_PUBLIC_SUPABASE_ANON_KEY=x SUPABASE_SERVICE_ROLE_KEY=x npx next start -p 4032 &
node scripts/qa/admin-menu.browser.mjs   # needs playwright-core and Chrome
```

## Signed-in journeys

`journeys.browser.mjs` runs 44 checks in six journeys against such a build:

| Journey | What it checks |
|---|---|
| J1 sign-in gates | Visitors and students stay out of staff areas and admin APIs, and can't read another user's arena data |
| J2 student pages | Dashboard, Progress and Account stay signed in and show no invented figures (desktop and phone) |
| J3 account data requests | Data export and deletion open WhatsApp with the request written out |
| J4 teacher | Teacher dashboard has no invented classes or batches; teacher gets the content menu |
| J5 staff access | Payment, support and content staff open their own pages and are redirected from others |
| J6 public pages | No invented figures or unconfirmed testimonials; metadata has no "15,000+"; no named reviews for search engines |

```bash
BASE=http://localhost:4033 node scripts/qa/journeys.browser.mjs   # exits 1 if any check fails
```

The stand-in has no data, so journeys that need content (enrolment, a lesson, a mock exam, payment) are not covered yet: they need fixtures or a staging database.
