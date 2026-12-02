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
