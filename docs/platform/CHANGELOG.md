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
