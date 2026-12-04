# Formula registry

Status: **Implemented, pending verification** (unit tests pass locally; CI pending). The code registry is `lib/formula-registry.mjs`; this page mirrors it (update both together). Each entry records the fields directive §20 requires; the table shows the essentials and the full metadata is in the code. `tests/formula-registry.test.mjs` fails if an entry loses a required field, points at a missing export, cites a test file that does not exercise it, or lists a duplicate in a file that does not exist.

Rules (directive §20, §25): one implementation per metric; integer birds and eggs; kilograms summed in grams; round once at the end; unavailable is null/MISSING, never 0; versions bump when a definition changes, and older results keep their version.

| Id | v | Metric | Implementation | Output | Applies to | Missing data | Still duplicated in |
|---|---|---|---|---|---|---|---|
| `flock.live_population` | 1 | Live birds | `lib/farm-engine.mjs` `birdBalance` | birds | BROILER, LAYER | Unknown event types or non-whole quantities return ok:false. | lib/poultry-metrics.mjs calculateLiveBirdsAtDate / reconcileLiveBirdsFromSnapshot |
| `flock.bird_days` | 1 | Bird-days (hen-days for layers) | `lib/farm-engine.mjs` `birdDays` | bird-days | BROILER, LAYER | Days that fail the ledger give an empty population and 0 bird-days; callers must treat 0 as unavailable. |  |
| `flock.livability` | 1 | Livability | `lib/flock-math.mjs` `livabilityPercent` | % | BROILER, LAYER | null when losses are unknown or no birds joined. |  |
| `flock.weight_uniformity` | 1 | Body-weight CV and uniformity | `lib/flock-math.mjs` `weightUniformity` | % (CV and share within ±10 % of the mean) | BROILER, LAYER | Fewer than 2 weights: MISSING. A non-positive weight: UNVERIFIED. |  |
| `layer.hen_day_percent` | 1 | Hen-day production | `lib/farm-engine.mjs` `henDayProduction` | % | LAYER | MISSING when hens or eggs are unknown or hen-days is 0. |  |
| `layer.saleable_eggs` | 1 | Saleable eggs | `lib/farm-engine.mjs` `classifyEggs` | eggs | LAYER | A breakdown larger than the eggs collected is refused. |  |
| `layer.pack_plan_fifo` | 1 | Egg packing plan (oldest lots first) | `lib/poultry-metrics.mjs` `buildEggPackingPlan` | eggs per source lot | LAYER | Refused when lots cannot cover the run. |  |
| `layer.hen_housed_output` | 1 | Hen-housed output (eggs per 100 hens placed) | `lib/layer-metrics.mjs` `henHousedPer100` | eggs per 100 hens housed | LAYER | null without hens placed. |  |
| `layer.eggs_per_hen_housed` | 1 | Eggs per hen housed | `lib/layer-metrics.mjs` `eggsPerHenHoused` | eggs per hen housed | LAYER | null without hens placed. |  |
| `layer.egg_mass_per_hen_day` | 1 | Egg mass per hen-day | `lib/layer-metrics.mjs` `eggMassPerHenDay` | g per hen-day | LAYER | null if any day lacks a weight sample. |  |
| `layer.per_dozen_saleable` | 1 | Feed and feed cost per dozen saleable eggs | `lib/layer-metrics.mjs` `perDozenSaleable` | kg or minor units per dozen | LAYER | null without saleable eggs. |  |
| `feed.store_balance` | 1 | Feed in store and feed eaten | `lib/farm-engine.mjs` `feedBalance` | kg | BROILER, LAYER | Eaten is MISSING when no leftover was weighed; partial weighing is CALCULATED_PARTIAL. | app/api/procurement/route.ts feedOnHandKg |
| `layer.period_performance` | 1 | Hen-housed production, egg mass and feed per dozen | inline: app/api/layers/performance/route.ts (inline) | eggs per hen housed; g per hen-day; kg feed per dozen | LAYER | Blank (null) where any required day is missing. | (extract: Move into a pure module and register each indicator separately (Phase 3).) |
| `feed.store_balance` | 1 | Feed in store and feed eaten | `lib/farm-engine.mjs` `feedBalance` | kg | BROILER, LAYER | Eaten is MISSING when no leftover was weighed; partial weighing is CALCULATED_PARTIAL. |  |
| `feed.on_hand_for_buying` | 1 | Feed on hand for buying decisions | `lib/farm-engine.mjs` `feedOnHand` | kg | BROILER, LAYER | Null with a reason when below zero; reorder suggestion withheld. |  |
| `feed.house_stock` | 1 | Feed in the houses (feeders) and on the farm | `lib/farm-engine.mjs` `feederStock` | kg | BROILER, LAYER | A flock whose feeder records do not add up is named and left out of the total. |  |
| `feed.unit_to_kg` | 1 | Feed quantity to kilograms | `lib/farm-engine.mjs` `feedToKg` | kg | BROILER, LAYER | A bag or measure without its weight is refused with what to set. |  |
| `feed.per_bird_day` | 1 | Feed per bird per day | `lib/farm-engine.mjs` `perBirdDay` | kg per bird-day | BROILER, LAYER | null when either side is missing or bird-days is 0. |  |
| `feed.fcr_weight_gain` | 1 | Feed conversion ratio (weight-gain basis) | `lib/farm-engine.mjs` `feedConversion` | kg feed ÷ kg gain | BROILER | MISSING without both weighings; UNVERIFIED when no gain is shown. |  |
| `feed.coverage_days` | 1 | Days of feed left (forecast) | `lib/farm-engine.mjs` `feedCoverage` | days | BROILER, LAYER | MISSING without store or a positive daily use. |  |
| `water.to_feed_ratio` | 1 | Water-to-feed ratio | `lib/farm-engine.mjs` `waterToFeed` | L per kg | BROILER, LAYER | null when either side is missing or feed is not positive. |  |
| `broiler.epef` | 1 | European Production Efficiency Factor | `lib/economics-rules.mjs` `epef` | score | BROILER | null if any input is missing or not positive. |  |
| `broiler.cost_per_kg` | 1 | Cost per kilogram | `lib/economics-rules.mjs` `costPerKg` | minor currency units per kg | BROILER | null per-kg values without a weight. |  |
| `finance.shared_cost_allocation` | 1 | Shared cost allocation | `lib/economics-rules.mjs` `allocateShared` | minor currency units per flock | BROILER, LAYER | Unallocated amount is returned, never dropped. |  |
| `broiler.processing_yield` | 1 | Processing yield | `lib/farm-engine.mjs` `processingYield` | % | BROILER | MISSING without a live weight. |  |
| `broiler.growth_forecast` | 1 | Weight forecast | `lib/farm-engine.mjs` `growthForecast` | kg | BROILER | MISSING with fewer than 3 weighing days. |  |
| `housing.stocking_density` | 1 | Stocking density | `lib/housing-metrics.mjs` `stockingDensity` | kg/m² | BROILER | null without area, birds or weight (never 0). |  |
| `environment.broiler_target_temperature` | 1 | Broiler house target temperature by age | `lib/farm-engine.mjs` `broilerTargetTemp` | °C | BROILER | null without a valid age. |  |
| `environment.heat_extra_water` | 1 | Extra water needed in heat | `lib/heat-stress.mjs` `extraWaterPercent` | % | BROILER | null when the house temperature is not known. |  |
| `stats.baseline_comparison` | 1 | Change against the flock's own baseline | `lib/farm-engine.mjs` `compareToBaseline` | percentage points | BROILER, LAYER | MISSING with fewer than 5 recorded days. |  |

## Sources and editions

Cited sources are the ones already in the code (`lib/reference-library.mjs`, `lib/pen-layout-rules.mjs`, `lib/farm-engine.mjs`). The directive also names the Aviagen Ross Broiler Management Handbook 2025 and Hy-Line Brown Commercial Layers standards (December 2025). Their editions have **not yet been checked against the tables in the code**; until they are, every target from them is shown as a breed objective, not a farm result or a legal limit (KNOWN_ISSUES KI-06).

## Not yet registered (Phase 3)

Hen-housed production, egg mass and feed per dozen (inline today), cumulative eggs per hen housed, average daily gain, relative growth, harvest readiness, carcass yield (measured vs estimated is already split in `estimateLiveWeight`), stock valuation under the existing costing method, break-even price, cash vs economic profit (in `lib/flock-cycle.ts`), feed per dozen and per kg egg mass.
