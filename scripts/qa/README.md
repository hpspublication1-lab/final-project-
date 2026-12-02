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
