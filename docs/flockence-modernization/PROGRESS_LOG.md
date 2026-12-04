# Progress log

Newest entry first. Statuses: Not started · In progress · Implemented, pending verification · Verified · Blocked · Approval required. No percentages; claims point at evidence.

---

**Date and time:** 2026-12-03 (session 3, Phase 9c)
**Phase:** 9 (Flocks & housing, §42)
**Task:** Active and past flock lists, a flock detail view, and pen equipment grouped
**Status:** Built; awaiting CI and review (PR stacked on #161)
**What was changed:**
- Flocks: **Active** and **Past** lists (tabs with counts) replace the "include completed flocks" tick box. Past flocks keep all their history.
- `components/flock-detail.tsx`: click a flock's name for its details.
  - Shown: live birds, birds placed, reserved birds and where it is (from the flock records); breed, strain, sex, hatchery, lot, placement quality, dates and chick price; the harvest plan, or the layer stage.
  - A missing value shows "Not recorded"; unknown live birds show the reason, never 0.
  - It is read-only. Its buttons hand over to the existing edit dialog, the mortality form (with the flock filled in) and the flock records.
- Houses & pens: pen setup is grouped as House and size, Feeders, Drinkers, Ventilation, Heating (brooding only), and Water storage. Every field is kept.
**Not changed:** no data, routes or schema. Deleting still needs the typed confirmation, and close and edit rules are unchanged.
**Verified:** `tests/flocks-housing-views.test.mjs` (4 tests); `npm test` 400/400; `npx tsc --noEmit` clean.
**Still to check:** Flocks and Houses & pens on flockence.com after a deploy, on a phone.
**Approval required:** merging the PR.

---

**Date and time:** 2026-12-03 (session 3, Phase 9b)
**Phase:** 9 (Flocks & housing, §42)
**Task:** Occupancy from the flock records; the capacity check stops asking for the bird count
**Status:** Built; awaiting CI and review (PR stacked on #149)
**What was changed:**
- `/api/batches` also returns each flock's birds by house, from the same flock ledger as its live birds (`birdBalance` → `houses`). It is null when the records do not add up.
- `lib/occupancy.mjs` groups those per house or pen. This is not a second population balance:
  - closed flocks are left out and empty pens stay listed;
  - houses named on flocks but not saved as pens are shown, then birds not assigned to a house;
  - a flock whose records do not add up is "not counted", never 0;
  - a head count that differs from the events is explained.
- Houses & pens has a new **Occupancy** table: birds in each house now, and which flocks they belong to.
- The **capacity check** for a saved pen now takes its live birds from the flock records. "Birds to plan for" is a separate, optional planning number, so a measurement and a plan are not mixed (§43). Quick check still takes a typed number.
- Each flock in the flock list shows where it is: its house, or the split across houses after a move.
**Not changed:** no schema, no new transactions, no change to the pens or how moves are recorded.
**Verified:** `tests/occupancy.test.mjs` (7 tests). These include a real move checked against the farm engine, the houses adding up to the flock, and records that do not add up. `npm test` 396/396; `npx tsc --noEmit` clean.
**Still to check:** Houses & pens and Flocks on flockence.com after a deploy.
**Approval required:** merging the PR.

---

**Date and time:** 2026-12-03 (session 3)
**Phase:** 2a-2 (live birds everywhere through the ledger)
**Task:** Close KI-01: the last five places that worked out live birds from the latest bird count row
**Status:** Implemented, pending verification (CI)
**What was discovered:** `/api/mortality` refused a correct loss on a flock that had birds added after placement: it checked against the birds first placed and against a possibly stale projection row. `/api/weights` had the same projection problem. Reports, the performance summary and Farm Vision showed 0 live birds when a flock's records did not add up.
**What was changed:**
- `lib/flock-ledger.ts`: `ledgerLive`, which returns the ledger's live birds from rows already loaded, or null.
- `/api/mortality` POST: checks the loss against the ledger on the entry date. It no longer uses the initial-count-only check; the after-save ledger check still refuses anything that would leave a later day below zero.
- `/api/weights` POST: the live-weight check uses the ledger on that date.
- `batchSummary` (reports), `lib/poultry-performance.ts` and `lib/vision-context.ts` use `ledgerLive`. Unknown shows as "not known (check the flock's records)", is left out of totals, and is named in `liveBirdsUnavailable`.
- Formula registry: the live-population duplicate is removed. DATA_SOURCE_MAP and KNOWN_ISSUES are updated, and KI-01 is closed.
- New `tests/live-birds-everywhere.db.mjs`, added to CI.
**Existing functionality preserved:** same routes, same validation messages; the old snapshot helpers stay in `lib/poultry-metrics.mjs` for their own tests and are no longer called by the app.
**Tests performed:** `npm test` 389 / 389, `tsc --noEmit` clean locally; DB test in CI.
**Approval required:** Yes, for merging this PR (stacked on #138).

---

**Date and time:** 2026-12-03 (session 1, Phase 2a)
**Phase:** 2a
**Task:** KI-01, first slice: dashboard and flock list live birds from the flock ledger
**Status:** Built; awaiting CI and review (PR stacked on #136)
**What was discovered:** the dashboard started from the latest `BirdCount` row, including "Calculated after" projections, and clamped negatives to 0, so it could differ from the flock page.
**What was changed:** `lib/flock-ledger.ts ledgerBalance()` is now the one calculation behind `loadFlockLedger`; `lib/operations.ts dashboardData` loads the rows in bulk (one query per table) and calls it per active flock. A flock whose records do not add up is left out of the total and named in `liveBirdsUnavailable` (shown in the dashboard's detail table) instead of being counted as zero. `/api/batches` uses the same function; a flock that does not add up returns `liveBirdCount: null` with `liveBirdCountError`, and the Flocks page shows "Check records" with the reason instead of a guessed count (previously it fell back to placed minus deaths). The layer page's hen fallback now prefers the ledger count. Closing a broiler flock now checks it is empty by the flock ledger (it used to ignore bird movements). New DB test `tests/dashboard-ledger.db.mjs`, added to CI.
**Not changed:** no schema, no data. Other KI-01 call sites stay for later slices.
**Approval required:** merging the PR.

---

**Date and time:** 2026-12-03 (session 1, end)
**Phase:** 0, 1, start of 3
**Task:** Save the directive, create tracking docs, repository-wide audit, data-source audit, first safe slice (formula registry)
**Status:** Implemented, pending verification (CI)
**What was discovered:**
- 53 pages, 156 API route files, 73 Prisma models; every API route has a session, role, signature or token guard except the 10 public sign-in/reset/invite/partner hand-off endpoints, which use link tokens.
- Bird counts already run through one ledger for most writers (Nov 2026 work), but the dashboard total, the batch list, the mortality and weights routes, performance and vision context still read live birds through the older snapshot path (KI-01).
- Procurement works out feed on hand separately and ignores returns (KI-02). House-level feed stock is not modelled, so directive §63 cannot be met yet (KI-03).
- Hen-day % and interval FCR each have two implementations (KI-04); layer period indicators and stocking density are inline (KI-05).
- Reference packages: both template archives have unverified provenance; used for principles only (D-04).
**What was changed:** docs under `docs/flockence-modernization/` (DIRECTIVE, MASTER_PLAN, PROGRESS_LOG, FEATURE_PARITY, ROUTE_MAPPING, DATA_SOURCE_MAP, FORMULA_REGISTRY, DECISIONS, TEST_RESULTS, KNOWN_ISSUES, ROLLBACK, INSTITUTIONAL_READINESS, REFERENCE_NOTES); `lib/formula-registry.mjs` (+ `.d.mts`) with 22 entries; `lib/flock-math.mjs` (+ `.d.mts`) with `livabilityPercent` and `weightUniformity`; `lib/flock-cycle.ts` uses `livabilityPercent`; `tests/formula-registry.test.mjs`.
**Files affected:** listed above.
**Existing functionality preserved:** no route, schema, stored value or screen changed. Livability is the same value for every possible ledger input.
**Duplicate entry eliminated:** none yet (audit only).
**Mathematical or data-integrity impact:** one inline livability copy replaced by the registered function; new CV/uniformity function (not yet shown anywhere); weight band checked in whole grams to avoid an edge-of-band rounding error found by the new test.
**Tests performed:** `npm test` locally.
**Tests passed:** 389 / 389 (including 10 new).
**Tests failed:** none. Typecheck and build not run locally (KI-09); CI runs them.
**Outstanding issues:** KI-01 to KI-11; baseline screenshots blocked on a test farm (KI-08).
**Next action:** Phase 2a (dashboard live birds through the ledger, DB test), then 2b, 3a, 5a, 6a as in MASTER_PLAN.
**Approval required:** Yes, for merging this PR (D-01). No other approval needed for the next slices.

---

**Date and time:** 2026-12-03 (session 1, start)
**Phase:** 0
**Task:** Start of the Flockence 2.0 programme
**Status:** In progress
**What was discovered:** directive received (80 sections); saved as DIRECTIVE.md with the vendor demo sign-in details omitted.
**What was changed:** branch `modernization/phase-0-foundation` from `main` 2815de5 in a separate worktree.
**Approval required:** No.

## Regenerating the generated sections

ROUTE_MAPPING tables come from `scripts/modernization/route-inventory.mjs` then `route-tables.mjs` (read-only). FORMULA_REGISTRY.md is a dump of `lib/formula-registry.mjs`. Rerun them after route or registry changes rather than editing the tables by hand.
