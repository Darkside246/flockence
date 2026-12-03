# Known issues and unverified areas

Pre-existing issues found during the audit are listed separately from issues caused by the modernization. Nothing here has been fixed unless the row says so.

## Pre-existing (found in Phase 0/1)

| Id | Severity | Issue | Evidence | Plan |
|---|---|---|---|---|
| KI-01 | High (integrity) | Two live-bird calculations. The dashboard total (`lib/operations.ts dashboardData`), `/api/batches`, `/api/mortality`, `/api/weights`, `lib/poultry-performance.ts` and `lib/vision-context.ts` use the snapshot path (`reconcileLiveBirdsFromSnapshot` / `calculateLiveBirdsAtDate`), which starts from the latest `BirdCount` row, possibly a "Calculated after" projection, and clamps negatives to 0. The flock ledger ignores projections and refuses negatives. | DATA_SOURCE_MAP.md | Phase 2: read through `loadFlockLedger`; add a DB test that the dashboard and the ledger agree after a correction. |
| KI-02 | Medium | `/api/procurement` works out feed on hand as purchased − used, ignoring returned feed, separately from `lib/feed-ledger.ts feedStore`. | `app/api/procurement/route.ts` line 43 | Phase 2: use `feedStore`. |
| KI-03 | Medium (gap) | Feed issued to a house leaves the store; there is no house-level feed stock, so directive §63 (farm total unchanged after an issue, reduced only on consumption) cannot be shown. Changing this changes how "feed in store" is defined. | `lib/farm-engine.mjs feedBalance` | Phase 4. May need an owner decision on the definition shown to farmers (§78 item 5/6). |
| KI-04 | Low | Hen-day % and interval FCR each have two implementations with different rounding. | FORMULA_REGISTRY.md | Phase 3. |
| KI-05 | Low | Layer period indicators (hen-housed, egg mass, feed per dozen) are inline in a route with no pure-function tests. | `app/api/layers/performance/route.ts` | Phase 3. |
| KI-06 | Medium (provenance) | Reference targets in code. **Ross values checked against the Ross Broiler Management Handbook 2025 (2026-12-03), with page and table in REFERENCE_VALUES.md.** Stocking ceilings (hot-climate table, p. 98) and nipple ratios (Table 5.4) match. Bell drinkers: the code uses 90 birds each; Ross 2025 says 125 (8 per 1,000, Table 5.6). The temperature table matches Ross but is keyed by age instead of body weight (KI-17). Cobb values and edition (2020 or 2021) are not checked. The ceilings and ratios still exist in two copies. | `REFERENCE_VALUES.md` | Bell drinkers decided: keep 90 as a hot-climate margin (D-16, now cited that way in code). Next: one constant per value with edition, page and table (a versioned change, §20). Cobb check needs the owner's OK to download the guide. |
| KI-17 | Medium (tropical fit) | The house temperature advice (`broilerTargetTemp`, shown on the flock page) uses the Ross whole-house table down to 20 °C from day 27, at 60–70 % RH. Flockence is for the Caribbean: open-sided houses there run at 75–85 % RH with 28–32 °C outside, so the 20 °C target cannot be reached and the advice is not useful. Ross Table 2.5 (p. 29) lowers the target as RH rises, and Ross says to follow bird behaviour after day 27. | `lib/farm-engine.mjs` §10; REFERENCE_VALUES.md | Owner decision: adjust the target for humidity (Table 2.5), and for open-sided houses show heat-stress guidance (panting, wing-spreading, density, water) instead of a target that cannot be reached. |
| KI-07 | Info | No Prisma migration history (`prisma db push`). Every schema change needs a reviewed SQL plan for production. | `prisma/`, `docs/PRODUCTION_DATABASE_MIGRATION_BASELINE.md` | Per-change, owner approval (D-01). |

## Blockers and unverified areas

| Id | Item | Status |
|---|---|---|
| KI-08 | Baseline screenshots (§9, §77) need a signed-in test farm on https://flockence.com or a sanitised environment. None was provided, and no live farm may be used for state-changing tests. | Blocked: needs the owner to provide a test farm account or say which farm may be viewed read-only. |
| KI-09 | `npm ci` / typecheck / production build could not be run locally in this session (dependency install was refused by the session's permission check). CI runs all three on the PR. | CI is the evidence; see TEST_RESULTS.md. |
| KI-10 | Field-by-field form audit (§13) and duplicate-entry report not started. | Phase 7. |
| KI-11 | `.github/workflows/ci.yml` health check probes database `chicken_op` while the service creates `flockence_ci_test`; `pg_isready` still succeeds because it checks the server, so it is harmless. | Info only. |
