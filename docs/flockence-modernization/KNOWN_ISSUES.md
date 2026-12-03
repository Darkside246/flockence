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
| KI-06 | Medium (provenance) | Reference targets in code (Ross temperature table, stocking ceilings, Cobb density table, 72–75 % yield) have not been re-checked against the current handbook editions named in the directive. | `lib/reference-library.mjs`, `lib/pen-layout-rules.mjs`, `lib/farm-engine.mjs` | Phase 3: check editions, record them in the registry. |
| KI-07 | Info | No Prisma migration history (`prisma db push`). Every schema change needs a reviewed SQL plan for production. | `prisma/`, `docs/PRODUCTION_DATABASE_MIGRATION_BASELINE.md` | Per-change, owner approval (D-01). |

## Blockers and unverified areas

| Id | Item | Status |
|---|---|---|
| KI-08 | Baseline screenshots (§9, §77) need a signed-in test farm on https://flockence.com or a sanitised environment. None was provided, and no live farm may be used for state-changing tests. | Blocked: needs the owner to provide a test farm account or say which farm may be viewed read-only. |
| KI-09 | `npm ci` / typecheck / production build could not be run locally in this session (dependency install was refused by the session's permission check). CI runs all three on the PR. | CI is the evidence; see TEST_RESULTS.md. |
| KI-10 | **Audit done (7b).** Field-by-field form audit and duplicate-entry report in FORM_AUDIT.md. Losses and feed can be recorded twice from different pages; forms now show what is already recorded that day. KI-15 and KI-16 came out of it. | Partly closed: remaining items are KI-15, KI-16. |
| KI-11 | `.github/workflows/ci.yml` health check probes database `chicken_op` while the service creates `flockence_ci_test`; `pg_isready` still succeeds because it checks the server, so it is harmless. | Info only. |
| KI-13 | **Not an issue (withdrawn).** Weights need no retry key: `POST /api/weights` keeps one record per flock, date, scope and live/dressed, so a resend rewrites the same values (shown by the §68 test in #148). | Closed. |
| KI-15 | Egg collections store "Live hens on this date" as typed. The form fills it from the flock ledger but it stays editable, and `/api/egg-collections` does not check it, so hen-day % can rest on a wrong hen count. §13 says calculated values are read-only by default. | Owner decision: make it read-only from the ledger (a different count then goes through a bird count or loss), or keep it editable but refuse more hens than the ledger has. |
| KI-16 | The daily flock check *replaces* an existing feed record for the same flock, date and feed type (`/api/daily-flock-check`), while Feed used and Record activity *add* a record. Feed recorded on Feed used in the morning is silently overwritten by the evening check. | Owner decision: should the daily check add, or replace only its own earlier record? The day notice (7b) warns in the meantime. |
