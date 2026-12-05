# Data source and duplication map (Phase 1)

Status: **Verified** for the rows marked *verified* (read in the code on `main` at 2815de5, 3 December 2026). Rows marked *to confirm* name where to look; they are not yet claims. Builds on [docs/DATA_FLOW_AUDIT.md](../DATA_FLOW_AUDIT.md) (November 2026), which already moved bird counts onto one ledger; this map checks what still bypasses it.

Classification codes from directive §10: **OBS** manually observed · **KNOWN** already known elsewhere · **REP** entered repeatedly · **MULTI** stored in several places · **DUP** calculated independently in several places · **STALE** derived from a cached value · **DISC** re-entered because modules are not connected · **FORM** undocumented/incorrect formula · **UNV** shown as verified despite gaps · **INTEG** from an integration.

## Authoritative sources

| Quantity | Authoritative source | Recorded in (OBS) | Consumers (verified) | Findings | Codes | Strategy |
|---|---|---|---|---|---|---|
| Farm identity | `Farm`, session farm via `runAsFarm` | farm setup / settings | every route | single source | – | keep |
| Flock identity | `Batch` | `/batches` create/edit | all flock screens | single source | – | keep |
| **Live population** | `lib/flock-ledger.ts loadFlockLedger` → `lib/farm-engine.mjs birdBalance` (events: MortalityEvent, SlaughterEvent, BirdMovement, lineage, farm transfers; head counts as observations) | mortality, daily check, slaughter, movements, head counts | 20 modules import the flock ledger (batches, bird-movements, daily-flock-check, flock-ledger, mortality, slaughter routes; analytics, data-sharing, farm-briefing, farm-data, feed-ledger, flock-cycle, flock-insights, ledger-gaps, operations, oriya, poultry-performance, record-void, slaughter-intelligence, vision-reports) | *verified*: **the dashboard total** (`lib/operations.ts dashboardData`, lines 61–84) and `/api/batches` list, `/api/mortality`, `/api/weights`, `lib/poultry-performance.ts` and `lib/vision-context.ts` still use the older `reconcileLiveBirdsFromSnapshot` / `calculateLiveBirdsAtDate` (latest `BirdCount` row + events after it, clamped at 0). The latest `BirdCount` may be a "Calculated after…" projection, which the ledger itself never trusts; agreement depends on projections being rebuilt after every correction. | DUP, STALE | Phase 2: route every live-bird read through the ledger (KI-01) |
| Bird movements | `BirdMovement` (ADDITION, TRANSFER, live sale, household, …), voided not deleted | `/api/bird-movements`, sales, household | ledger | single write path per kind | – | keep |
| Mortality / culls / missing | `MortalityEvent.kind` (DIED, CULLED, MISSING), corrections in place with `AuditLog` | `/api/mortality`, `/api/daily-flock-check` | ledger, flock cycles, briefing, alerts | two entry points, same table and checks; both retry-safe (`submissionId`) | – | keep both entry points on one service (Phase 7 universal form) |
| Housing assignment | `Batch.placementHouse` + transfer events; pen config in `Setting`/pen config | flock create/edit, transfers | ledger house split, pen assessment | house split is only as good as the house named on each event (ledger warns) | – | keep; occupancy from the ledger (directive §42) |
| Feed purchases | `FeedPurchase` (bags × bag weight, unit cost) | `/finances` feed form → `/api/feed` | feed ledger, flock cycle costs, procurement | purchase recorded once; not also written as an `Expense` by `/api/feed` (verified: only `feedPurchase.create`) | – | keep |
| **Feed in store** | `lib/feed-ledger.ts feedStore` (bought − issued + returned) | – (derived) | flock-numbers component, farm briefing, flock insights, analytics | *verified*: `/api/procurement` computes its own `feedOnHandKg = max(0, purchased − used)` without returns; the AgriData feed-stock report (`lib/ledger-gaps.ts`) reconciles against physical counts separately. | DUP | Phase 2: procurement reads `feedStore` (KI-02) |
| Feed issued / eaten | `FeedUsage` (issued, leftover, spillage, returned) | daily check, feed usage form | feed ledger, flock days, FCR | eaten is only claimed when leftovers were weighed | – | keep |
| Feed stock by location (house) | **not modelled** | – | – | issue to a house leaves the store; house-level feed stock does not exist, so directive scenario §63 (farm total unchanged after an issue) cannot be shown | gap | Phase 4 decision (KI-03) |
| Egg production | `EggCollection` (+ grades, broken, household, hatching) | `/layers` | layer page, layer performance, dashboard, inventory (egg lots) | collection creates the egg stock lot in the same transaction (`lib/inventory-ledger.ts`) | – | keep |
| Egg grading / packing | `EggCollectionGrade`, `EggPackRun` / `EggPackInput` over inventory lots (FIFO) | `/layers`, `/layers/packing` | inventory, sales | packing moves loose to packed without creating eggs | – | keep |
| Harvest / processing | `SlaughterEvent`; `ProcessingOutput`; slaughter with a store creates the whole-bird lot once | `/operations` slaughter + processing pack | ledger, inventory, waste summary, flock cycles | duplicate whole-bird output refused | – | keep; move panels to Production |
| Stock movements | `InventoryMovement` via `lib/inventory-ledger.ts recordInventoryMovement` | egg collections, packs, household, processing, sales, slaughter, AURA confirm, inventory | inventory page, ledger gaps, withdrawal | 10 importers, one writer | – | keep |
| Sales / orders | `Sale` + `SaleItem` (live birds vs stock lines), AURA orders | `/finances`, `/api/integrations/aura/orders/confirm` | finances, flock cycle revenue, inventory | live-bird sale lines flow into the ledger; stock lines reduce inventory | – | keep |
| Household use | `HouseholdConsumption` (live birds or product) | `/finances` | ledger, inventory, flock cycles | not revenue | – | keep |
| Expenses | `Expense` (+ `RecurringExpense`, allocation method), `TransportationExpense`, bedding | `/finances` | flock cycles (`allocateShared`), finances | *to confirm*: whether any route writes an expense for feed already in `FeedPurchase` | – | check in Phase 2 |
| Payments | `Sale.paymentStatus`/method | `/finances` | finances | *to confirm* | – | – |
| Suppliers | `Supplier`, `FeedProductSupplier` | `/suppliers`, supplier picker in forms | feed, expenses | picker reuses the directory (no retyping) | – | keep |
| Health cases / treatments / tests | `HealthCase`, `HealthCaseEvent`, `Treatment`, `DiagnosticTest`, `HealthObservation` | `/health*`, Farm Vision proposals | withdrawal checks, alerts | AI findings stay proposals until confirmed (`VisionFinding`) | – | keep |
| Withdrawal status | `lib/withdrawal.ts`, `lib/layer-withdrawal.ts` from `Treatment` | – (derived) | slaughter, egg collection, sales | *verified* derived, not stored | – | keep |
| Sensor / environment | `ThermometerReading`, device gateways, `WaterReading`, `WeatherSnapshot` | integrations, daily check (water) | heat watch, flock insights, alerts, Oriya | readings carry timestamps; gaps are not filled | INTEG | keep |
| Production performance | `FlockDayFact` (rebuilt by `lib/analytics.ts`), engine functions | – (derived) | performance, studio, flock cycles | materialised and rebuildable (`FLOCK_DAY_VERSION`) | STALE (by design, rebuildable) | keep; document invalidation |
| Financial performance | `lib/flock-cycle.ts` from expenses, purchases, sales, allocation | – (derived) | performance, flock cycles | one implementation | – | keep |

## Duplicate calculations (verified)

| Metric | Registered implementation | Second implementation | Effect today | Plan |
|---|---|---|---|---|
| Live birds | `birdBalance` via `loadFlockLedger` | `reconcileLiveBirdsFromSnapshot`, `calculateLiveBirdsAtDate` (`lib/poultry-metrics.mjs`) | can disagree when a projection row is stale; clamps negatives to 0 instead of refusing | Phase 2 (KI-01) |
| Feed on hand | `feedStore` (`lib/feed-ledger.ts`) + `feedOnHand` | – | Phase 2b: `/api/procurement` reads the ledger; a store below zero is shown as not known, with the reason. |
| Live birds | `birdBalance` via `loadFlockLedger` | `reconcileLiveBirdsFromSnapshot`, `calculateLiveBirdsAtDate` (`lib/poultry-metrics.mjs`) | can disagree when a projection row is stale; clamps negatives to 0 instead of refusing | **Fixed** in 2a and 2a-2: no app code calls the snapshot path now (KI-01) |
| Feed on hand | `feedStore` (`lib/feed-ledger.ts`) | `/api/procurement` inline | ignores returned feed; procurement can over-order after returns | Phase 2 (KI-02) |
| Hen-day % | `henDayProduction` (`lib/farm-engine.mjs`) | `calculateHenDayProduction` (`lib/poultry-metrics.mjs`) | same ratio; rounding differs (2 dp vs unrounded, `toFixed(1)` on the page) | Phase 3 |
| Interval FCR | `feedConversion` | `calculateIntervalFcr` | same weight-gain definition; one supports a losses term and rounds | Phase 3 |
| Livability | `livabilityPercent` (`lib/flock-math.mjs`, new) | – (the inline copy in `lib/flock-cycle.ts` was replaced on this branch) | none | Done, pending CI |
| Stocking density | inline in `lib/pen-layout-rules.mjs` | – | single, but not reusable | Phase 3: extract |
| Layer period indicators | inline in `app/api/layers/performance/route.ts` | – | single, untested as pure functions | Phase 3: extract and test |

## Repeated entry (to audit field by field in Phase 7)

Already eliminated (per DATA_FLOW_AUDIT, spot-checked): laying hens prefilled on egg collection from the ledger; litres filled from water readings; feed usage written from the daily check; slaughter creates stock once. To check per form in Phase 7: flock and house re-selection across consecutive forms, feed type re-entry between purchase and usage, supplier details on expenses.
