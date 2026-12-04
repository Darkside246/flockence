# Test results

Record every verification run: date, branch and commit, command or CI run, result, and pre-existing failures kept separate.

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

## 2026-12-03 — branch `modernization/phase-0-foundation` (base `main` 2815de5)

| Check | Where | Result |
|---|---|---|
| `node --test tests/formula-registry.test.mjs` | local (Windows, Node 22) | 10 / 10 pass |
| `npm test` (all `tests/*.test.mjs`) | local | 389 / 389 pass, 0 fail |
| Prisma validate/generate, disposable DB push, farm-isolation and record-void DB tests, typecheck, production build | GitHub Actions CI on the PR | see the PR; local `npm ci` was not permitted in this session (KI-09) |

Pre-existing failures: none seen in the unit suite on `main` content plus this branch.

Acceptance scenarios covered by pure-function tests so far (directive): §62 feed purchase and consumption (store figures only), §64 mortality, §65 transfer, §66 egg lifecycle up to packing, §71 insufficient data, §74 hand-worked reference examples. Not yet covered: §63 (gap KI-03), §66 sale step, §67–§70, §72, §73, §75 (need DB or browser tests).
