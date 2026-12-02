# Release readiness

## Released 2 Dec 2026: release candidate rc1 (PRs #8, #10–#16) is live as `dpl_6MArWtJGAFnm6pKLup3Gx83hZMgG`

## Waiting for approval
| Change | PR | Tests | Preview | Risk |
|---|---|---|---|---|
| Codes extend plans; /results hidden; live counts | #17 | 871 unit | READY; counts endpoint returns 151 / 297 | Low. The pop-up will show the real, lower numbers |
| Admin menu for every role; payment-staff fix | #18 | 873 unit; 44/44 browser checks as 4 roles | building | Low. Layout change on all admin pages; payment staff lose pages they were never meant to have |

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

These directive sections have **no evidence yet**, so they are not passed: responsive testing at 320/375/768/1024/1440/1920 (§13), performance and Core Web Vitals (§16), end-to-end journeys (§18), payment sandbox lifecycle (§15), database integrity against the live schema (§10), program isolation across all content APIs (§4). `RESPONSIVE_TEST_REPORT.md`, `REGRESSION_TEST_REPORT.md` and `PERFORMANCE_REPORT.md` will be written when those runs exist rather than as empty templates.

## Blockers

B1 approve PR #8 (urgent: confirmed exploitable), #15 (cash prize) and #10–#16 · B2 read-only live schema · B3 Bunny token-auth setting · B4 `/results` testimonials real? · B5 payment sandbox credentials · B6 database backup before any migration. Details in `PLATFORM_AUDIT.md`.
