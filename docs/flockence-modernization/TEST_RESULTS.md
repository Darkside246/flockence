# Test results

Record every verification run: date, branch and commit, command or CI run, result, and pre-existing failures kept separate.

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

## 2026-12-03 — branch `modernization/phase-0-foundation` (base `main` 2815de5)

| Check | Where | Result |
|---|---|---|
| `node --test tests/formula-registry.test.mjs` | local (Windows, Node 22) | 10 / 10 pass |
| `npm test` (all `tests/*.test.mjs`) | local | 389 / 389 pass, 0 fail |
| Prisma validate/generate, disposable DB push, farm-isolation and record-void DB tests, typecheck, production build | GitHub Actions CI on the PR | see the PR; local `npm ci` was not permitted in this session (KI-09) |

Pre-existing failures: none seen in the unit suite on `main` content plus this branch.

Acceptance scenarios covered by pure-function tests so far (directive): §62 feed purchase and consumption (store figures only), §64 mortality, §65 transfer, §66 egg lifecycle up to packing, §71 insufficient data, §74 hand-worked reference examples. Not yet covered: §63 (gap KI-03), §66 sale step, §67–§70, §72, §73, §75 (need DB or browser tests).
