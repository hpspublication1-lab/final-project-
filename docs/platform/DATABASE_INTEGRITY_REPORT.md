# Database integrity report

2 December 2026 · Phase 1 · **from the repository only**: there is no read access to the live database from here (blocker B2), so nothing below is checked against production data.

## Sources of schema

| Source | Contents | Applied to production? |
|---|---|---|
| `supabase/migrations/` (48 files) | The tracked migrations | Presumably, through 12 Nov 2026 (`20261112000000_reconcile_live_schema.sql` reconciles with the live schema) |
| 11 SQL files at the repository root | `PRODUCTION-MIGRATION-MASTER.sql`, `PRODUCTION-MIGRATION-ROLLBACK.sql`, `MIGRATE-PHASE-1-FOUNDATION.sql`, `FIX-AUTH-RLS.sql`, `FIX-BATCHES.sql`, `FIX-BATTLE-MULTIPLAYER.sql`, `FIX-CEE-SEE-PROGRAMS.sql`, `FIX-FLASHCARDS-DOUBTS.sql`, `FIX-PAYMENTS.sql`, `FIX-PREBOOK.sql`, `FIX-PROGRESS-TABLES.sql` | **Unknown.** Hand-run scripts outside the migration history: the main source of drift |
| `supabase/proposed/` | The CEE visual migration and the course-isolation clean-up | **No** (awaiting approval) |
| `supabase/superseded/` | Earlier CEE drafts | No; kept for reference |

## Tables used in code but not created by any tracked migration

| Table / function | Used by | Found in | Risk if missing |
|---|---|---|---|
| `announcements` | `/api/admin/announcements` | **nowhere in the repo** | Admin announcements fail |
| `courses` | `/api/admin/courses` | **nowhere** | Admin course management fails |
| `study_plans` | `/api/profile/complete`, study plan | **nowhere** | Onboarding/study plan save fails |
| `feedback` | practice page | **nowhere** | Question feedback lost |
| `subscriptions` | `lib/services/enrollmentService.ts` | test stub only | Enrollment logic that reads it fails |
| `ai_usage_daily` | AI tutor | root scripts only | AI usage limits not enforced |
| `daily_championships`, `championship_entries`, `championship_matches`, `championship_payouts`, `record_championship_match()` | arena championship, arena admin | root scripts only | Daily championship and payouts fail |
| `cee_*` (20 tables, 7 functions) | CEE visual lessons | `supabase/proposed/` | Expected: CEE routes answer 404 until the migration is applied |

These may well exist on production (created by hand or by the root scripts); only a schema read can say. If they exist, they should be captured in a tracked migration so a fresh environment matches production.

## What's needed

1. **B2:** read-only schema access (Supabase connector or `pg_dump --schema-only`), to list real tables, columns, foreign keys, indexes and RLS policies.
2. Then: a single tracked "baseline" migration describing what production actually has (no changes to data), and retire the root scripts into `supabase/superseded/` with a note on whether each ran.
3. Integrity checks once access exists: orphaned rows, duplicate users/profiles, enrollments without courses, payments without orders, missing indexes on foreign keys.

No migration is proposed in this phase, and none will be applied without a backup and your approval.
