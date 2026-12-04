# Test results

Record every verification run: date, branch and commit, command or CI run, result, and pre-existing failures kept separate.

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
