# Security audit

2 December 2026 · production code `a15e0f9` (live on samyakcee.com) · method: static inventory of all 173 API routes (`scripts/audit/inventory.mjs`), then each flagged route read by hand. Nothing was called on the live site: checking would have read real student data, and the code is unambiguous.

Severity: **Critical** = anyone on the internet can change money, rewards or other people's data; **High** = data exposure or paid-content bypass; **Medium** = integrity or abuse risk; **Review** = needs information I don't have.

## Findings

| # | Severity | Finding | Evidence | Status |
|---|---|---|---|---|
| S1 | **Critical** | `/api/arena/admin` had **no authentication**. GET lists reward transactions and user profiles; POST approves payouts (updates `user_reward_wallet`), records championship payouts (NPR amount, eSewa id) and sets anti-cheat status. Runs with the service-role key. | `src/app/api/arena/admin/route.ts` (no guard before any query) | **Fixed** in PR #8 (`fix/arena-api-auth`): `verifyServerPermission('admin:access')`. Awaiting your approval to deploy |
| S2 | **Critical** | Ten `/api/arena/*` routes trusted a `userId` from the request with the service-role key: **daily-missions** (POST adds `total_points`), **profile** (POST edits any profile), **privacy**, **friends** (act on another user's friendships), **subject-ratings** and **recent-opponents** (POST change ratings), **notifications**, **rivals**, **weakness-hunter**, **presence**. | e.g. `daily-missions/route.ts`: `const { userId, missionId, action } = body` → `update({ total_points … }).eq('id', userId)` | **Fixed** in PR #8: session required; another user's id → 403. Every caller already sends its own id |
| S3 | High | `/api/arena/monitoring` exposed presence, matchmaking queue and rooms to anyone. | `monitoring/route.ts` | **Fixed** in PR #8 (admin permission) |
| S4 | Medium (latent) | `/api/bunny/videos` lists the **whole lecture library with playable embed URLs** to anyone, no sign-in, no entitlement check. Paid lectures are only safe if Bunny token authentication is switched on for the libraries (not visible from code; the URLs are not signed). | `bunny/videos/route.ts` builds `iframe.mediadelivery.net/embed/{library}/{guid}` | **Update 2 Dec:** Vercel has no `BUNNY_*` variables at all, so in production this route can't reach Bunny and lists nothing today. It becomes a hole the moment the keys are added. Owner to check Bunny → Stream → each library → Security → Embed view token authentication. |
| S5 | Medium | **Activation codes** (which unlock paid access) are generated with `Math.random()` in the admin form, and the shared generator falls back to it. | `bulkActivationCodesEngine.ts:62`, `AdminActivationCodesClient.tsx:39` | **Fixed** in PR #11 (server generates with Web Crypto; no fallback) |
| S6 | Low | `recent-opponents` and `subject-ratings` POST accept a `ratingDelta` from the browser. Nothing in the web app calls these POSTs (battle ratings come from the server-graded `/api/arena/results/submit`); after PR #8 a user can only change their own subject rating. | `subject-ratings/route.ts` | Open, low priority: remove the client delta or compute it server-side if a client still uses it |
| S7 | — | ~~`arena/questions` sends `correct_answer` to the browser.~~ **Correction:** the route selects it but strips it before responding (lines 75–88) unless a valid internal key is sent. The static pass flagged the `select`; reading the whole route shows it's handled. | `arena/questions/route.ts` | Not an issue |
| S9 | **High** | **Outdated framework with published advisories.** `npm audit --omit=dev` (2 Dec): 21 advisories in production dependencies, 2 critical and 10 high. The main one is **Next.js 15.5.18**: remote code execution in the image optimizer (AVIF/SVG), SSRF in rewrites and Server Actions, Server Action denial of service, cache confusion. Hosting on Vercel (which serves images through its own optimizer) likely limits some of these, but not all. Also zod 4.4.3 (memory exhaustion), lodash, picomatch, nanoid (transitive). | `package.json`: `next` 15.5.18, `zod` 4.4.3 | **Fixed** in PR #10: next 15.5.29, zod 4.6.7; advisories 21 → 9 (0 critical, 1 high: postcss inside Next, build-time only, needs Next 16) |
| S10 | **High (latent)** | **Autonomous console publishes wrong content.** `/admin/autonomous` drives: question generation that inserts templated questions as published with a rotating answer key while the right answer is always option a (140 of 186 generated CEE questions have a wrong key) and fake past-year tags; reminders to every student with fixed text such as "Live Class in 30 Minutes!"; a worker that does both on a timer; and a "master sweep" that reports success regardless. Blocked today only because the routes check `user.role` (always `authenticated`). | `api/admin/ai-content-generator/bulk-mcqs`, `api/admin/reminders/dispatch-autonomous`, `api/admin/autonomous/daemon`, `lib/ai/autonomousQuestionBank.ts:600` | **Fixed** in PR #12: real permission checks, the three automations answer 423 (switched off), console says so |
| S11 | Medium | **Activation codes.** Bulk minting refused every admin (same `user.role` bug); the single-code form made `Math.random` codes in a format redemption rejects; failed saves were reported as success; redemption was not atomic (two people could redeem one code), used the code up even when the plan upgrade failed, and had no rate limit. | `api/admin/activation-codes/bulk`, `api/student/redeem-code`, `AdminActivationCodesClient.tsx:39` | **Fixed** in PR #11 (ship with #12) |
| S12 | **High** | **Daily Championship (NPR 1,000 prize) scored from browser numbers.** `POST /api/arena/championship` used `correctCount`/`incorrectCount` from the request whenever there was no `roomId`, an unknown room, or no graded result yet — and the battle page posted before the result was graded. Anyone signed in could post a perfect score 10 times a day. | `api/arena/championship/route.ts:220-262`, `BattleArenaPageClient.tsx:733` | **Fixed** in PR #15 (graded result only; page syncs after grading). Still open: the legacy `submit_battle_result` RPC fallback sends browser-computed scores; needs the database to check whether the RPC re-grades |
| S13 | Medium (content) | **Simulated AI presented as real.** `/ai-studio` (in every student menu) answers every question with one template citing "verified textbook data … page 156 … 97.8% similarity" from sources never indexed (publisher textbooks, TU past papers, a named doctor's notes). `/api/arena/ai-coach` returns the same invented analysis for everyone. | `ai-studio/components/AiStudioClient.tsx:27-73, 178-215`, `api/arena/ai-coach/route.ts` | **Fixed** in PR #16 (redirect to the real AI Tutor; honest coach response) |
| S14 | Medium | **Payment staff could open every admin page.** Their allowed list included `/admin` as a prefix, which matches every admin URL, so the restriction never applied (Settings, Roles, Audit log …). APIs check permissions separately. | `src/middleware.ts:220` | **Fixed** in PR #18 (shared rules in `src/lib/admin/adminAccess.ts`) |
| S15 | Low | `/api/video/offline-download` signs download links with a hard-coded fallback secret when `BUNNY_TOKEN_KEY` is unset, which it is on Vercel. Anyone who reads the source could forge links if the CDN checked them with that key. | `api/video/offline-download/route.ts:129` | Open: refuse to sign without the key |
| S8 | Review | Admin sidebar on the analytics page signs out with a button that does nothing (see `BUTTON_FUNCTIONALITY_MATRIX.md`) — not a hole, but staff can't end a session from there. | `AdminAnalyticsClient.tsx:424` | Open |

## Checked and fine

- **All other admin routes** (`/api/admin/*`) use `verifyServerPermission` with a permission code (users, roles, settings, audit, impersonation, orders, enrollments …).
- **Payment verification** (`/api/payments/verify`) re-verifies with eSewa/Khalti on the server using the stored amount before completing an order; the **Fonepay notification** verifies its signature; the **SMS hook** verifies a Standard Webhooks signature.
- **Mock-test questions** (`/api/exams/questions`) are public but the answer key is redacted server-side.
- The remaining service-role routes without a session are public by design: event tracking, lead capture, pre-booking QR, rank predictor, email unsubscribe (signed token).
- Browser sessions are cookie-based (`@supabase/ssr`), so server routes can rely on `getSessionUser` (cookie or bearer).
- `/api/ai/generate-image` does **not** call a paid AI service (it returns Wikimedia diagrams by keyword), so there's no cost exposure; the images need attribution (see `PLATFORM_AUDIT.md`).

## Parallel track (Antigravity) findings reviewed

`support/security-and-qa` (`docs/support/VULNERABILITY_REGISTER.md`, 29 Nov) lists five items. Checked against production `a15e0f9`:

| Their ID | Finding | In production today |
|---|---|---|
| VULN-001 | Middleware skips `/api/*`, so each route must guard itself | True by design; this audit's route-by-route review (above) is the follow-up, and found S1–S3 |
| VULN-002 | SEE progress trusted a client `isCompleted` | **Already fixed** in production (`api/see/progress/route.ts:30–33` ignores it) |
| VULN-003 | Role audit read `user_metadata` before `app_metadata` | **Already fixed** (`api/admin/roles/route.ts:130–132`) |
| VULN-004 | No rate limit on `/api/cee/curriculum` | Not applicable: that route doesn't exist in production |
| VULN-005 | Stale `.next` chunks in development | Not a production issue |

Their register did not cover the arena routes (S1–S3). Not adopted from that branch: commit `06efd4e` adds a second CEE visual implementation (`src/lib/cee/visual/canonicalLessons.ts`, `/learn/visual`, eight written lessons) on an older base (`ba03495`). It duplicates the PR #6 foundation and its lesson content hasn't been reviewed, so it stays out under the governing rules. The notification work on `support/notification-dispatcher-fix` is a separate feature and will get its own review.

## Not yet covered (next passes)

Row-level security policies on the live database (needs read access to the live schema), Supabase storage bucket policies, rate limits on sign-in/OTP endpoints under load, and dependency vulnerabilities (`npm audit`).


**Update, 3 Dec 2026:** S15 is fixed and deployed (PR #26, `116685c`). `/api/video/offline-download` answers 503 `OFFLINE_DOWNLOAD_UNAVAILABLE` without `BUNNY_TOKEN_KEY`, before a device slot is used, and never signs with a value from the code.
