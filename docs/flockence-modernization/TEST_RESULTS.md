# Test results

Record every verification run: date, branch and commit, command or CI run, result, and pre-existing failures kept separate.

## 2026-12-03 â€” branch `modernization/7b-form-audit` (on #147)

| Check | Where | Result |
|---|---|---|
| `node --test tests/day-records.test.mjs` | local | 6 / 6 pass |
| `npm test`, `npx tsc --noEmit` | local | 417 / 417 pass; typecheck clean |
| `tests/day-records.db.mjs` (per-day counts, another farm 404, bad input 400, no session 401) | GitHub Actions CI | see the PR |

## 2026-12-03 â€” branch `modernization/7a-record-activity` (base `feature/quick-log-voice` 6b3e52b)

| Check | Where | Result |
|---|---|---|
| `npm test` (includes `tests/record-activity.test.mjs`, 9 tests) | local (Windows, Node 22) | 411 / 411 pass |
| `tsc --noEmit` | local | clean |
| Browser check of the panel | https://flockence.com after deployment | not done (not deployed) |

## 2026-12-03 â€” branch `modernization/phase-0-foundation` (base `main` 2815de5)

| Check | Where | Result |
|---|---|---|
| `node --test tests/formula-registry.test.mjs` | local (Windows, Node 22) | 10 / 10 pass |
| `npm test` (all `tests/*.test.mjs`) | local | 389 / 389 pass, 0 fail |
| Prisma validate/generate, disposable DB push, farm-isolation and record-void DB tests, typecheck, production build | GitHub Actions CI on the PR | see the PR; local `npm ci` was not permitted in this session (KI-09) |

Pre-existing failures: none seen in the unit suite on `main` content plus this branch.

Acceptance scenarios covered by pure-function tests so far (directive): Â§62 feed purchase and consumption (store figures only), Â§64 mortality, Â§65 transfer, Â§66 egg lifecycle up to packing, Â§71 insufficient data, Â§74 hand-worked reference examples. Not yet covered: Â§63 (gap KI-03), Â§66 sale step, Â§67â€“Â§70, Â§72, Â§73, Â§75 (need DB or browser tests).
