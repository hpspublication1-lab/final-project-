# Samyak Guru platform audit — Phase 1 (discovery)

2 December 2026 · production code `a15e0f9` on `recovery/production-nov12` (live as `dpl_HXjBFwFx4rb8FEuT3Juhzj33Fqpj`) · branch `feat/platform-audit`

## Recovery checkpoint

| What | Where |
|---|---|
| Code | branch `checkpoint/pre-platform-reorg-20261202` = `a15e0f9` (pushed) |
| Deployments | current production `dpl_HXjBFwFx4rb8FEuT3Juhzj33Fqpj`; previous `dpl_C4dMcPdZYSizaoaUqwtGfNh1GCZi` (both rollback candidates in Vercel) |
| Database | **not taken** — no access to the live database from here. Take a Supabase backup (Dashboard → Database → Backups, or `pg_dump`) before any migration |

## Method

`scripts/audit/inventory.mjs` parses all 720 source files with the TypeScript compiler and writes `docs/platform/generated/*.json`; `render-docs.mjs` turns it into the route and API tables. Every finding below was then confirmed by reading the code. Static analysis shows that a button *has* a handler or a link *points* at a real page; it does not prove the handler works. Those are verified journey by journey in later phases with browser tests, and nothing is marked WORKING before that.

## The platform in numbers

| | Count |
|---|---|
| Pages | 140 (41 under `/admin`) |
| API routes | 173 |
| Buttons / with a handler | 1,277 / 1,259 |
| Links (JSX) / navigation targets incl. menus | 621 / 917 |
| Forms / inputs | 49 / 463 |
| `fetch('/api/…')` calls | 197 |
| Database tables used in code / RPCs | 93 / 19 |
| Environment variables read (names only) | 75 |

## Findings

Classification follows the directive. "Verified" means confirmed by reading the code; browser verification follows.

### SECURITY RISK — details in `SECURITY_AUDIT.md`
- **S1, S2, S3 (critical/high): open arena admin and payout routes, and ten arena routes that acted on any `userId` sent to them.** Fixed and tested in **PR #8**, awaiting deployment approval.
- **S4 (high, needs you):** lecture videos listed with playable embed URLs to anyone; safe only if Bunny token authentication is on.
- **S5, S6:** predictable activation codes (fixed, PR #11); a rating endpoint takes a client delta (low: no callers). **S7 was a false positive** (answers are stripped before sending).
- **S12 (high):** the Daily Championship cash prize could be won with browser-reported scores (fixed, PR #15).
- **S13:** AI Studio and the AI coach simulate AI answers (taken offline, PR #16).
- **S9 (high):** Next.js 15.5.18 and zod 4.4.3 have published advisories (2 critical, 10 high across production dependencies); patch upgrades exist.
- The parallel track's security register (`support/security-and-qa`) was checked: its two code findings are already fixed in production; it missed the arena routes.

### BROKEN — verified
| Where | Problem |
|---|---|
| Admin analytics sidebar (`AdminAnalyticsClient.tsx:116–132`) | Links to **5 admin pages that don't exist**: `/admin/notes`, `/admin/battles`, `/admin/subscriptions`, `/admin/payments`, `/admin/support` |
| Bookmarks, signed out (`BookmarksPageClient.tsx:178`) | "Sign In" goes to `/auth/login`, which doesn't exist (login is `/login`) |
| 11 buttons with no action | see `BUTTON_FUNCTIONALITY_MATRIX.md`: **Delete Account**, **Request Data Export** and receipt download (account), **Join Live** (live classes), result details and analytics (student dashboard exams table), "View Details" (subject mastery), admin **Sign Out** (analytics), and three teacher dashboard actions |

### Fabricated or unverifiable content — verified (directive §2, §7)
| Where | What |
|---|---|
| `/results` (`src/app/results/page.tsx`) | Named students with results ("Aayush Adhikari — GPA 3.95", "Sushila Karki — Top 500 Merit List", "Pooja Superior — Band 8.0"), hard-coded. Unless they are real students who consented, these are fabricated testimonials |
| **Student dashboard and Progress page** | Every gap filled with invented numbers: "Rank #84 in Nepal (Top 5%)", "Top 0.8%" of 18,500, a score multiplied by 1.05 and called "projected", fixed subject accuracies, "Among 14,200 Students", free 2,450 points, default streak 5 and rank 14. **Fixed in PR #14** |
| Teacher dashboard | Overview API queried a non-existent column and always showed two invented classes; invented batches (142/210 students), "3 papers", fixed timetable and lesson coverage. **Fixed in PR #13** |
| CEE dashboard (`CeeDashboardView.tsx:441`) | "**1,840** Students" — hard-coded, but the component is **not rendered** anywhere (also `TremorKPICards`, `CollegeAdmissionPredictor`, `SectorsShowcase`): remove in a clean-up |
| Leaderboard page description (`leaderboard/page.tsx:8`) | "Compete with **40,000+** students" — hard-coded |
| `/api/arena/ai-coach` | Returns the **same invented "analysis"** for every student. Fixed in PR #16 |
| `/ai-studio` | Simulated AI with invented citations. Taken offline in PR #16 |
| `/admin/autonomous` | Question generator with wrong answer keys and fake past-year tags, false reminders. Switched off in PR #12 |
| Dashboard admission forecaster | College cutoffs and seat counts with no source. Hidden in PR #14 until checked against MEC data |
| Battle arena bots | Simulated opponent answers; acceptable only if students are told it's a bot (to check in the UI) |

### DISCONNECTED — verified
- **Not linked from anywhere** (reachable only by typing the URL): `/bookmarks`, `/support`, `/parent-dashboard`, `/profile/[username]`, `/english/band-predictor`, `/english/syllabus`, `/english/speaking/simulator`, `/learn`, `/staff`, `/admin/curriculum`, `/admin/flashcards`, `/admin/prebookings`, `/admin/see-importer` and others — full list in `ROUTE_ARCHITECTURE.md` ("unlinked"). Some are intentional (receipts, password reset, CEE preview pages); the student-facing ones above are features students can't find.

### DUPLICATED — verified
- **Two admin navigations**: the analytics page carries its own sidebar (with the broken links above) instead of the shared admin layout.
- **Two admin overviews**: `/admin` and `/admin/dashboard`.
- **Two curriculum managers**: `/admin/curriculum` and `/admin/cee-visual/curriculum` (the second is the verified-syllabus workflow for CEE visuals; the relationship has to be decided, not merged blindly).
- Redirect-only pages (`/dashboard`, `/mock`, `/revise`) are intentional and fine.

### REQUIRES REVIEW — database (details in `DATABASE_INTEGRITY_REPORT.md`)
- **Schema drift**: 11 hand-run SQL files at the repository root (`PRODUCTION-MIGRATION-MASTER.sql`, `FIX-*.sql` …) outside `supabase/migrations`; no record of which ran on production.
- **Tables used in code but created by no migration**: `announcements`, `courses`, `study_plans`, `feedback`, `subscriptions` (and `ai_usage_daily` + four championship tables/functions only in the root scripts). If any is missing on the live database, its feature fails.
- The `cee_*` tables are the unapplied CEE migration (expected; those routes answer 404 until it's applied).

### Licensing — REQUIRES REVIEW
- `/api/ai/generate-image` serves Wikimedia diagrams without attribution; most are CC BY-SA and need credit.

## Blockers (need you or a credential)

| # | Blocker | Unblocks |
|---|---|---|
| B1 | **Approve deploying PR #8** (security fix) | S1–S3 on the live site |
| B2 | Read-only access to the live database schema (Supabase connector, or a `pg_dump --schema-only`) | Database integrity, RLS review, the missing-table question |
| B3 | Bunny Stream: is token authentication on for libraries 379737 and 367785? | S4 |
| B4 | Are the `/results` students real, with consent? | Keep or remove the testimonials |
| B5 | Payment sandbox credentials (eSewa/Khalti/Fonepay test merchants) | Payment lifecycle tests (directive §15) |
| B6 | A database backup before any migration | Everything that changes the schema |

## What Phase 1 has not covered yet

Per-button browser verification (1,277 buttons), the 15 end-to-end journeys (§18), cross-module content isolation (§4; partly done in PR #4 for courses), responsive testing at the six widths (§13), Lighthouse/Core Web Vitals (§16), search (§17), and the Antigravity `support/*` branches (to fold in their findings without duplicating work). These are the next steps.

## Proposed order

1. **Now:** deploy PR #8 (after your approval).
2. **Phase 3 quick fixes** (one reviewable PR): broken links, the 11 dead buttons (wire them or remove them with an honest state), fabricated numbers replaced with real counts or removed, `ai-coach` replaced with a real summary or a truthful empty state, secure activation-code generation.
3. **Navigation:** link the orphaned student features, fold the analytics sidebar into the shared admin layout, decide the two overviews.
4. **Journeys:** Playwright tests for sign-in, enrolment, lesson, exam, admin publish and isolation, run against previews; findings feed the functionality matrix.
5. Database, payments, responsive and performance passes once B2 and B5 are available.
