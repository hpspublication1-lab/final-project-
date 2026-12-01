# Foundation Baseline (25 Nov 2026)

The record of where the CEE Visual Intelligence Foundation stands. It is measured against `Samyak_Guru_CEE_Blueprint/14_ACCEPTANCE_CRITERIA_AND_STATUS.md` and the release gates in file 10.

**Authoritative implementation:** PR #6, branch `feat/cee-visual-foundation`, baseline commit `1a01ca7` (24 Nov). It includes the Phase 0 documents from PR #5.

**Live state:**
- Production is still `a16e0bd` (deployment `dpl_C4dMcPdZYSizaoaUqwtGfNh1GCZi`).
- Nothing from PR #6 is merged or deployed to production.
- No migration has been applied to any Supabase project.
- The feature flag does not exist yet on any real database.

**Preview:** `dpl_BChpq6v4Kwsp25oyXzEyPGpLXHr8`, a preview build of `1a01ca7`. It runs against the production database, where the `cee_*` tables don't exist, so every new route correctly answers 404.

## How evidence is graded

| Grade | Meaning |
|---|---|
| **VERIFIED (local)** | Code exists and passed automated tests against real Postgres 16, a real PostgREST 12 and real Chrome in the development workspace. Not yet run on staging. |
| **PARTIAL** | Some of the criterion is built and tested; the rest is named. |
| **NOT STARTED** | No code yet. |
| **BLOCKED** | Can't progress without the named owner input. |

The handoff's rule applies: nothing counts as complete on the strength of mockups, screenshots or documents alone. Every VERIFIED line names the test that proves it.

## Test evidence at the baseline

| Suite | Runs against | Result |
|---|---|---|
| `supabase/proposed/tests/cee_visual_foundation_test.sql` | Fresh Postgres 16 with Supabase's default privileges | **102/102** (61 at the baseline; 25 added in M6, 16 in M7) |
| Rollback, with a publication present | Postgres 16 | Refuses (as designed) |
| Rollback, clean | Postgres 16 | Leaves 0 tables and 0 functions; re-apply OK |
| Chosen schema over the superseded tables | Postgres 16 | Stops at the first clash; creates nothing |
| Unit tests: `schemas`, `authz`, `grading-completion`, `player-bridge-http`, `eventQueue`, `validators` (attack files generated per case), `syllabusImport` | Node | 773 for the whole site, all passing (16 for the syllabus importer, 11 for the asset pipeline, 17 adopted from the independent security suite, 3 for PATCH-001, 12 for FIX-001) |
| `api.integration.test.ts` (student API) | PostgREST 12 → Postgres 16 | **12/12** |
| `admin.integration.test.ts` (editorial flow, syllabus import and verification) | PostgREST 12 → Postgres 16 | **10/10** |
| Player scenarios: 3D, fallback, context loss ×2, no WebGL, keyboard, reduced motion, mobile | Chrome (SwiftShader) | All behaved as designed |
| Student lesson page: access gating, progress, quiz, reload persistence | Chrome, dev and production builds | Pass |
| Full flow: editor → 3 reviewers → publisher → student | Chrome, dev and production builds | Pass |
| Answer keys absent from the student page HTML | Production build | Absent (dev mode serialises them; production doesn't) |
| Security policy: `blob:` textures blocked before, allowed after | Chrome, production build | Confirmed |
| `scripts/cee/staging/tests/snapshot_roundtrip.sh`: schema-only snapshot → empty DB → snapshot again | Postgres 16 with Supabase's default privileges | **Identical** (24 tables, 16 triggers, `public` and `storage.objects` policies); planted rows absent; 86/86 on the copy |
| `check_superseded.sql` on clean / chosen / superseded / history-only / first-file-only databases | Postgres 16 | Correct verdict in all five |
| `remove_superseded.sql`: seed rows only / chosen schema present / one non-seed row | Postgres 16 | Removes / refuses / refuses |
| `validate_migration.sh`: no confirmation / production URL / user rows / schema-only copy / second run | Postgres 16 | Refuses / refuses / refuses / **PASS all 4 steps** / stops (already installed) |
| `.github/workflows/cee-visual-db.yml` | GitHub Actions: Postgres 16 service, PostgREST 12.0.2, **Node 24** (as production) | **Passes on `3239045` (30 Nov): SQL 102/102, rollback and its guard, superseded detection and removal, snapshot round trip, staging runner, and integration 13 + 10 + 11 + 7 = 41/41.** **Correction:** before `3239045` the integration suites **never passed on GitHub**, although the job showed success, and earlier versions of this document said they passed. Every integration test failed there (see defect 8); the SQL, rollback, snapshot and staging checks did pass, because those steps check their own output. Locally (Node 22) the integration suites passed throughout |
| Existing "CI Quality Gate" (`typecheck-and-test`) | GitHub Actions | **Fails, and already failed on the production branch head `ba03495`**: `services/multiplayer/tests/loadTestingSimulation.test.ts` asserts wall-clock p95 latency (e.g. 145 ms against a limit of 120). Unrelated to this work; left unchanged for the owner to decide |
| Syllabus screen in Chrome: bad CSV, preview, import, record document, wrong document, verify, frozen view, CSV download, 390 px, teacher access | Chrome, dev build | **14/14**, no page errors |
| Full walkthrough again on 25 Nov, every staff member signed in as a **teacher** (as real academic staff are): editor → expert, director, reviewer (six gates) → publisher → enrolled student sees the lesson and its quiz | Chrome, dev build | Pass, no page errors. An unenrolled student sees only the title and an enrol prompt |

## Foundation acceptance criteria

Format: `Requirement | status | code path | commit/PR | tests executed | result | reviewer | date | remaining risk`.

| # | Requirement | Status | Code path | Commit/PR | Tests executed | Result | Reviewer | Date | Remaining risk |
|---|---|---|---|---|---|---|---|---|---|
| F1 | Repository and data model audited; reuse plan approved | VERIFIED | `docs/cee-visual/*` | PR #5 (in #6) | Reference check (50 refs, 35 cited lines); Mermaid parse 16/16 | Pass | Owner approved D1–D6 (23 Nov) and the base build (24 Nov) | 24 Nov | D7 open |
| F2 | Syllabus version, program scope and curriculum mappings validated | PARTIAL | `cee_syllabus_versions`, `cee_curriculum_nodes`, `cee_check_node`, `cee_check_mapping`; admin syllabus screen | `1f5a961` | SQL (shape, scope, cycle, depth, cross-program); admin test (syllabus verify, separation of duties) | Pass | — | 25 Nov | Import and verification workflow built and tested (M6, `docs/cee-visual/SYLLABUS_WORKFLOW.md`). **No official MEC syllabus entered or verified yet**: needs the document from mec.gov.np and two academic directors |
| F3 | Additive migrations: dry-run and rollback documented | PARTIAL | `supabase/proposed/*`, `DATABASE_DESIGN.md` §6 | `1a01ca7` | Apply / rollback / re-apply on scratch Postgres | Pass | — | 24 Nov | **Not dry-run on a production-shaped schema yet** (needs staging, M2–M4) |
| F4 | Secure asset upload, quarantine, scanning and processing operational | PARTIAL | `validators/glb.ts`, `validators/svg.ts`, `validators/manifest.ts` | `b98f1a9` | 43 validator tests incl. 27 malicious SVGs and bad GLBs; Khronos validator | Pass | — | 24 Nov; 27 Nov | Upload pipeline and private buckets built and tested (M7, below). **Scanner not integrated: needs decision D7**; until then nothing is promoted |
| F5 | Versioned manifest validation; immutable published asset storage | PARTIAL | `schemas.ts`, `cee_guard_asset_version`, `cee_lock_on_review` | `b98f1a9` | Manifest schema and cross-check tests; SQL immutability checks | Pass | — | 24 Nov; 27 Nov | Content-addressed promotion built (M7); a database CHECK allows it only after a CLEAN scan |
| F6 | Universal player renders approved 3D and 2D, with accessible fallback | VERIFIED (local) | `src/components/visual-player/*` | `b75b0d1` | Chrome scenarios (see above) | Pass | — | 24 Nov | Only a geometric test model so far; no real anatomy model; no reference-device benchmark |
| F7 | Draft/review/approval/publish tested with scoped RBAC | VERIFIED (local) | `admin.server.ts`, `cee_submit_revision`, `cee_decide_review`, `cee_publish_revision` | `1f5a961` | `admin.integration` 10/10; SQL 86/86; Chrome full flow | Pass | — | 24 Nov; 27 Nov | Asset decisions added in M7 (three gates, shared queue) |
| F8 | No cross-program leakage in queries, search or CMS | VERIFIED (local) | `authz.ts`, `service.server.ts`, course isolation (PR #4, live) | `1f5a961`, `a16e0bd` | `authz` tests (IELTS/IOE/Physics denied); admin test (IELTS editor denied); course isolation verified live 23 Nov | Pass | — | 24 Nov | Search isn't part of the CEE visual API yet |
| F9 | Mobile bridge validated on reference devices, including resume and errors | PARTIAL | `bridge.ts` | `b98f1a9` | 4 protocol tests | Pass | — | 24 Nov | **BLOCKED: mobile app code (G1)**; no device harness |
| F10 | Server-validated, deduplicated progress events | VERIFIED (local) | `completion.ts`, `recordEvents`, `cee_player_events` PK | `b98f1a9` | `api.integration` (duplicates earn nothing, foreign events rejected, other students isolated) | Pass | — | 24 Nov | Section reads still come from the browser (documented limit) |
| F11 | Critical E2E, security and accessibility tests pass with recorded evidence | PARTIAL | `__tests__/*.integration.test.ts`; browser scripts kept outside the repo | `1f5a961`…`3239045` | Local; GitHub Actions (`cee-visual-db.yml`: SQL, rollback, snapshot, staging runner, four PostgREST integration suites; integration enforced on GitHub only from `3239045`) | Pass | — | 30 Nov | **No staging E2E** (M5). Browser checks run from scripts outside the repo's test runner |
| F12 | Staging rollout and rollback tested; academic pilot sign-off | BLOCKED | — | — | — | — | — | — | **Needs a staging project (M2), real content (M9) and academic reviewers** |

## Critical scenarios

| ID | Scenario | Status | Evidence |
|---|---|---|---|
| CEE-001 | Correct Biology mapping | VERIFIED (local) | SQL mapping checks; admin test maps a lesson to Human Heart |
| CEE-002 | Reject unapproved Physics→Biology mapping | VERIFIED (local) | SQL `CROSS_PROGRAM_MAPPING`; subject-scope checks in `authz.test.ts` |
| CEE-003 | Reject malicious upload | PARTIAL | Validators reject 27 malicious SVGs and bad GLBs; **no upload route yet** (M7) |
| CEE-004 | Student denied draft | VERIFIED (local) | Students only ever read active publications; drafts 404 (`api.integration`) |
| CEE-005 | Reviewer rejection blocks publishing | VERIFIED (local) | SQL "requesting changes sends the revision back"; the publish function refuses unapproved gates |
| CEE-006 | Edit creates a new draft | VERIFIED (local) | SQL immutability; admin test "revision 2 from the published one" |
| CEE-007 | WebGL fallback | VERIFIED (local) | Chrome: no-WebGL and double context-loss paths |
| CEE-008 | Valid progress | VERIFIED (local) | `api.integration` completes the lesson only when the server's rules are met |
| CEE-009 | Duplicate event earns no double credit | VERIFIED (local) | `api.integration` resends a batch: all duplicates, nothing accepted |
| CEE-010 | Immutable publication | VERIFIED (local) | SQL: published revision frozen; one active publication; supersede |
| CEE-011 | Truthful empty state | VERIFIED (local) | "No visual lessons have been published for this topic yet." (`api.integration`); course pages show nothing until published |
| CEE-012 | Rollback after a regression | PARTIAL | Schema rollback tested locally; previous production deployment kept as a rollback target; **no staging rehearsal** |

## Human Heart pilot acceptance (file 14)

| Step | Status | Blocker |
|---|---|---|
| Editor creates a verified CEE topic and draft | Built | Official syllabus not loaded (M6) |
| Uploads an approved heart model, captions and fallback | Pipeline built (M7) | A licensed model (M9); scanner (D7) |
| Author configures chambers, valves, vessels, hotspots and flow animation | Editor built (M11): parts, layers, guided tour, views | Real model (M9); flow animation inside the GLB is played as the model's own animation, not yet authorable |
| Expert and publisher approve | Built for lessons and visuals | Named reviewers |
| Student loads the published revision on web and mobile | Web built | Mobile app code (G1) |
| Labels, timeline and MCQs work; score and progress saved | Built and tested with the test model | Real content |
| Unrelated programs unaffected | Verified | — |
| Errors and offline fallback tested | Errors and 2D fallback tested | Offline packs are a later phase |

## Release gates (file 10)

None is met yet. Critical E2E on staging, zero open critical/high security issues (the security audit is assigned to Antigravity), a verified syllabus with academically reviewed content, every published 3D lesson having a fallback (enforced by the database), role isolation (tested locally), a migration dry-run on staging, a rollback rehearsal, and reference-device benchmarks.

## M7: secure visual upload pipeline (27 Nov)

| Evidence | Environment | Result |
|---|---|---|
| Schema checks (status rules, promotion only after a clean scan, asset review functions, private buckets, grants) | Postgres 16 with Supabase default privileges | **102/102** |
| `assetPipeline.test.ts`: type sniffing, hash and size verification, validators, image limits, size caps | Node | 11/11 |
| `assets.integration.test.ts`: create, signed single-use upload, server checks, tampered file rejected, script SVG rejected, manifest checked against the model's nodes, preview, three-gate review in the shared queue, attaching to a draft, promotion only after CLEAN, INFECTED final | PostgREST 12 + storage stand-in | **11/11** |
| Chrome: create, upload with progress, wrong type caught, script SVG rejected with its reason, describe, send for review, expert reviews through the student player, rights approval, attach to a draft with role checks, 390 px | Chrome, dev build | **14/14**, no page errors |
| Full lesson walkthrough after the changes (editor → six gates → publisher → enrolled student with quiz; answers absent from the page) | Chrome | Pass |

**Still blocked for M8:** decision D7. `src/lib/cee-visual/scanner.ts` is the slot: one implementation,
selected by server configuration, and the pipeline uses it with no other change. Until then every
upload stays NOT_SCANNED, nothing is promoted, and no lesson using it can be published.

**Known limitations:** visuals have no subject, so only course-wide reviewers can decide their reviews.
PNG and WebP are checked by header (type, dimensions), not fully decoded on the server. The server
reads each file into memory to check it; the 25 MB GLB cap keeps this inside a 60-second function.

## M11: learning objectives, parts, layers and guided tours (30 Nov)

| Evidence | Environment | Result |
|---|---|---|
| `objectives.integration.test.ts`: scope (subject, course, role), refused on a whole subject, automatic codes, curriculum view, lesson offered only its topic's objectives, duplicates and other topics refused, a question may only check an objective the saved draft lists, unticking one a question still checks refused, rewording allowed only while everything using it is a draft, deleting refused while used, audit | PostgREST 12 | **7/7** |
| `api.integration.test.ts` extended: the student payload lists the lesson's objectives in order; completing the lesson marks them met | PostgREST 12 | **12/12** (13/13 with the M12 test) |
| `gltfNames.test.ts`: parts found by the names written in the file, matching the upload checks | Node, three.js GLTFLoader | 2/2 |
| `assets.integration.test.ts` extended: preview returns the model's part names | PostgREST 12 + storage stand-in | 11/11 |
| Chrome, objectives: add, reword and delete on the Syllabus page; tick in the lesson editor; link a question; delete refused while used; student sees “What you'll learn” (✓ after completion, ○ before) | Chrome, dev build | Pass, no page errors |
| Chrome, editor: part picked by clicking the 3D view, parts and layers from the model's list, starting view and step views from the camera, tour with highlights and per-step layers, live preview, save, reload, problems block saving, editor gone after review | Chrome (SwiftShader WebGL), dev build | **19/19**, no page errors |

**Not authorable yet:** questions about the visual's state (“switch off a layer, then answer”) were left
out, because a question that changes the view can give the answer away; it needs a design with the
subject experts. 2D diagrams have no part editor: the player doesn't place markers on images, so
their labels belong in the image itself. One guided tour per visual (the player shows the first).

## M12: the whole workflow, revalidated after M11 (30 Nov)

One walkthrough, real routes, real database, separate signed-in people for each role:
editor writes an objective on the Syllabus page → creates a lesson on a verified topic, ticks the
objective, writes a section and a question linked to it → submits → subject expert, academic
director and reviewer decide all six gates → the editor is not offered Publish → a separate
publisher publishes → an enrolled student sees the objective (○), reads, answers, and after a
reload the server reports the lesson complete and the objective met (✓). A student without the
course sees only the enrol message.

| Run | Build | Result |
|---|---|---|
| Lesson workflow with objectives, three clean repeats after the fix below | Development | 8/8 each time |
| Same | **Production** (`next build` + `next start`) | **8/8**; answers and rationale absent from the page |
| Student 3D player: loads in 3D, guided tour, reading, wrong then right answers, completion from the server after reload | Development | Pass, no page errors |
| Visuals: upload, checks, describe, parts/layers/tour editor, send for review | Development | 19/19 |

**Limit of the local production run:** the production security policy upgrades requests to HTTPS,
and the local storage stand-in serves plain HTTP, so uploads and 3D model downloads were exercised
on the development build only. On Vercel, storage URLs are on the Supabase HTTPS origin, which
`connect-src` allows (it is derived from `NEXT_PUBLIC_SUPABASE_URL`). A staging run (M5) closes this.

**Publishing a lesson that uses an uploaded visual stays blocked by D7**, by design: no file is
promoted until a scanner reports it clean.

## Next phase, Biology pilot: find-the-part practice (1 Dec)

Blueprint: practice mode "hotspot identification" and Human Heart pilot scene 7 ("label-identification exercise").
Built as practice only, as the blueprint asks ("do not equate clicking a hotspot with mastery"): it never counts
toward completion or objectives.

| What | How |
|---|---|
| Writing tasks | Lesson editor → Find-the-part practice: what to find, the part that answers it (from the main 3D visual's listed parts), an optional explanation. Draft only; carried into the next revision; reviewers see each task with its answer |
| Keeping the answer secret | The student lesson lists prompts only; the page loader never selects the answer; the server checks the click and only then names the part |
| Fair practice | While a task is open, part names, labels and the guided tour are hidden; layers stay usable to reach inner parts |
| Publishing | Refused for tasks without a 3D model as the main visual, or naming a part it doesn't list; submitting refuses them earlier with the task named |
| Accessibility | WCAG 1.1.1 exempts tests that would be invalid as text. It's never required, and without the 3D view the panel says so |
| Monitoring | `health.sql` query 11: parts most often missed and the most common wrong click |

| Evidence | Environment | Result |
|---|---|---|
| SQL: tasks freeze with the revision, part ids validated, attempts append-only and once per key, publication refuses broken tasks, the live lesson stays live | Postgres 16 | 118/118 (8 new) |
| Student API: prompts only in the lesson and in every database response during the page load; checked on the server; idempotent; conflicts refused; unknown task 404; no course, no practice; progress unchanged | PostgREST 12 | 14/14 |
| Authoring API: course scope, roles, parts of the main visual only, no main visual → refused, remove, carried into the next revision, audited | PostgREST 12 | 12/12 |
| Chrome: student practises (wrong click, explanation, the right part labelled in 3D, correct click, summary, names and tour back after, 2D says it needs 3D); editor sees the task, starts a revision, adds and removes tasks | Chrome (SwiftShader), dev build | 22/22, axe clean on three states |

Found while checking contrast: the theme's green (#10B981, 2.5:1 on white) was used for five small texts and the
objective tick in the student lesson, and axe hadn't flagged them because it couldn't resolve their backgrounds.
They now use an additive `--success-strong` (5.5:1; dark mode 12.4:1).

## Were the superseded migrations ever installed? (objective 3)

**Not yet answerable for production**: it needs read access (the Supabase connector sign-in, or
someone running `check_superseded.sql`). What the code shows:

- `20261124000001_cee_audit_and_reviews.sql` **cannot apply** to this app's schema as defined in
  `supabase/migrations/20260715003118_initial_schema.sql`. Its policies use `user_profiles.user_id`
  (the table is keyed by `id`), and once that is corrected they fail again on `role IN ('super_admin', 'content_manager')`,
  values the `user_role` enum doesn't have. Run as a file, it fails and leaves nothing.
- So if anyone ran `supabase db push` with both files, the likely state is the first file's tables
  only, plus `20261124000000` in the CLI history. `check_superseded.sql` reports that as
  SUPERSEDED INSTALLED, and CI reproduces exactly that state on every run.
- The commits were pushed to the production branch but not deployed, and nothing in the repo applies
  migrations on deploy. That makes an install less likely, but it doesn't prove one never happened.

## Defects found and fixed (M2–M6 on 25 Nov; nos. 6–9 on 30 Nov)

| # | Severity | Finding | Fix | Evidence |
|---|---|---|---|---|
| 1 | Medium | A VERIFIED syllabus could still change. `createNode` didn't check status, and nothing in the database stopped inserts, edits or deletes in a verified tree, or edits to its source fingerprint. | Guards `cee_guard_syllabus_version` and `cee_guard_curriculum_frozen`. Verification only through `cee_verify_syllabus()` (role, separation of duties incl. whoever entered the tree, document fingerprint, every subject has a chapter). | SQL checks 57–79; admin integration; Chrome |
| 2 | Low (not exploitable) | `cee_submit_revision`, `cee_decide_review` and `cee_latest_decision` were executable by `anon` and `authenticated` on Supabase through default privileges. Only `REVOKE … FROM PUBLIC` had been applied. They failed one layer down, at the tables, so the existing test passed for the wrong reason. | Every `cee_*` function is revoked from PUBLIC, anon, authenticated and service_role, then six are granted to service_role. Local test databases now apply Supabase's default privileges. The schema snapshot resets function grants for the API roles too. | SQL checks 80–81; reproduced against the previous migration |
| 3 | Medium (workflow blocker) | The admin middleware let teachers and content managers open only an allowlist of admin paths, and `/admin/cee-visual` wasn't on it. Only full admins could reach the CMS. | Added to the academic-staff allowlist. Data access is still decided per request by scoped CEE roles. | Chrome: a teacher reaches the page, a teacher without a CEE role sees no data, a teacher is still kept out of `/admin/users` |
| 4 | Test harness | A SQL check whose condition was NULL was shown as FAIL but not counted, so the run could still pass. | NULL now counts as a failure. | — |
| 5 | Low (UX) | The syllabus, review queue and roles screens confirmed an action before reloading. For a moment the screen still showed the old state, e.g. the request just decided, so a quick second click gave a confusing error. Found by the browser walkthrough. | Reload first, then confirm. | Chrome walkthrough, repeated runs |
| 6 | High for real content (latent) | three.js renames glTF parts when it loads a model: spaces become `_`, and `. : / [ ]` are dropped. Manifests and the upload checks use the names written in the file. A part called “Left Ventricle” or “heart.001” would pass the checks and review, then fail silently for students: no highlight, no hide, no label. The geometric test model had simple names, so nothing showed it. Found while building the M11 editor. | The player maps objects by the file's node names (`gltfNames.ts`), the same names the checks read. | `gltfNames.test.ts`; Chrome: a part named “Test cube A” is labelled and highlighted in 3D |
| 7 | Medium (development builds only) | On a development build (`next dev`), the student lesson page's HTML contained each question's answer key and rationale. React 19 writes values awaited during a server render into the page for its debugging tools in development, and the page's loader fetched answers (needed only for grading) before passing the answer-free student view on. Production builds strip that data: re-measured absent, as the earlier production check found. Vercel previews are production builds. Found by the M12 walkthrough (2 of 4 development runs). | The page uses `loadPublishedLessonWithoutAnswers()`, which never selects them; only the grading routes load answers. The lesson type is generic in its question type, so rendering code can't reach an answer key. | `api.integration`: every database response during the page load is recorded and checked; Chrome: 3/3 development runs and the production run clean |
| 8 | High (process) | The CI job reported success while every integration test failed. The step piped Vitest into `tee`, and GitHub's default shell has no `pipefail`, so the failure was dropped. The tests failed because CI ran Node 20: `@supabase/supabase-js` 2.110 needs a native WebSocket and throws on Node 20, so every route returned 500. Production runs Node 24 (Vercel project setting) and is not affected. Found while collecting evidence for the release report. | The job runs under explicit `bash` (`-eo pipefail`) on Node 24. | GitHub run on `3239045`: 41/41 integration, 102/102 SQL. The earlier runs (`ab0dd15`, `34fbd44`, `89007df`, `b719bb2`) show the failures in their logs |
| 9 | Medium (data loss, latent in production) | The lesson editor replaced its local draft whenever the lesson was reloaded, and every action reloads it, so adding a question or a visual wiped text typed but not saved; in development the page's duplicate first load did the same. Not reachable in production yet (no migration). Found through an intermittent browser-test failure. | The draft is replaced only for a different revision, or when the server has a newer save and there are no unsaved edits (PR #7). | Chrome regression 7/7 ×3; fails against the previous editor |

Also found: the superseded migration `…000001` can't apply to this schema (see above), and MEC's
Bachelor-level syllabus was revised again on 28 April 2026, per a mirrored copy of MEC's document. The existing course chapters may predate that revision.

## Remaining criteria, in dependency order

1. **Staging project** (owner: finish the Supabase connector sign-in, or create a separate staging project) → F3, F11, F12, CEE-012. Everything else for M2–M5 is built and tested: once access exists it's one snapshot command and one validation command (`scripts/cee/staging/README.md`).
2. **D7 scanner choice** (owner) → F4 operational. The pipeline (M7) and the editor (M11) are built.
3. **The official MEC syllabus document plus two academic directors** (one enters, the other verifies; the workflow is ready, M6) → F2 and every publication.
4. **A licensed heart model and named reviewers** (owner and academic staff) → the pilot and F12.
5. **Mobile app code** (owner) → F9.
