# Known issues and unverified areas

Pre-existing issues found during the audit are listed separately from issues caused by the modernization. Nothing here has been fixed unless the row says so.

## Pre-existing (found in Phase 0/1)

| Id | Severity | Issue | Evidence | Plan |
|---|---|---|---|---|
| KI-01 | High (integrity) | Two live-bird calculations. The dashboard total (`lib/operations.ts dashboardData`), `/api/batches`, `/api/mortality`, `/api/weights`, `lib/poultry-performance.ts` and `lib/vision-context.ts` use the snapshot path (`reconcileLiveBirdsFromSnapshot` / `calculateLiveBirdsAtDate`), which starts from the latest `BirdCount` row, possibly a "Calculated after" projection, and clamps negatives to 0. The flock ledger ignores projections and refuses negatives. | DATA_SOURCE_MAP.md | Phase 2: read through `loadFlockLedger`; add a DB test that the dashboard and the ledger agree after a correction. |
| KI-02 | Medium | `/api/procurement` works out feed on hand as purchased − used, ignoring returned feed, separately from `lib/feed-ledger.ts feedStore`. | `app/api/procurement/route.ts` line 43 | Phase 2: use `feedStore`. |
| KI-03 | Medium (gap) | Feed issued to a house leaves the store; there is no house-level feed stock, so directive §63 (farm total unchanged after an issue, reduced only on consumption) cannot be shown. Changing this changes how "feed in store" is defined. | `lib/farm-engine.mjs feedBalance` | Phase 4. May need an owner decision on the definition shown to farmers (§78 item 5/6). |
| KI-04 | Low | **Fixed in Phase 3a.** Hen-day % and interval FCR each had two implementations with different rounding. | FORMULA_REGISTRY.md | `calculateHenDayProduction` and `calculateIntervalFcr` now call the registry functions (`henDayProduction`, `feedConversion`) and return their unrounded value; pages round once for display, so no figure on screen changes. Equivalence test in `tests/poultry-metrics.test.mjs`. |
| KI-05 | Low | **Fixed in 3b.** Layer period indicators moved from the layer performance route into `lib/layer-metrics.mjs` (`henHousedPer100`, `eggMassPerHenDay`, `perDozenSaleable`) with unit tests and one registry entry each; results unchanged. | `tests/layer-metrics.test.mjs` | Closed. |
| KI-06 | Medium (provenance) | Reference targets in code (Ross temperature table, stocking ceilings, Cobb density table, 72–75 % yield) have not been re-checked against the current handbook editions named in the directive. | `lib/reference-library.mjs`, `lib/pen-layout-rules.mjs`, `lib/farm-engine.mjs` | Phase 3: check editions, record them in the registry. |
| KI-07 | Info | No Prisma migration history (`prisma db push`). Every schema change needs a reviewed SQL plan for production. | `prisma/`, `docs/PRODUCTION_DATABASE_MIGRATION_BASELINE.md` | Per-change, owner approval (D-01). |

## Blockers and unverified areas

| Id | Item | Status |
|---|---|---|
| KI-08 | Baseline screenshots (§9, §77) need a signed-in test farm on https://flockence.com or a sanitised environment. None was provided, and no live farm may be used for state-changing tests. | Blocked: needs the owner to provide a test farm account or say which farm may be viewed read-only. |
| KI-09 | `npm ci` / typecheck / production build could not be run locally in this session (dependency install was refused by the session's permission check). CI runs all three on the PR. | CI is the evidence; see TEST_RESULTS.md. |
| KI-10 | Field-by-field form audit (§13) and duplicate-entry report not started. | Phase 7. |
| KI-11 | `.github/workflows/ci.yml` health check probes database `chicken_op` while the service creates `flockence_ci_test`; `pg_isready` still succeeds because it checks the server, so it is harmless. | Info only. |
| KI-14 | `cumulativeHenHousedProduction` on the layer performance page is eggs to date ÷ hens placed × 100, i.e. eggs per 100 hens housed. The usual industry figure is eggs per hen housed (e.g. 300), so the page's number is 100× that. Kept unchanged in 3b for comparability (directive §20: no silent redefinition). | Owner decision: relabel as "per 100 hens", or add a v2 "eggs per hen housed" beside it. |
