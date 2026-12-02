# Release readiness

## Live in production (2 Dec 2026)
| Release | PRs | Deployment | Commit |
|---|---|---|---|
| rc1: security and honesty fixes | #8, #10–#16 | `dpl_6MArWtJGAFnm6pKLup3Gx83hZMgG` | `12a0218` |
| rc2: codes extend plans, /results hidden, live counts, admin menu | #17, #18 | `dpl_AV5GQADfnNgaYsrUp36xnAX8EUH2` | `f688c38` |
| Real question count instead of "15,000+ MCQs" | #19 | `dpl_HzMjuvm437inSGNoNnBFx3P9bQ29` | `8d18cca` |
| rc4: SEE mock fillers removed; failed submissions keep answers and offer a retry | #20, #21 | `dpl_FpiZ731Y44W13Gv1myak3SEqqFvu` | `d023dfd` |
| Rank card hidden; live figures on the CEE course page | #22 | `dpl_EPy7qAH93Zrj4JoYUomwTkBX2o4M` (current) | `2e61812` |

Rollback: redeploy the previous row's deployment. Checkpoint branch: `checkpoint/pre-platform-reorg-20261202`.

## Waiting for approval
| Change | PR | Tests | Preview | Risk |
|---|---|---|---|---|
| Counted figures on the SEE page, IELTS page and CEE curriculum cards; "Cambridge" dropped from the IELTS course copy; text share card; **corrects the live CEE video figure (181 → none: all 297 videos are SEE's)** | #23 | 907 unit; 68/68 journeys | `dpl_2nR1gjBMjWsrMvC8WRQujL7Lhr7M` | Low. The pages show real figures (e.g. 297 SEE lectures, 8 SEE past papers over 5 years, 6 topic MCQs). **Recommended soon:** production's CEE page shows a wrong figure until this ships |
| No sideways scrolling on narrow phones; layout check | #24 | 898 unit; 138/138 page-widths; 68/68 journeys | `dpl_2zEUgmDdLPHHJANsPJbDEhw8YEqN` READY; home 200 | Low. Small layout changes to the trial bar, announcement bar and Admin › Questions header |

## Open findings waiting on the owner
| Finding | Where | Why it matters |
|---|---|---|
| "Cambridge" across the English section (74 mentions in 25 files), including `/english/cambridge`, FAQ and structured data ("official Cambridge Band Descriptors"), and AI tutor prompts claiming a "trained at Cambridge Assessment English" examiner | `src/app/english/**`, `src/app/api/english/**`, FAQ, `structuredData.ts` | Implies official Cambridge material or examiners. #23 covers the IELTS course copy only |
| The CEE course has no video lectures in the database: all 297 are filed under SEE subjects | `video_lectures` / `subjects` | The CEE page and pricing promise video lessons |
| /lecture-videos lists every Bunny video under "All CEE Subjects" for a CEE student, whatever its course | `LectureVideosClient.tsx` | Course isolation. Dormant while Bunny keys are not set on Vercel |
| The IELTS portal lists three "full mock" tests; their buttons go to /mock-tests, where IELTS students get no tests | `IeltsPortalView.tsx` | A listing with nothing behind it |
| Digital-marketing and AI-course pages: "12+ Practical Modules", "10+ Python & AI Modules", fixed module lesson counts; instructor "10+ years" claims in the catalog | `landingData.ts`, `catalog.ts` | Not counted; not covered by the owner's SEE/IELTS/CEE decision |
| Share image for links | `/og-image.png` (404) | Links shared on social media have no preview image; the held file says "Samyak Tutor". Logo: owner chose to keep the "S" monogram until the real logo is sent |
| Where the "verified" past-paper questions come from | `CEE_VERIFIED_PYQ_DATA` | Used by the question bank and the exam APIs; source not recorded |
| S15: offline downloads fall back to a fixed signing secret when the variable is unset | `SECURITY_AUDIT.md` | Open, low traffic path |
| "1 Video Lectures" (no singular) | `withCount` | Cosmetic; only shows when a count is 1 |

## Previously: ship one release candidate
`release/platform-fixes-rc1` (`f54239d`) merges PRs #8, #10, #11, #12, #13, #14, #15 and #16 on top of production, with no conflicts.
- **Checks:** 860 unit tests pass, the type check is clean and the build succeeds.
- **Browser smoke:** passes at desktop and mobile sizes.
- **Details:** see `REGRESSION_TEST_REPORT.md`.
- **To deploy:** after your approval, promote its preview to production.
- **Rollback:** redeploy `dpl_HXjBFwFx4rb8FEuT3Juhzj33Fqpj`.
- **Before promoting:** please click through the signed-in screens yourself:
  - student dashboard and Progress
  - account
  - teacher dashboard
  - admin activation codes

2 December 2026. One row per change waiting to go live. Nothing reaches samyakcee.com, and no migration runs, without your explicit approval.

| Change | Branch / PR | Tests | Preview check | Risk | Rollback | Ready? |
|---|---|---|---|---|---|---|
| Arena routes require sign-in / admin permission | PR #8 `fix/arena-api-auth` | 826/826 unit (51 new) | 401 for anonymous calls on 3 routes; site loads | Low: web callers already send their own id; a third-party or mobile client without a session would get 401 | Redeploy `dpl_HXjBFwFx4rb8FEuT3Juhzj33Fqpj` | **Yes — awaiting your approval** |
| Next.js / zod advisories | PR #10 `fix/dependency-advisories` | tsc, 775 unit, build | pages 200, sign-in redirects OK | Low: patch releases in the same minor | Redeploy current production | **Yes — awaiting your approval** |
| Activation codes work end to end | PR #11 `fix/activation-codes` | 790 unit (15 new) | not yet | Low; **ship with #12** | Redeploy | Yes, with #12 |
| Autonomous console switched off | PR #12 `fix/autonomous-console` | 780 unit (5 new) | not yet | None for students (the automations never worked) | Redeploy | Yes, with #11 |
| Broken links, dead buttons, teacher data | PR #13 | 777 unit (2 new) | builds; signed-in screens need a manual click-through | Low | Redeploy | Yes, after a click-through |
| Students' own figures only | PR #14 | 779 unit (4 new) | building | Low: figures become dashes where nothing is measured | Redeploy | Yes, after a look at the dashboard |
| Championship from graded results | PR #15 | 779 unit (4 new) | not yet | Low: matches without a graded result no longer count | Redeploy | **Yes — before the next payout** |
| Simulated AI offline | PR #16 | 779 unit (4 new) | not yet | None | Redeploy | Yes |
| Heart pilot (CEE visual scenes, lab, DB scene links) | PR #7 | 792 unit, 44 integration, 21/21 browser, axe 0 | preview deployed | Needs the CEE migration and flag; content is an unreviewed draft | n/a (flag off) | **No** — expert review of the draft, rights sign-off and migration approval outstanding |
| Phase 1 audit reports | `feat/platform-audit` | docs only | n/a | none (no app code) | n/a | Merge any time (documentation) |

## Not ready to claim

Responsive testing (§13) now has evidence: 138/138 page-widths after PR #24 (see `RESPONSIVE_TEST_REPORT.md`). These directive sections have **no evidence yet**, so they are not passed: performance and Core Web Vitals (§16), payment sandbox lifecycle (§15), database integrity against the live schema (§10), program isolation across all content APIs (§4). End-to-end journeys (§18) are partly covered: 58 checks in 8 journeys (see `REGRESSION_TEST_REPORT.md`); enrolment, lessons and payment are not. `PERFORMANCE_REPORT.md` will be written when that run exists rather than as an empty template.

## Blockers

- **B2** Read-only access to the live schema: the Supabase connector setup is not finished.
- **B3** Bunny token-auth setting (Bunny → Stream → libraries 379737 and 367785 → Security → embed view token authentication).
- **B5** Payment tests on previews wait until the Preview Fonepay settings are confirmed as the test (UAT) merchant.
- **B6** A database backup before any migration.

Done: B1 (all approved PRs deployed); B4 (owner chose to hide `/results` names until confirmed).
