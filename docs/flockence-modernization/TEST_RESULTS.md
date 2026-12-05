# Test results

Record every verification run: date, branch and commit, command or CI run, result, and pre-existing failures kept separate.

## 2026-12-04 — branch `modernization/s51a-hero-actions-split-auth` (phase 14 delivery readiness, PR #174)

| Check | Where | Result |
|---|---|---|
| `npm test` | local (Windows, Node 22) | 670 / 670 pass, 0 skipped |
| `npx tsc --noEmit` | local | clean |
| All CI suites before this commit | GitHub Actions run 47433501457 (1e2fb88) | 944 tests: 943 pass, 0 fail, 1 skipped (the raw-SQL isolation test runs in the restricted-roles step and passes there) |
| After the Phase 14 commits and the date fix in four tests | GitHub Actions run 47463561723 (6ff9e78) | 944 tests: 943 pass, 0 fail, 1 skipped (same as before); run 47461655274 had failed §66 at 01:30 UTC on the UTC date bug, now fixed (KI-19) |

## 2026-12-04 — branch `modernization/s51a-hero-actions-split-auth` (phase 13 regression and visual review, PR #174)

| Check | Where | Result |
|---|---|---|
| Routes, methods, permission checks against `main` | local script | none removed, none changed, none dropped; 9 added, all user- and farm-checked |
| `npm test` | local, 8d7a511 | 669 / 669 pass |
| Unit, database, gateway and browser suites | CI run 47429995716 (d4a2960) | 940 pass, 0 fail |
| `tsc --noEmit`, `next build` | CI | pass |
| Lint | — | no linter configured in the project |
| Screenshot review, before (`main`) | CI run 47429995716 | pass |
| Screenshot review, after (branch), 1440 / 820 / 390 px | CI run 47429995716 | pass: 0 problems, 0 overflow, overview totals right at all widths |
| Screenshot review after the alignment fixes | CI run 47432040598 (8d7a511) | pass: 0 problems, 0 overflow, totals right; 942 CI tests pass |
| Screenshot review after the sidebar button fix | CI, final commit of phase 13 | see the PR's checks |
| Same review on https://flockence.com with real records | live, after deploy | not done (needs approval) |

## 2026-12-04 — branch `modernization/s51a-hero-actions-split-auth` (phase 12c data-quality review, PR #174)

| Check | Where | Result |
|---|---|---|
| `node --test tests/data-quality-rules.test.mjs` | local | 9 / 9 pass |
| `npm test` | local | 660 / 660 pass |
| `npx tsc --noEmit` | local, with the main checkout's packages | page clean; `lib/farm-data.ts` errors only from the borrowed Prisma client (`farmTransfer`, `provenance`, `sharingConsent`; KI-09) |
| Data quality tab on screen, phone and computer | flockence.com after deploy | not checked yet |

## 2026-12-04 — branch `modernization/s51a-hero-actions-split-auth` (phase 12b feed forecast backtest, PR #174)

| Check | Where | Result |
|---|---|---|
| `node --test tests/feed-backtest.test.mjs` | local | 8 / 8 pass |
| Feed backtest, synthetic, every day recorded | local, seeded | broilers: today −28.3% (7 d) / −40.5% (14 d) bias; use trend 3.2% / 3.3% error. Layers: today 2.1% / 1.8% (best) |
| Feed backtest, synthetic, 15% of days unrecorded | local, seeded | layers: today −12.8% bias, recorded days only −0.1%; broilers: today −34.7% / −46.6%, use trend 3.5% / 4.4% error |
| Feed backtest on the farms' real records | server, `node scripts/backtest-feed.mjs` | not run yet |
| `npm test` | local | 651 / 651 pass |
| `npx tsc --noEmit` | local, with the main checkout's packages | no errors in changed files (KI-09) |

## 2026-12-04 — branch `modernization/s51a-hero-actions-split-auth` (phase 12a growth forecast backtest, PR #174)

| Check | Where | Result |
|---|---|---|
| `node --test tests/forecast-backtest.test.mjs` | local | 9 / 9 pass |
| Backtest, synthetic weekly weighing (30 flocks, 180 comparisons) | local, seeded | fitted 0.565 kg (23.4%), baseline 0.342 kg (14.0%), gain trend 0.242 kg (9.7%); range coverage 92.8% |
| Backtest, synthetic twice-weekly (30 flocks, 1,170 comparisons) | local, seeded | fitted 0.278 kg (18.1%), baseline 0.325 kg (19.0%), gain trend 0.305 kg (17.0%); range coverage 61.4% |
| Backtest on the farms' real weighings | server, `node scripts/backtest-growth.mjs` | not run yet |
| `npm test` | local | 643 / 643 pass |
| `npx tsc --noEmit` | local, with the main checkout's packages | no errors in changed files (KI-09) |

## 2026-12-04 — branch `modernization/s51a-hero-actions-split-auth` (§56a accessibility, PR #174)

| Check | Where | Result |
|---|---|---|
| `node --test tests/screen-reader.test.mjs tests/accessibility.test.mjs` | local | 10 / 10 pass |
| `npm test` | local | 634 / 634 pass |
| `npx tsc --noEmit` | local, with the main checkout's packages | no errors in changed files (KI-09) |
| Screen reader on a device | — | not run: needs a deploy to flockence.com |

## 2026-12-04 — branch `modernization/s51a-hero-actions-split-auth` (§55a phones, PR #174)

| Check | Where | Result |
|---|---|---|
| `node --test tests/responsive.test.mjs` | local | 6 / 6 pass |
| `npm test` | local | 628 / 628 pass |
| `npx tsc --noEmit` | local, with the main checkout's packages | no new errors in changed files; `app/layout.tsx` font import error is the borrowed install (KI-09) |
| Widths 320–1920 px in a browser | — | not run: needs a deploy to flockence.com |

## 2026-12-04 — branch `modernization/s51a-hero-actions-split-auth` (§53b sorting and row menus, PR #174)

| Check | Where | Result |
|---|---|---|
| `node --test tests/table-sort.test.mjs` | local | 8 / 8 pass |
| `npm test` | local | 622 / 622 pass |
| `npx tsc --noEmit` | local, with the main checkout's packages | no errors in changed files; others from the borrowed install (KI-09) |

## 2026-12-04 — branch `modernization/s51a-hero-actions-split-auth` (§53a tables, PR #174)

| Check | Where | Result |
|---|---|---|
| `node --test tests/tables.test.mjs` | local | 5 / 5 pass |
| `npm test` | local | 614 / 614 pass |
| `npx tsc --noEmit` | local, with the main checkout's packages | no errors in changed files; others from the borrowed install (KI-09) |

## 2026-12-04 — branch `modernization/s51a-hero-actions-split-auth` (§52b units beside number fields, PR #174)

| Check | Where | Result |
|---|---|---|
| `node --test tests/form-units.test.mjs` | local | 2 / 2 pass |
| `npm test` | local | 609 / 609 pass |
| `npx tsc --noEmit` | local, with the main checkout's packages | no errors in changed files; others from the borrowed install (KI-09) |

## 2026-12-04 — branch `modernization/s51a-hero-actions-split-auth` (§52a no duplicate submissions, PR #174)

| Check | Where | Result |
|---|---|---|
| `node --test tests/submit-once.test.mjs` | local | 3 / 3 pass |
| `npm test` | local | 607 / 607 pass |
| `npx tsc --noEmit` | local, with the main checkout's packages | no errors in changed files; others from the borrowed install (KI-09) |

## 2026-12-04 — branch `modernization/s51a-hero-actions-split-auth` (§50e loading and error states, PR #174)

| Check | Where | Result |
|---|---|---|
| `node --test tests/page-load.test.mjs` | local | 5 / 5 pass |
| `npm test` | local | 604 / 604 pass |
| `npx tsc --noEmit` | local, with the main checkout's packages | no errors in changed files; others from the borrowed install (KI-09) |

## 2026-12-04 — branch `modernization/s51a-hero-actions-split-auth` (§50d page headers, PR #174)

| Check | Where | Result |
|---|---|---|
| `node --test tests/page-actions.test.mjs` | local | 5 / 5 pass |
| `npm test` | local | 599 / 599 pass |
| `npx tsc --noEmit` | local, with the main checkout's packages | no errors in changed files; others from the borrowed install (KI-09) |

## 2026-12-04 — branch `modernization/s51a-hero-actions-split-auth` (laying page per flock, PR #174)

| Check | Where | Result |
|---|---|---|
| `node --test tests/laying-flock.test.mjs` | local | 7 / 7 pass |
| `npm test` | local | 597 / 597 pass |
| `npx tsc --noEmit` | local, with the main checkout's packages | no errors in changed files; others from the borrowed install (KI-09) |

## 2026-12-04 — branch `modernization/s51a-hero-actions-split-auth` (overview trend lines, PR #174)

| Check | Where | Result |
|---|---|---|
| `node --test tests/overview-trends.test.mjs` | local | 7 / 7 pass |
| `npm test` | local | 590 / 590 pass |
| `npx tsc --noEmit` | local, with the main checkout's packages | no errors in changed files; others from the borrowed install (KI-09) |

## 2026-12-04 — branch `modernization/s49c-farm-setup` (on §49b)

| Check | Where | Result |
|---|---|---|
| `node --test tests/farm-setup-page.test.mjs` | local | 4 / 4 pass |
| `npm test` | local | 428 / 428 pass |
| `npx tsc --noEmit` | local, full `npm ci` install | no errors |
| `npx next build` | local | succeeds |

## 2026-12-04 — branch `modernization/s49b-auth-and-admin-pages` (on #172)

| Check | Where | Result |
|---|---|---|
| `node --test tests/auth-and-admin-pages.test.mjs` | local | 4 / 4 pass |
| `npm test` | local | 424 / 424 pass |
| `npx tsc --noEmit` | local, with the main checkout's packages | no errors in changed files; others from the borrowed install (KI-09) |

## 2026-12-04 — branch `modernization/s49a-settings-workspace` (on #171)

| Check | Where | Result |
|---|---|---|
| `node --test tests/settings-workspace.test.mjs` | local | 5 / 5 pass |
| `npm test` | local | 420 / 420 pass (`tests/email-templates.test.mjs` updated for the moved rule) |
| `npx tsc --noEmit` | local, with the main checkout's packages | no errors in changed files; others from the borrowed install (KI-09) |

## 2026-12-04 — branch `modernization/s48a-monitoring-workspace` (on #170)

| Check | Where | Result |
|---|---|---|
| `node --test tests/monitoring-operations.test.mjs` | local | 7 / 7 pass |
| `npm test` | local | 415 / 415 pass |
| `tests/environment-readings.db.mjs` | GitHub Actions CI (needs a disposable database) | see the PR |
| `npx tsc --noEmit` | local, with the main checkout's packages | no errors in changed files; others from the borrowed install (KI-09) |

## 2026-12-04 — branch `modernization/s47a-intelligence-workspace` (on #169)

| Check | Where | Result |
|---|---|---|
| `node --test tests/intelligence-operations.test.mjs tests/business-operations.test.mjs` | local | 12 / 12 pass |
| `npm test` | local | 408 / 408 pass |
| `npx tsc --noEmit` | local, with the main checkout's packages | no errors in changed files; others from the borrowed install (KI-09) |

## 2026-12-04 — branch `modernization/s46b-financial-overview` (on #168)

| Check | Where | Result |
|---|---|---|
| `node --test tests/finance-overview.test.mjs tests/business-operations.test.mjs` | local | 13 / 13 pass |
| `npm test` | local | 402 / 402 pass |
| `tests/finance-overview.db.mjs` | GitHub Actions CI (needs a disposable database) | see the PR |
| `npx tsc --noEmit` | local, with the main checkout's packages | no errors in changed files; others from the borrowed install (KI-09) |

## 2026-12-04 — branch `modernization/s46a-business-workspace` (on #148)

| Check | Where | Result |
|---|---|---|
| `node --test tests/business-operations.test.mjs` | local | 6 / 6 pass |
| `npm test` | local | 395 / 395 pass |
| `npx tsc --noEmit` | local, with the main checkout's packages | no errors in changed files; others from the borrowed install (KI-09) |
| typecheck, build, DB tests | GitHub Actions CI | see the PR |

## 2026-12-03 — branch `modernization/2c-retry-keys` (base `modernization/4d-duplicates-corrections` e9aa78a)

| Check | Where | Result |
|---|---|---|
| `npm test` | local (Windows, Node 22) | 389 / 389 pass |
| `tsc --noEmit` | local | clean |
| `tests/duplicate-submission.db.mjs` (adds online expense and weight retries) | GitHub Actions CI | see the PR |

## 2026-12-03 — branch `modernization/4d-duplicates-corrections` (base `modernization/phase-0-foundation` 3af8b4c)

| Check | Where | Result |
|---|---|---|
| `tests/duplicate-submission.db.mjs` (§68: loss, feed use, sale, offline expense each sent twice) | GitHub Actions CI | see the PR |
| `tests/historical-correction.db.mjs` (§69: owner corrects a September loss; worker refused; reason required; ledger-breaking correction refused) | GitHub Actions CI | see the PR |
## 2026-12-03 — branch `modernization/3d-heat-stress` (on #136)

| Check | Where | Result |
|---|---|---|
| `node --test tests/heat-stress.test.mjs` | local | 8 / 8 pass |
| `npm test`, `npx tsc --noEmit` | local | 397 / 397 pass; typecheck clean |
| Build, DB tests | GitHub Actions CI | see the PR |
## 2026-12-03 — branch `modernization/4g-daily-check-feed-adds` (on #136)

| Check | Where | Result |
|---|---|---|
| `npm test`, `npx tsc --noEmit` | local | 389 / 389 pass; typecheck clean |
| `tests/daily-check-feed.db.mjs` | GitHub Actions CI | see the PR |
## 2026-12-03 — branch `modernization/5b-forest-sidebar` (on #141)

| Check | Where | Result |
|---|---|---|
| `node --test tests/theme-contrast.test.mjs` | local | 11 / 11 pass (2 new: forest sidebar contrast; sidebar colours only in Field) |
| `npm test` | local | 392 / 392 pass |
| Typecheck, build, DB tests | GitHub Actions CI on the PR | see the PR |
| Visual check of the rail and mobile menu | flockence.com after deploy | not done yet (needs merge and deploy) |
## 2026-12-03 — branch `modernization/5c-shared-components` (on #136)

| Check | Where | Result |
|---|---|---|
| `node --test tests/ds-components.test.mjs` | local | 6 / 6 pass |
| `npm test`, `npx tsc --noEmit` | local | 395 / 395 pass; typecheck clean |
| Build, visual themes | GitHub Actions CI | see the PR |
## 2026-12-03 — branch `modernization/8a-farm-overview` (on #149)

| Check | Where | Result |
|---|---|---|
| `node --test tests/overview-layout.test.mjs` | local | 7 / 7 pass |
## 2026-12-03 — branch `modernization/9c-flocks-housing-views` (on #161)

| Check | Where | Result |
|---|---|---|
| `node --test tests/flocks-housing-views.test.mjs` | local | 4 / 4 pass |
| `npm test`, `npx tsc --noEmit` | local | 400 / 400 pass; typecheck clean |
| Build, DB tests | GitHub Actions CI | see the PR |

## 2026-12-03 — branch `modernization/9b-housing-occupancy` (on #149)

| Check | Where | Result |
|---|---|---|
| `node --test tests/occupancy.test.mjs` | local | 7 / 7 pass |
| `npm test`, `npx tsc --noEmit` | local | 396 / 396 pass; typecheck clean |
| Build, DB tests | GitHub Actions CI | see the PR |
## 2026-12-04 — branch `modernization/10b-production-broiler-ops` (on #164)

| Check | Where | Result |
|---|---|---|
| `node --test tests/broiler-operations.test.mjs` | local | 5 / 5 pass |
| `npm test` | local | 403 / 403 pass |
| `npx tsc --noEmit` | local, with the main checkout's packages | no errors in changed files; others from the borrowed install (older Prisma client, missing packages; KI-09) |
| typecheck, build, DB tests | GitHub Actions CI | see the PR |

## 2026-12-03 — branch `modernization/10a-production-layer-ops` (on #156)

| Check | Where | Result |
|---|---|---|
| `node --test tests/layer-operations.test.mjs` | local | 5 / 5 pass |
| `npm test` | local | 398 / 398 pass |
| `npx tsc --noEmit` | local, with the main checkout's packages | no errors in changed files; missing-package errors only (KI-09) |
| typecheck, build, DB tests | GitHub Actions CI | see the PR |

## 2026-12-03 — branch `modernization/4f-egg-live-hens` (on #136)

| Check | Where | Result |
|---|---|---|
| `node --test tests/egg-live-hens.test.mjs` | local | 4 / 4 pass |
| `npm test`, `npx tsc --noEmit` | local | 393 / 393 pass; typecheck clean |
| `tests/egg-live-hens.db.mjs` | GitHub Actions CI | see the PR |
## 2026-12-04 — branch `modernization/s45a-inventory-workspace` (on #166)

| Check | Where | Result |
|---|---|---|
| `node --test tests/inventory-operations.test.mjs` | local | 5 / 5 pass |
| `npm test` | local | 432 / 432 pass |
| `npx tsc --noEmit` | local, with the main checkout's packages | no errors in changed files; others from the borrowed install (KI-09) |
| typecheck, build, DB tests | GitHub Actions CI | see the PR |

## 2026-12-04 — branch `modernization/11a-health-workspace` (on #160)

| Check | Where | Result |
|---|---|---|
| `node --test tests/health-operations.test.mjs` | local | 6 / 6 pass |
| `npm test` | local | 427 / 427 pass |
| `npx tsc --noEmit` | local, with the main checkout's packages | no errors in changed files; others from the borrowed install (KI-09) |
| typecheck, build, DB tests | GitHub Actions CI | see the PR |

## 2026-12-03 — branch `modernization/9a-daily-check-sections` (on #154)

| Check | Where | Result |
|---|---|---|
| `node --test tests/daily-check-sections.test.mjs` | local | 4 / 4 pass |
| `npm test`, `npx tsc --noEmit` | local | 421 / 421 pass; typecheck clean |
| Build, DB tests | GitHub Actions CI | see the PR |

## 2026-12-03 — branch `modernization/7b-form-audit` (on #147)

| Check | Where | Result |
|---|---|---|
| `node --test tests/day-records.test.mjs` | local | 6 / 6 pass |
| `npm test`, `npx tsc --noEmit` | local | 417 / 417 pass; typecheck clean |
| `tests/day-records.db.mjs` (per-day counts, another farm 404, bad input 400, no session 401) | GitHub Actions CI | see the PR |

## 2026-12-03 — branch `modernization/7a-record-activity` (base `feature/quick-log-voice` 6b3e52b)

| Check | Where | Result |
|---|---|---|
| `npm test` (includes `tests/record-activity.test.mjs`, 9 tests) | local (Windows, Node 22) | 411 / 411 pass |
| `tsc --noEmit` | local | clean |
| Browser check of the panel | https://flockence.com after deployment | not done (not deployed) |

## 2026-12-03 — branch `modernization/phase-0-foundation` (base `main` 2815de5)

| Check | Where | Result |
|---|---|---|
| `node --test tests/formula-registry.test.mjs` | local (Windows, Node 22) | 10 / 10 pass |
| `npm test` (all `tests/*.test.mjs`) | local | 389 / 389 pass, 0 fail |
| Prisma validate/generate, disposable DB push, farm-isolation and record-void DB tests, typecheck, production build | GitHub Actions CI on the PR | see the PR; local `npm ci` was not permitted in this session (KI-09) |

Pre-existing failures: none seen in the unit suite on `main` content plus this branch.

Acceptance scenarios covered by pure-function tests so far (directive): §62 feed purchase and consumption (store figures only), §64 mortality, §65 transfer, §66 egg lifecycle up to packing, §71 insufficient data, §74 hand-worked reference examples. Not yet covered: §63 (gap KI-03), §66 sale step, §67–§70, §72, §73, §75 (need DB or browser tests).
