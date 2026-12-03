# Regression test report

2 December 2026. Every run below actually happened. Nothing listed as "not run" has been tested.

## Release candidate `release/platform-fixes-rc1` (`f54239d`)
Production `a15e0f9`, plus PRs #8, #10, #11, #12, #13, #14, #15 and #16, merged with **no conflicts**.

| Check | Result |
|---|---|
| `tsc --noEmit` | clean |
| Unit suite (vitest) | **860 passed**, 41 skipped. Production baseline is 775 passed; the 85 new tests break down as #8 51, #11 15, #12 5, #13 2, #14 4, #15 4, #16 4. Skipped tests are database integration tests that need the local Postgres harness. |
| `next build` with Next 15.5.29 | succeeds |
| Browser smoke (Chrome, local `next start`, Supabase unreachable, so signed-out states only), at 1360×900 and 375×812 | 14/14 pass, see below |

Browser checks, run at both sizes:
- The home page loads (200).
- Signed-out bookmarks shows "Sign In", linking to `/login?redirect=/bookmarks`.
- `/ai-studio` ends at `/ai-tutor`.
- The leaderboard meta description has no invented student count.
- Signed-out `/admin/analytics` goes to `/admin/login`.
- No uncaught page errors.

Progress page, signed out with no data (`evidence-progress-rc1.png`):
- Every figure shows a dash, and the rank reads "Not ranked yet".
- None of the old invented values appear ("Rank #84", "14,200", "Genetics & Linkage Maps", 12.8%, 36.5h, 850, 71.5%, 82%).

## Per-PR runs
| PR | New tests | Tests that fail on the old code | Suite on its branch |
|---|---|---|---|
| #8 arena auth | 51 | 36 | 826 passed |
| #10 dependencies | 0 | n/a | 775 passed (unchanged) + `next build` |
| #11 activation codes | 15 | 14 | 790 passed |
| #12 autonomous console | 5 | 4 | 780 passed |
| #13 links, buttons, teacher data | 2 | 2 | 777 passed |
| #14 student figures | 4 | 2 | 779 passed |
| #15 championship | 4 | 3 | 779 passed |
| #16 simulated AI | 4 | — (2 are file checks) | 779 passed |

## Deployed previews (production environment variables, production database)
| Preview | Checked |
|---|---|
| PR #8 `dpl_FMSZWXp2D5j5VH2tRkci9gn7T5X2` | Anonymous `/api/arena/admin`, `/monitoring` and `/notifications` return 401. The home page returns 200. |
| PR #10 `dpl_AkU9aqrF8WttDSEQ2sPUJLQABZ2s` | Home, `/courses` and `/mock-tests` return 200. Signed-out `/student-dashboard` and `/admin` redirect to their sign-in pages. |
| PR #13 `dpl_42471fdxwVRr6NrXT97DbQvXx1xg` | READY. `/bookmarks` returns 200. |
| PR #14 `dpl_JQoBs31pp2SHGWceVqfEjHiq3Ppb` | READY |

## Not run yet
- **Signed-in journeys:** student, teacher, admin and payment staff. Signing in to a preview means using the production database with real accounts, so these need test accounts or a staging database.
- **Payment lifecycle:** needs sandbox credentials.
- **Responsive testing** at 320, 768, 1024 and 1920.
- **Lighthouse.**

## Signed-in journeys (2 Dec 2026, night): `scripts/qa/journeys.browser.mjs`
Run against a local build of PR #19 (production `f688c38` plus #19), pointed at `scripts/qa/mock-supabase.mjs`: a stand-in for Supabase auth with student, teacher and four staff users and empty data. No production data was involved.

**44/44 pass.**

| Journey | Checks | Result |
|---|---|---|
| J1 sign-in gates (visitor and student kept out of staff areas and admin APIs; another user's arena data is refused) | 8 | pass |
| J2 student pages: dashboard, Progress, Account at 1360 and 390 wide (stay signed in, no invented figures) | 14 | pass |
| J3 account data export and deletion requests (WhatsApp with the request written out) | 2 | pass |
| J4 teacher (no invented classes or batches; content menu) | 4 | pass |
| J5 staff access (payment, support, content and admin: own pages open, others redirect 307) | 7 | pass |
| J6 public pages (no invented figures or unconfirmed names; metadata; no named reviews for search engines) | 9 | pass, after two fixes it found in #19 |

## Mock exam journeys (2 Dec 2026, late): J7 and J8, PR #21
The stand-in now keeps an in-memory database seeded with made-up "QA sample" content (`scripts/qa/fixtures.mjs`): two subjects, two chapters, six questions with keys A B C D A B, one 10-minute CEE exam (+1 / −0.25), a note and a video. It only exists in that process. The browser opens pages with `bypassCSP` because the site's CSP allows only `https://` for the database host and the stand-in is `http://`.

| Journey | Checks | Production code (`8d18cca`) | PR #21 |
|---|---|---|---|
| J7 take the sample exam: 4 right, 2 wrong; server scores 3.5 / 6; result page shows it; attempt saved for that student | 7 | not run separately | pass |
| J8 the first submit gets a 502: student told it was not submitted, 6 answers kept, no score shown, retry scores 3.5 | 6–7 | **2 of 6 pass**: the page showed "OFFICIAL RESULT · Server-Scored −1.5 / 6, 0 correct, 6 incorrect" and offered no retry | 7/7 pass |

**All journeys on PR #21: 58/58.** Admin-menu check: 46/46.

Building these journeys also turned up:
- **SEE mock exams padded with fake multiple choice** (PR #20): written board questions were turned into four-option MCQs with invented options.
- **The rank-predictor card** on every result (listed in `RELEASE_READINESS.md` as waiting on the owner).

**Not covered yet:** enrolment, opening a lesson, and payment. Payment waits until the Preview Fonepay settings are confirmed as the test merchant.
