# CEE Visual: operations runbook (blueprint FND-024)

## Where production stands (30 Nov 2026)

| What | State |
|---|---|
| Code | Live on samyakcee.com: merge `a15e0f9` (PR #6), deployment `dpl_HXjBFwFx4rb8FEuT3Juhzj33Fqpj` |
| Database migration | **Not applied.** Every CEE visual API answers 404; the CMS says the tables aren't there yet |
| Feature flag `cee_visual_enabled` | Off (its table doesn't exist, which reads as off) |
| Previous build, for rollback | `dpl_C4dMcPdZYSizaoaUqwtGfNh1GCZi` (`a16e0bd`) |

## Switching on, in order (each step needs the owner's approval)

1. **Staging**: snapshot production's schema, validate the migration on it, walk the whole workflow there (`scripts/cee/staging/README.md`).
2. **D7**: the malware scanner is chosen and wired in. Without it nothing uploaded is ever promoted.
3. **Migration on production** (`supabase/proposed/20261124_cee_visual_foundation.sql`), one transaction. Check afterwards: query 1 below shows the flag row with `false`.
4. **Content**: syllabus verified, lessons through all six reviews, published. The flag is still off, so students see nothing.
5. **Flag on** for the pilot: `UPDATE cee_settings SET value = 'true' WHERE key = 'cee_visual_enabled';`. The app caches it for at most 30 seconds.

## Watching it

**Daily while the pilot runs**, and after every change:

- **Vercel runtime errors** for the project, routes `/api/v1/cee`, `/cee/visual` and `/admin/cee-visual`. Every unexpected error is logged as `[cee-visual] <route> <requestId> unexpected error: …`, and the same `requestId` is in the response the user got, so a screenshot from a user leads straight to the log line.
- **`scripts/cee/ops/health.sql`** (read-only, eleven checks), against the production database:

| # | Shows | Act when |
|---|---|---|
| 1 | Flag value | It isn't what you expect |
| 2 | Player starts by mode (3D, diagram, fallback) | 3D starts fall while fallbacks rise |
| 3 | Fallbacks by reason, as a share of starts | `LOAD_FAILED` or `CONTEXT_LOST` above about 5 % of starts: check the model's size and the devices involved |
| 4 | Player errors by code and visual version | Any code repeating for one version: that file is the suspect |
| 5 | Upload jobs failed or dead; versions stuck over an hour | Any row |
| 6 | Validated versions by scan status | `INFECTED` above zero: see "An infected file" below |
| 7 | Live lessons with an unservable visual | **Any row. This should be impossible** (the database refuses it); treat it as an incident |
| 8 | Opened and completed per live lesson | A lesson opened often but rarely completed: ask the subject expert to look |
| 9 | Questions most often answered wrong | Over 70 % wrong on 5+ answers: ask the question reviewer to check the key and wording |
| 10 | Open reviews by gate, oldest first | Anything older than a week |
| 11 | Practice tasks most often missed, with the most common wrong click | Over 60 % wrong on 5+ tries: the prompt may be unclear or the part hard to reach; ask the subject expert |

The blueprint also asks for API p95 latency, player startup time and worker queue depth. Vercel's observability shows
p95 latency per route. Startup time needs a timing field on `PLAYER_READY`, which the player doesn't send yet. There is
no worker queue: uploads are processed in the request, within a 60-second limit.

## When something goes wrong

Pick the smallest step that stops the harm.

| Situation | Do this | Undo |
|---|---|---|
| A published lesson is wrong (content) | A publisher or academic director opens the lesson in the CMS → **Live lesson → Take offline**, with a reason (audited). Students stop seeing it at once and keep their progress. Fix it as a new revision through review | Publish the corrected revision |
| Students hit errors in the visual lessons | Flag off (step 5's statement with `'false'`): every CEE visual route answers 404 within 30 seconds; nothing else on the site changes | Flag on |
| The new code breaks something outside CEE | Vercel → Deployments → `dpl_C4dMcPdZYSizaoaUqwtGfNh1GCZi` → **Promote to Production** (instant; no rebuild) | Promote `dpl_HXjBFwFx4rb8FEuT3Juhzj33Fqpj` again |
| The migration itself must go | Only before anything is published: `supabase/proposed/20261124_cee_visual_foundation_ROLLBACK.sql`. It refuses once lessons have been published, by design, and removes the storage buckets only if they're empty. After publication: flag off instead | Apply the migration again |
| An infected file | The pipeline already refuses it: `INFECTED` is final, and the database never lets it be promoted. Note who uploaded it (`cee_audit_logs`), remove the uploader's role if it wasn't an accident | — |
| A leaked share link to a preview | Vercel → the deployment → Deployment Protection → revoke the share link | — |

After any incident: what happened, the `requestId`s, what was done, and what will stop it happening again, written up
the same day.

## Rehearsed so far

| Step | Where | Result |
|---|---|---|
| Migration apply → tests → rollback → re-apply | CI on every push (scratch and schema-only databases) | Passes |
| Rollback refuses after publication | CI | Passes |
| Code live without the migration | Production, 30 Nov | All CEE routes 404, other pages identical to the previous build, no runtime errors |
| Promote the previous deployment | Not rehearsed on production (it would interrupt live users for nothing). Vercel's promote is instant and keeps the previous build's environment | — |
| Health queries | Local database with test data | All ten run; results checked |
