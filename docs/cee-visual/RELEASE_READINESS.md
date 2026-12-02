# CEE Visual Intelligence: release-readiness report

30 November 2026 · PR #6 (`feat/cee-visual-foundation` → `recovery/production-nov12`) at `3239045`

## Update, 2 Dec: the Human Heart pilot, scenes 1–9, as a full lesson preview

You said the 1 Dec preview fell short of the blueprint, and chose all four areas, with Claude drafting the teaching
text for expert review. Now on previews (production unchanged, 404):

- **Lesson page** (`/cee/visual/preview/heart`): the real student lesson component with the draft lesson, run by an
  in-page backend that uses the server's own completion rules; nothing is saved.
- **The nine blueprint scenes**: outside and great vessels; four-chamber cross-section; valves with flow direction;
  deoxygenated path; oxygenated path; cardiac cycle; find the part; questions; review.
- **Player**: cut-through (solid cut faces), see-through layers, isolate a part, labels pinned to the model,
  blood-flow particles along routes computed from the anatomy, a five-phase cardiac cycle (valves open and close,
  chambers contract; play, pause, speed, step), studio lighting and tissue-like materials.
- **Questions tied to scenes**: nine questions; a wrong answer offers "Review this scene", which jumps the model to it.
- **Draft content**: `content/cee-visual-pilot/heart/draft/`, every item marked draft, with references and review notes.
- **Bug fixed** (in the merged player too): clicks were caught by hidden layers, so a student who switched the heart
  wall off and clicked a chamber was marked wrong. Confirmed by removing the fix and watching the test fail.
- Checked: 792 unit tests; 21/21 browser checks on the lesson page and 21/21 on the lab; 0 axe violations in 5 states
  (including phone width and reduced motion).
- Still needed for students: expert review of the draft, rights sign-off, D7 scanner, migration and flag approvals;
  question-to-scene links are not yet stored in the database (the preview holds them in the draft).

## Update, 1 Dec: a real heart model in the preview lab

- The player lab (previews only; production answers 404) now shows a **real 3D human heart** instead of test shapes:
  BodyParts3D 4.0, the release `HEART_PILOT_PLAN.md` recommends, under CC BY 4.0 with the licensor's exact
  attribution and a list of changes. 62 named parts, 7 layers, 50 selectable parts, a 5-step tour, a 2D front view
  for devices without 3D, and five "find the part" practice tasks. It passes the same checks as an upload.
- **No teaching text was written.** Part names are the dataset's own; every part and practice answer says its
  explanation still needs an author and expert review. The source project's own descriptions were not used.
- The files live in `content/cee-visual-pilot/heart/` (not `public/`) until a rights reviewer signs off the
  checklist in its `ATTRIBUTION.md`. It is not in the asset library and not in any lesson.
- Objective 9 moves from "plan ready" to "candidate model in preview, awaiting rights and expert review".

## Update, 30 Nov evening

- **Decision 3 is done.** You approved deploying PR #6. It was merged (`a15e0f9`) and is live on samyakcee.com
  (`dpl_HXjBFwFx4rb8FEuT3Juhzj33Fqpj`). Before merging, five unreviewed images (including a share image reading
  "Samyak Tutor") and the parallel build's unused site-wide permissions were kept out, so the live site looks and
  behaves as before. Checked after the switch: identical pages, CEE routes 404, no runtime errors.
- The migration is still not applied and the flag is off: decisions 1, 2, 4 and 5 stand.
- Follow-up work is in PR #7 (not deployed): accessibility QA with 0 violations on 16 screen states, taking a single
  lesson offline, a fix for lost unsaved edits in the lesson editor, and the operations runbook.

## Verdict

**Not ready to release to students. Ready for your review, and for a staging rehearsal as soon as
staging access exists.**

The software is built and tested end to end. It can't go live yet for three reasons outside the code:
there is no reviewed content, no malware scanner (decision D7), and no staging run.

Nothing has been merged, migrated, switched on or published. Production is still `a16e0bd` and has
not been touched.

## Decisions only you can make

| # | Decision | Why it matters | What is ready | Recommendation |
|---|---|---|---|---|
| 1 | **Staging access**: finish the Supabase connector sign-in, or create a separate staging project | Unblocks milestones 2–5 on real infrastructure: schema snapshot, migration dry run, rollback rehearsal, staging walkthrough | One snapshot command and one validation command (`scripts/cee/staging/README.md`), both exercised in CI | Do this first |
| 2 | **D7: malware scanner** | Without it no uploaded visual is ever promoted, so no lesson that uses one can be published | The scanner slot (`scanner.ts`), the pipeline around it, and Antigravity's Cloud Run ClamAV specification as input | Choose before any real asset is uploaded |
| 3 | **Merge PR #6**: done 30 Nov, live as `a15e0f9` | Puts the code in production. Measured: without the migration, every CEE visual route answers 404 and chapter pages show nothing new | CI green on the CEE checks; 41/41 integration and 102/102 SQL on GitHub | After the staging run |
| 4 | **Apply the migration to production** | Creates the `cee_*` tables, functions and private buckets | Additive, one transaction, with a rollback script that refuses once lessons are published | After staging validation; not before |
| 5 | **Turn on `cee_visual_enabled`** | Shows the feature to enrolled students | Flag is read from the database; off when the table is missing | Only once reviewed lessons are published |
| 6 | **Scope of the independent track (Antigravity)** | Commit `06efd4e` on `support/security-and-qa` adds a second CMS, a second admin API with a site-wide role check, and eight unreviewed lessons marked PUBLISHED and shown to students without the flag | Findings in `INDEPENDENT_REVIEW_FINDINGS.md` | Confirm the track is audit, tests and docs only. Don't merge or deploy that branch |
| 7 | **Real 404 status codes** (FIX-002) | Server-side "not found" pages return 200 with `noindex` because of the root loading screen | Measured; the proposed fix doesn't change the status | Your call: it means moving the loading screen into route groups, which touches every page |
| 8 | **CI Quality Gate** | Fails intermittently on a multiplayer latency test (e.g. 148 ms against 120), on the production branch too; it also runs Node 20 while production runs Node 24 | Diagnosis in `FOUNDATION_BASELINE.md` | Loosen or quarantine the latency test, and move that workflow to Node 24 |

People needed: two academic directors (one enters the MEC syllabus, the other verifies it), a subject
expert for the Human Heart pilot and the SA-node question, and a rights reviewer for the anatomy assets.

## The fourteen objectives

| # | Objective | Status | Evidence | Blocked on |
|---|---|---|---|---|
| 1 | Baseline and acceptance criteria | Done | `FOUNDATION_BASELINE.md` | — |
| 2 | Isolated, schema-only staging database | Built, tested on a production-shaped copy | Snapshot round trip and staging runner in CI | Staging access (decision 1) |
| 3 | Were superseded migrations installed? | Answered as far as possible without access | `…000001` cannot apply to this schema, so at most `…000000` is present; detection and removal scripts tested in CI | Staging access, to read production's schema |
| 4 | Validate the migration on staging | Runner built and tested on a schema-only copy | CI: apply, tests, rollback, re-apply | Staging access |
| 5 | Database integration and end-to-end tests | Done locally and in CI | 41/41 integration and 102/102 SQL on GitHub; browser walkthroughs below | A staging walkthrough |
| 6 | MEC syllabus ingestion and verification | Workflow built | CSV import with dry run, document fingerprint, two-director verification, frozen once verified (`SYLLABUS_WORKFLOW.md`) | The official MEC document and two directors |
| 7 | Secure visual upload pipeline | Done | Signed single-use uploads, private quarantine, server checks, three-gate review, promotion only after a clean scan | — |
| 8 | Malware scanning | Slot ready | Every upload stays "not scanned" and unpublishable until a scanner is set | D7 (decision 2) |
| 9 | Human Heart pilot, licensed assets | Candidate model in the preview lab (1 Dec); no teaching content made | `HEART_PILOT_PLAN.md`; BodyParts3D 4.0 heart (CC BY 4.0) built by `scripts/cee/pilot/build_heart_glb.py`, checked by `pilotHeart.test.ts` and 19 browser checks | A rights reviewer, then a subject expert and authors |
| 10 | SA-node inconsistency | Review packet ready | `SA_NODE_REVIEW_PACKET.md`: both draft statements, six sources, a decision record | A qualified reviewer |
| 11 | Hotspots, layers, tours, objectives, assessments | Done (30 Nov) | Objectives on the syllabus, in lessons, linked to questions, shown to students; parts, layers and tour editor with live preview | — |
| 12 | Writer → reviewer → publisher → student | Done locally, development and production builds | See below | A staging run |
| 13 | Independently verified Antigravity fixes | Done | FIX-001, PATCH-001, PATCH-002 and the security test suite integrated; FIX-002 not (doesn't work); `06efd4e` rejected | — |
| 14 | This report | Done | — | — |

## Evidence

| What | Where | Result |
|---|---|---|
| SQL assertions: schema, roles, separation of duties, state rules, frozen syllabus, asset rules, grants | GitHub Actions, Postgres 16 | 102/102 |
| Integration through real PostgREST: student API, CMS, assets, objectives | GitHub Actions, Node 24 | 13 + 10 + 11 + 7 = 41/41 |
| Unit tests (validators, grading, completion, import, pipeline, player naming, security suite) | Local | 167 passed |
| Whole workflow: objective written → lesson → six reviews → separate publisher → enrolled student completes it and meets the objective | Chrome, **production build** | 8/8; answers absent from the page |
| Same, three clean repeats | Chrome, development build | 8/8 each |
| Visuals: upload, checks, description, parts/layers/tour editor, send for review | Chrome, development build | 19/19 |
| Student 3D player: loads, guided tour, wrong then right answers, completion confirmed by the server | Chrome, development build | Pass |
| Merge without the migration | Local, all `cee_*` tables removed | Student and admin APIs answer 404; chapter pages unchanged; lesson page shows "not found" |

Limit: the local production build upgrades requests to HTTPS, and the local storage stand-in serves
HTTP, so uploads and 3D downloads were exercised on the development build. On Vercel, storage is on
the Supabase HTTPS origin, which the security policy allows. A staging run closes this.

## Release gates

| Gate | Status |
|---|---|
| Critical end-to-end tests pass on staging | **Not met**: no staging yet |
| No open critical or high security issues | Met for PR #6 as far as known: every finding below is fixed. The independent audit continues |
| Verified syllabus and academically reviewed content | **Not met** |
| Every published 3D lesson has a 2D fallback | Met: enforced by the database |
| Course and role isolation | Met locally and in CI |
| Migration dry run on staging | **Not met** |
| Rollback rehearsal | Rehearsed on scratch and schema-only databases; **not on staging** |
| Malware scanning | **Not met**: D7 |
| Reference-device benchmarks, mobile bridge | **Not met**: needs the mobile app code |

## Problems found and fixed in this phase

1. A verified syllabus could still be edited. Now frozen in the database.
2. Three database functions were callable by signed-out and signed-in users through Supabase's default privileges. They failed one layer down, so this wasn't exploitable; access is now closed at the functions.
3. Teachers with CEE roles couldn't reach the CMS. Fixed in the middleware; data access is still decided per request.
4. The SQL test harness didn't count a NULL result as a failure. It does now.
5. Three screens confirmed an action before reloading. They reload first now.
6. **3D parts with spaces or dots in their names** (as real anatomy models have) would pass checks and review, then silently fail for students: no highlight, no label, no hide. The player now looks parts up by the names in the file.
7. **On development builds, the lesson page carried answer keys** in React's debugging data. Production builds strip that data, and it was re-measured absent there. The page no longer fetches answers at all.
8. **CI showed success while every integration test failed**: Node 20 can't run the Supabase client, and a pipe hid the failure. CI now runs Node 24, as production does, and fails on test failures. Earlier reports said these suites passed on GitHub. They passed locally, not on GitHub, until `3239045`.
9. **Unsaved lesson text could be lost**: every action in the lesson editor reloads the lesson, and the editor replaced its draft on each reload. Fixed in PR #7, with a regression test that fails on the old editor.

## Recommended order from here

1. You: staging access (decision 1), then the snapshot and migration validation on staging, then a staging walkthrough.
2. You: decide D7. Then the scanner is wired in and tested on staging.
3. Academic staff: enter and verify the MEC syllabus; you choose the heart model; the rights reviewer approves its licence; a subject expert settles the SA node.
4. Writers build the Heart pilot through the CMS, and it goes through the six reviews.
5. You approve the merge and the production migration, in that order, with the flag still off.
6. Pilot with a small group, then decide on the flag.

Rollback at any step before lessons are published: run the rollback script. It removes everything the
migration added; the two storage buckets go only if they are empty. After publication it refuses, by
design; switch the flag off instead.
