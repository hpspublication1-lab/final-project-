# Changelog — platform reorganisation

Changes made under the Master Platform Reorganisation directive. Each entry links the branch or PR, what changed, and how it was tested. Production is untouched until you approve a release.

## 2 December 2026

### Recovery checkpoint
- Branch `checkpoint/pre-platform-reorg-20261202` at `a15e0f9` (the code live on samyakcee.com). Rollback deployments: `dpl_HXjBFwFx4rb8FEuT3Juhzj33Fqpj` (current), `dpl_C4dMcPdZYSizaoaUqwtGfNh1GCZi` (previous).

### Security — PR #8 `fix/arena-api-auth` (not deployed to production)
- `/api/arena/admin` and `/api/arena/monitoring` now require the `admin:access` permission.
- Ten arena routes (daily-missions, friends, notifications, privacy, profile POST, recent-opponents, rivals, subject-ratings, weakness-hunter, presence) take the user from the session; a `userId` for someone else returns 403. Public profile reads (GET) unchanged.
- New helper `src/lib/arena/arenaAuth.ts`.
- **Tests:** 51 new route tests (36 fail on the old code); full unit suite 826/826. Preview `dpl_FMSZWXp2D5j5VH2tRkci9gn7T5X2`: anonymous calls to `/api/arena/admin`, `/api/arena/monitoring` and `/api/arena/notifications` return 401; home page 200.
- **Compatibility:** every caller in the web app already sends the signed-in user's own id with its session cookie. A mobile app calling these routes would need to send its session (bearer token); `getSessionUser` accepts both.

### Audit tooling and Phase 1 reports — branch `feat/platform-audit`
- `scripts/audit/inventory.mjs`: static inventory of pages, API routes, buttons, links, forms, API calls, tables, RPCs and environment variable names (names only), with checks for broken links, dead buttons, calls to missing routes, routes without auth, hard-coded statistics and unlinked pages.
- `scripts/audit/render-docs.mjs`: renders the route and API tables.
- Reports in `docs/platform/`: PLATFORM_AUDIT, FEATURE_INVENTORY, ROUTE_ARCHITECTURE, BUTTON_FUNCTIONALITY_MATRIX, API_INTEGRATION_REPORT, SECURITY_AUDIT, DATABASE_INTEGRITY_REPORT, ADMIN_ARCHITECTURE, RELEASE_READINESS.
- No application code changed on this branch.

### Security — PR #10 `fix/dependency-advisories`
- next 15.5.18 → 15.5.29, eslint-config-next → 15.5.29, zod → 4.6.7, `npm audit fix` (non-breaking). Production-dependency advisories 21 → 9; critical 2 → 0.
- **Tests:** tsc clean; 775 passed / 41 skipped (unchanged); `next build` OK. Preview `dpl_AkU9aqrF8WttDSEQ2sPUJLQABZ2s`: home, courses, mock tests 200; signed-out `/student-dashboard` and `/admin` redirect to their sign-in pages.

### Activation codes — PR #11 `fix/activation-codes`
- Bulk route requires `coupons:manage` (was refusing everyone); single-code form generated server-side with Web Crypto and a checksum; failed or partial saves reported honestly; legacy codes redeemable; atomic single-use lock; code released if the plan upgrade fails; 5 attempts/minute.
- **Tests:** 15 new (14 fail on old code); 790 passed / 41 skipped.

### Autonomous console — PR #12 `fix/autonomous-console`
- Question generation, automatic reminders and the background worker answer 423 (switched off) with the reason; routes check real permissions; console no longer claims "24/7 active" or "0 errors"; master sweep removed.
- **Tests:** 5 new; 780 passed / 41 skipped.

### Process note
- While smoke-testing the PR #10 preview (which runs today's production code against the production database), `/api/arena/admin` was called by mistake and returned real student names and IDs. Nothing was stored or repeated. It confirms S1 is exploitable on the live site. Unpatched endpoints are not to be called again.

### Links, buttons, teacher data — PR #13 `fix/broken-links-and-buttons`
- Admin analytics sidebar links and Sign Out; bookmarks sign-in link; account data-export/deletion via WhatsApp; study materials → real library; dead exam-table icons removed; teacher Launch Session/Upload wired; teacher overview reads `scheduled_at` and has no invented batches, classes or counts.
- **Tests:** 2 new; 777 passed / 41 skipped. Preview `dpl_42471fdxwVRr6NrXT97DbQvXx1xg` READY.

### Student figures — PR #14 `fix/no-invented-student-numbers`
- Dashboard API: no free points, default streak, rank, cohort or percentile. Analytics tab and Progress page show only the student's own figures or a dash; unsourced admission forecaster hidden; leaderboard description without "40,000+".
- **Tests:** 4 new; 779 passed / 41 skipped.

### Championship — PR #15 `fix/championship-server-scores`
- Championship matches count only from server-graded results; battle page syncs after grading.
- **Tests:** 4 new; 779 passed / 41 skipped.

### Simulated AI — PR #16 `fix/remove-simulated-ai`
- `/ai-studio` redirects to `/ai-tutor`; menu entries removed; AI coach states only what it was sent.
- **Tests:** 4 new; 779 passed / 41 skipped.

### Corrections to the Phase 1 report
- S7 (battle answers sent to the browser) was a false positive: the route strips them.
- "Join Live" works (click bubbles to the card); "View Details" is in a component that isn't rendered; the account "Download" button belonged to the invented study-materials list, not purchases.

## 2 December 2026, evening — production release
- Owner approved (multiple-choice answers): deploy all 8 fixes. PRs #8, #10, #11, #12, #13, #14, #15, #16 merged into `recovery/production-nov12` (`12a0218`). That tree is identical to the tested release candidate (0 files differ).
- Production deployment `dpl_6MArWtJGAFnm6pKLup3Gx83hZMgG`, live on samyakcee.com.
  - Checked: `/api/arena/admin` and activation-code minting answer 401; mock tests and the championship board load; no runtime errors after release.
  - Rollback: `dpl_HXjBFwFx4rb8FEuT3Juhzj33Fqpj`.

### PR #17 `fix/redeem-extend-results-popup` (owner decisions)
- Activation codes add days to an active plan and keep the higher plan. A plan with no end date is never replaced.
- `/results` hides the named students until they are confirmed.
- The welcome pop-up uses live counts from `/api/public/content-counts`. On the preview these are **151 notes** (the site claimed 1,200+) and **297 video lectures** (claimed 300+).
- **Tests:** 11 new; 871 passed.

### PR #18 `feat/admin-menu` (owner's next priority)
- One admin menu for every staff role, built from the same rules the middleware enforces.
- Fixes S14: payment staff could open every admin page.
- **Tests:** 13 new; 873 passed. Browser: 44/44 menu checks as four roles at desktop and phone sizes, using `scripts/qa` (a local stand-in for Supabase auth with empty data).

## 2 December 2026, night — second release (PRs #17, #18)
- Owner approved by multiple choice: "Both, after preview check"; live counts wherever the notes claim appears.
- PR #17 gained a commit: the About page and premium gate use live counts, including published practice questions.
- **Release candidate 2** (`release/platform-fixes-rc2`):
  - 884 unit tests pass; tsc is clean; `next build` succeeds.
  - Local browser checks: 16/16 public-page checks pass. As four staff roles, 45 of 46 role-menu checks pass in the script; the payment-staff redirect it flagged was confirmed by curl as 307 to `/admin?error=finance_role_restricted`.
  - Preview `dpl_749JGGg2WPpytf3w4Zwa2NXxXMTK`: the counts endpoint returns 151 notes, 297 video lectures and **3,267 published practice questions**; `/api/arena/admin` returns 401.
- PRs #17 and #18 were merged into `recovery/production-nov12` (`f688c38`), with a tree identical to RC2. Production deployment: `dpl_AV5GQADfnNgaYsrUp36xnAX8EUH2`.
- **Still claimed elsewhere:** "15,000+ MCQs" appears in the public nav, the site metadata, the 404 page, the programs section and the dashboard search. The real figure is 3,267 published questions. Waiting on the owner's decision.

## 2 December 2026, late — third release (PR #19) and mock-exam fixes
### PR #19 `fix/live-question-count` (owner: "Live count" everywhere)
- Replaced "15,000+ MCQs" with the live published-question count across the site, metadata and AI tutor prompt.
- Removed invented student counts and unconfirmed reviews from the home page and search-engine data.
- **Tests:** 887 unit, plus a guard test against invented counts. Browser: 44/44 signed-in journey checks.
- Merged as `8d18cca`. Production deployment `dpl_HzMjuvm437inSGNoNnBFx3P9bQ29` on samyakcee.com. Rollback: `dpl_AV5GQADfnNgaYsrUp36xnAX8EUH2`.

### PR #20 `fix/see-mock-fillers` (open)
- SEE mock exams no longer fill a shortfall with written board questions dressed up as multiple choice. `/api/exams/questions` reports `requestedQuestions` and `shortfall`, and the page tells the student when an exam has fewer questions.
- **Tests:** 4 new; 891 passed. Preview `dpl_C2k7ov7R8NjSQcpuf5ziNw4yg1dd`: /mock-tests 200.

### PR #21 `fix/exam-submit-failure` (open)
- A failed exam submission used to show a browser-made score under "Server-Scored" (every answer marked wrong, because the browser has no answer key), wipe the saved answers and toast "Exam submitted and scored!". Now the answers are kept, the student is told it was not submitted, and can retry.
- The countdown no longer resets to the full duration when it reaches 0.
- QA harness: in-memory stand-in with made-up sample data; journeys J7 (exam scored 3.5 / 6) and J8 (failed submit, kept answers, retry).
- **Tests:** 887 unit; 58/58 journeys; 46/46 admin-menu checks. J8 fails 4 of 6 checks on current production.

## 2 December 2026, late — fourth release (PRs #20, #21)
- Owner approved by multiple choice: "Both now".
- **Release candidate 4** (`release/platform-fixes-rc4`, #20 + #21 on production, no conflicts):
  - 891 unit tests pass; tsc is clean; `next build` succeeds.
  - 58/58 signed-in journeys and 46/46 admin-menu checks against a local build with sample data.
  - Preview `dpl_ENVTNjt7NX9dLd3o5cWuxbMKT2Cq`: home and /mock-tests 200; `/api/arena/admin` 401.
- Merged as `bbb9054` (#20) and `d023dfd` (#21); 0 files differ from RC4.
- Production deployment `dpl_FpiZ731Y44W13Gv1myak3SEqqFvu` on samyakcee.com:
  - /mock-tests 200; `/api/arena/admin` 401; no runtime errors after release.
  - Rollback: `dpl_HzMjuvm437inSGNoNnBFx3P9bQ29`.

### Owner decisions (multiple choice) and PR #22 `fix/rank-card-and-course-stats` (open)
- Rank-predictor card: "Hide it for now". It is off behind `SHOW_RANK_PREDICTOR`.
- CEE course stats: "Live counts". Mock tests are counted as a CEE student sees them (built-in plus published CEE exams); video lessons are active CEE lectures. A tile with an unreadable count is left out.
- Logo: "Keep the S monogram" until the real logo is sent. No change.
- **Tests:** 7 new; 898 passed. Journeys 62/62, including J9: the course page figure equals the /mock-tests count (10 and 10 with sample data).

## 3 December 2026 — fifth release (PR #22) and the next two PRs
- Owner approved #22 ("Yes, deploy now"). Merged as `2e61812`; 0 files differ from the tested branch.
- Production deployment `dpl_EPy7qAH93Zrj4JoYUomwTkBX2o4M`:
  - samyakcee.com's CEE page shows **10 mock tests** (claimed 50+) and **181 video lessons** (claimed 180+).
  - No runtime errors.
  - Rollback: `dpl_FpiZ731Y44W13Gv1myak3SEqqFvu`.

### Owner decisions (multiple choice)
- Other course figures: "Live where countable" (drop the rest, and "Cambridge").
- Share image: "Simple text card".
- Next: "Phone and screen-size checks".

### PR #23 `fix/course-figures-and-share-card` (open)
- **SEE page:** past-paper figures come from the data: 8 papers, 2077–2081 BS, 5 years (it claimed 2072–2081, 10 years). Topic MCQs show 6 (claimed 10K+). Recorded lectures use the live SEE count. "80+ chapters" and "10,000+ model questions" lose their numbers (the SEE bank holds 19).
- **IELTS page:** a live practice-test tile (hidden while there are none). Speaking-drill and module counts removed. "Cambridge" dropped from the course, detail, home and portal copy.
- **CEE curriculum cards:** each shows its subject's live video count.
- **Share card:** `public/og-image.png` is a 1200×630 text card on the brand violet, made by `scripts/brand/share-card.mjs`. The four course pages' missing share images point to it.
- **Tests:** 905 unit; 68/68 journeys.

### Correction found on #23's preview: the CEE video figure live since #22 is wrong
- All **181** videos counted as CEE are filed under SEE subjects: English 74, Compulsory Science 56, Social Studies 33, Compulsory Maths 18.
- Video rows store no course of their own, and the site treats an unlabelled row as CEE.
- #23 (`e65c58e`) counts each video under its subject's course. On the preview against the live database:
  - **CEE: 0 videos.** The tile is left out.
  - **SEE: 297.**
- Students were not affected: the subject pages group videos by subject. Production shows "181" until #23 is deployed.

### PR #24 `fix/narrow-screens` (open)
- `scripts/qa/responsive.browser.mjs` covers 23 pages at 6 widths. The first run passed 118/138.
- Fixes: the VIP-trial bar at 320 px, the home announcement bar at 320 px, and the Admin › Questions header at 320 and 375 px.
- After: **138/138**. Details in `RESPONSIVE_TEST_REPORT.md`.


## 3 December 2026, morning — releases #23–#26 and PR #27
| Release | PRs | Owner's answer | Production deployment | Commit |
|---|---|---|---|---|
| rc5: counted course figures, share card, CEE video figure corrected (181 → none); no sideways scrolling on phones | #23, #24 | "Both now" | `dpl_CxZDAQdERnqCNEo1yF77agJuZDr2` | `e618bcb` |
| "Cambridge" removed site-wide (`/english/cambridge` → `/english/ielts-practice`, redirected); IELTS mock list hidden; CEE video promises dropped | #25 | "Yes, deploy now" | `dpl_4AhxH3b6uhybc3uGqo55yCWc4Do5` | `a103d43` |
| S15: offline downloads have no fixed fallback secret (503 without `BUNNY_TOKEN_KEY`); watermark says "Samyak CEE" | #26 | "Yes, after preview" | `dpl_8uobBFhEa2KzkbNpwag4ouTJykjB` | `116685c` |

Evidence:
- rc5: 907 unit tests; 68/68 journeys; 46/46 admin-menu checks; 138/138 page-widths.
- #25: 74/74 journeys.
- #26: 909 unit tests.
- Every merge matched its tested branch (0 files differ). No runtime errors after each release.

Owner facts and decisions:
- "No CEE videos yet". All 297 videos in the database are SEE's.
- Brand: "Samyak CEE" everywhere. **PR #27** replaces "Samyak Tutor" in 41 files and adds a guard test (910 unit tests). Owner: "Yes, after preview". Merged as `31c1103`; production deployment `dpl_Hizy4CsvRYHHEPpUhj3USPfCLJLa`; no runtime errors.
- Found: the app manifest's icons point to the held-back logo file, so the install icon is missing until a real logo arrives.
- Next: speed report.

## 3 December 2026, midday — course column in the database
- The owner asked to make it live and ran Step 2 himself.
- The first two attempts were rejected before running: his SQL tool's generic parser doesn't accept `DO` or `CREATE FUNCTION`.
  - Rewrote both files as one temporary function (no `DO`). They pass the parser with the Postgres dialect.
  - On a live-shaped Postgres 16 copy: identical to the original, 77/77 lines. The undo restores every value and default. Without the approval line it refuses; it can't be applied twice.
  - Run in Supabase's own SQL Editor.
- Production redeployed as the same commit `31c1103` (`dpl_HtiJrubyD1G3HKHyZp336eT3fhVB`), so running copies re-check the course column.
- Live dashboards: SEE gets its 5 subjects and 311 lessons; CEE its 4 subjects and 89 lessons. No runtime errors.
- I have no database access, so the clean-up's own output hasn't been seen.
