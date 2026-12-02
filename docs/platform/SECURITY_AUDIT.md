# Security audit

2 December 2026 · production code `a15e0f9` (live on samyakcee.com) · method: static inventory of all 173 API routes (`scripts/audit/inventory.mjs`), then each flagged route read by hand. Nothing was called on the live site: checking would have read real student data, and the code is unambiguous.

Severity: **Critical** = anyone on the internet can change money, rewards or other people's data; **High** = data exposure or paid-content bypass; **Medium** = integrity or abuse risk; **Review** = needs information I don't have.

## Findings

| # | Severity | Finding | Evidence | Status |
|---|---|---|---|---|
| S1 | **Critical** | `/api/arena/admin` had **no authentication**. GET lists reward transactions and user profiles; POST approves payouts (updates `user_reward_wallet`), records championship payouts (NPR amount, eSewa id) and sets anti-cheat status. Runs with the service-role key. | `src/app/api/arena/admin/route.ts` (no guard before any query) | **Fixed** in PR #8 (`fix/arena-api-auth`): `verifyServerPermission('admin:access')`. Awaiting your approval to deploy |
| S2 | **Critical** | Ten `/api/arena/*` routes trusted a `userId` from the request with the service-role key: **daily-missions** (POST adds `total_points`), **profile** (POST edits any profile), **privacy**, **friends** (act on another user's friendships), **subject-ratings** and **recent-opponents** (POST change ratings), **notifications**, **rivals**, **weakness-hunter**, **presence**. | e.g. `daily-missions/route.ts`: `const { userId, missionId, action } = body` → `update({ total_points … }).eq('id', userId)` | **Fixed** in PR #8: session required; another user's id → 403. Every caller already sends its own id |
| S3 | High | `/api/arena/monitoring` exposed presence, matchmaking queue and rooms to anyone. | `monitoring/route.ts` | **Fixed** in PR #8 (admin permission) |
| S4 | High (review) | `/api/bunny/videos` lists the **whole lecture library with playable embed URLs** to anyone, no sign-in, no entitlement check. Paid lectures are only safe if Bunny token authentication is switched on for the libraries (not visible from code; the URLs are not signed). | `bunny/videos/route.ts` builds `iframe.mediadelivery.net/embed/{library}/{guid}` | **Needs you**: confirm Bunny "Token authentication" for libraries 379737 and 367785. If off, the route must check the course entitlement and sign URLs |
| S5 | Medium | **Activation codes** (which unlock paid access) are generated with `Math.random()`, which is not cryptographically secure; codes can be predictable. | `src/lib/billing/bulkActivationCodesEngine.ts:62`, `src/app/admin/activation-codes/components/AdminActivationCodesClient.tsx:39` | Open: switch to `crypto.getRandomValues` / `randomBytes` |
| S6 | Medium | Players set their own **rating changes**: `recent-opponents` and `subject-ratings` POST accept `ratingDelta` from the browser. After PR #8 only for their own account, but they can still inflate it. | `subject-ratings/route.ts`: `const { userId, subject, ratingDelta } = body` | Open: ratings must be computed on the server from recorded matches |
| S7 | Medium | `arena/questions` sends **`correct_answer`** to the browser during a battle, so players can read answers before answering. | `arena/questions/route.ts:63` `select('id, question_text, options, correct_answer, …')` | Open: send answers only after the answer is recorded (the server already grades in `arena/answer`) |
| S8 | Review | Admin sidebar on the analytics page signs out with a button that does nothing (see `BUTTON_FUNCTIONALITY_MATRIX.md`) — not a hole, but staff can't end a session from there. | `AdminAnalyticsClient.tsx:424` | Open |

## Checked and fine

- **All other admin routes** (`/api/admin/*`) use `verifyServerPermission` with a permission code (users, roles, settings, audit, impersonation, orders, enrollments …).
- **Payment verification** (`/api/payments/verify`) re-verifies with eSewa/Khalti on the server using the stored amount before completing an order; the **Fonepay notification** verifies its signature; the **SMS hook** verifies a Standard Webhooks signature.
- **Mock-test questions** (`/api/exams/questions`) are public but the answer key is redacted server-side.
- The remaining service-role routes without a session are public by design: event tracking, lead capture, pre-booking QR, rank predictor, email unsubscribe (signed token).
- Browser sessions are cookie-based (`@supabase/ssr`), so server routes can rely on `getSessionUser` (cookie or bearer).
- `/api/ai/generate-image` does **not** call a paid AI service (it returns Wikimedia diagrams by keyword), so there's no cost exposure; the images need attribution (see `PLATFORM_AUDIT.md`).

## Not yet covered (next passes)

Row-level security policies on the live database (needs read access to the live schema), Supabase storage bucket policies, rate limits on sign-in/OTP endpoints under load, dependency vulnerabilities (`npm audit`), and the Antigravity security branches (`support/security-regression`, `support/security-and-qa`) — to be reviewed against these findings so work isn't duplicated.
