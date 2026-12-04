# Progress log

Newest entry first. Statuses: Not started · In progress · Implemented, pending verification · Verified · Blocked · Approval required. No percentages; claims point at evidence.

---

**Date and time:** 2026-12-04 (session 4, Phase 10b)
**Phase:** 10 (Production workspace, §43), broiler operations
**Task:** Name the existing broiler work in the §43 groups on Farm operations, and add each flock's harvest history
**Status:** Built; awaiting CI and review (PR stacked on #164)
**What was changed:**
- `lib/broiler-operations.mjs`: the seven §43 broiler operations (growth, harvesting & slaughter records, processing & outputs, food safety, production history, by-products, transport), each pointing at the Farm operations tab and section that already does it; `broilerHarvestHistory` totals each flock's harvests from the slaughter records.
- Farm operations: a broiler sub-navigation on the Harvest and processing, By-products and Transport tabs. A link to a section (for example `#harvest-history` or `#records-growth`) opens its tab and scrolls to it; plain tab links work as before.
- Harvest and processing: a new read-only **Harvests by flock** table: birds sent, slaughtered, condemned, dead on arrival and rejected, with recorded live and dressed weights. A harvest without a weight is counted as "not recorded", never estimated, and a harvest whose birds do not add up is flagged.
**Not changed:** no schema, API, data or transactions; the slaughter, processing, food-safety, by-product and transport forms are unchanged. No new formula: counts and recorded weights only.
**Verified:** `tests/broiler-operations.test.mjs` (5 tests); `npm test` 403/403. `npx tsc --noEmit` shows no errors in the changed files; the rest come from the borrowed local install (its Prisma client is from an older schema, and three packages are missing; KI-09). CI runs the full typecheck and build.
**Still to check:** Farm operations on flockence.com after a deploy, on a phone.
**Approval required:** merging the PR.

---

**Date and time:** 2026-12-03 (session 4, Phase 10a)
**Phase:** 10 (Production workspace, §43), layer operations
**Task:** Group the existing egg pages as the §43 layer operations, and show loose and packed egg stock
**Status:** Built; awaiting CI and review (PR stacked on #156)
**What was changed:**
- `lib/layer-operations.mjs`: the five §43 layer operations (egg collection & grading, egg packing, loose & packed stock, collection history, production indicators), each pointing at the page that already does it; `eggStockSummary` totals loose eggs by grade and packed cartons by grade and carton size.
- `components/layer-ops-nav.tsx`: one sub-navigation on Egg production, Pack eggs and Layer performance, with the current page marked.
- Pack eggs: a new **Loose and packed stock** section. Loose eggs are graded lots not yet packed; packed stock is carton lots still on hand.
- `/api/egg-packs` GET also returns `packedLots`: every carton lot on hand for the farm, not only the 100 most recent pack runs. Read-only and farm-scoped like the rest of the route.
- Egg production: the form's sub-headings now read **Egg collection** and **Egg grading**, and "Recent egg collections" is **Collection history**, with anchors the sub-navigation links to.
**Not changed:** no schema, data or transactions; collecting, grading and packing work exactly as before. Broiler operations (§43's other half) are the next slice.
**Verified:** `tests/layer-operations.test.mjs` (5 tests); `npm test` 398/398. `npx tsc --noEmit` shows no errors in the changed files; the only errors are packages missing from the borrowed local install (leaflet, @anthropic-ai/sdk, a font), as in KI-09. CI runs the full typecheck and build.
**Still to check:** the three egg pages on flockence.com after a deploy, on a phone.
**Approval required:** merging the PR.

---

**Date and time:** 2026-12-03 (session 3, Phase 4f)
**Phase:** 4f
**Task:** Live hens on egg collections read-only from the flock records (owner decision D-17, KI-15)
**Status:** Built; awaiting CI and review (PR stacked on #136)
**What was changed:**
- `lib/egg-live-hens.mjs` turns the flock ledger into the hens on a date. When the records do not add up, it gives a "not known" message saying what to fix.
- `POST /api/egg-collections` ignores any typed hen count and stores the ledger figure, which it reads again under the flock lock. It answers 409 when the records do not add up.
- Replays of offline entries still match their receipt. The fingerprint leaves out live hens, and receipts made before this change are still recognised.
- The Layers form shows the figure as text, explains how to correct it (a loss or bird count on the Flocks page), and notes when an earlier saved collection used a different number.
**Not changed:** past collections keep their stored hens until saved again. No schema change.
**Verified:** `tests/egg-live-hens.test.mjs` (4). `tests/egg-live-hens.db.mjs` runs in CI: the stored hens are 480 when the form sent 9999, a later loss changes them on re-save, and broken records are refused.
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
