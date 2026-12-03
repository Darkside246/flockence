// Flockence formula registry (Flockence 2.0 directive §20–§25).
//
// One documented entry per agricultural metric. Each entry points at the single implementation every page must use
// (`module` + `export`). Where the same metric is still worked out a second time somewhere else, that place is listed
// under `duplicates` and stays there until it is moved onto the registered implementation (tracked in
// docs/flockence-modernization/FORMULA_REGISTRY.md). The registry describes formulas; it does not compute anything,
// and changing an entry never changes a stored record.
//
// Status words follow lib/farm-engine.mjs: RECORDED | MEASURED | CALCULATED | ESTIMATED | FORECAST | MISSING.

const ALL = Object.freeze(["BROILER", "LAYER"]);
const ANY_AGE = "any age";
const ANY_SYSTEM = "any housing system";
const ANY_BREED = "any breed or strain";

/** @type {ReadonlyArray<import("./formula-registry.d.mts").FormulaEntry>} */
export const FORMULAS = Object.freeze([
  {
    id: "flock.live_population", version: 1, name: "Live birds",
    purpose: "The one authoritative number of birds alive in a flock on a date, and how it was reached.",
    module: "lib/farm-engine.mjs", export: "birdBalance",
    inputs: [{ name: "initialBirds", unit: "birds", source: "Batch.initialChicks" }, { name: "events", unit: "birds", source: "BirdMovement, MortalityEvent (DIED, CULLED, MISSING), SlaughterEvent, Sale (live), HouseholdConsumption (live), FlockLineage, FarmTransfer" }, { name: "headCounts", unit: "birds", source: "BirdCount (observed head counts only, never 'Calculated after' projections)" }],
    output: { unit: "birds", type: "integer" },
    categories: ALL, breeds: ANY_BREED, ages: ANY_AGE, stages: "all stages", systems: ANY_SYSTEM, period: "as of an inclusive farm day",
    inclusion: "Placed + added + moved in − died − culled − slaughtered − sold live − household − moved out − missing. Transfers between houses change house totals only.",
    source: "Flockence data-flow audit (docs/DATA_FLOW_AUDIT.md); directive §14.", assumptions: "A head count is an observation; the difference from the books is reported as unaccounted, never booked as mortality.",
    validRange: "0 or more; a negative balance is refused.", missingData: "Unknown event types or non-whole quantities return ok:false.", precision: "Whole birds; no rounding.",
    validation: "Every write path checks the ledger and refuses a change that would leave a later day below zero.",
    tests: ["tests/farm-engine.test.mjs", "tests/formula-registry.test.mjs"],
    // Phase 2a/2a-2 (KI-01): every app caller now uses the ledger (loadFlockLedger / ledgerBalance / ledgerLive). The old
    // snapshot helpers in lib/poultry-metrics.mjs remain only for their own tests and are no longer called by the app.
    duplicates: [],
  },
  {
    id: "flock.bird_days", version: 1, name: "Bird-days (hen-days for layers)",
    purpose: "Exposure denominator for per-bird and hen-day metrics over a period.",
    module: "lib/farm-engine.mjs", export: "birdDays",
    inputs: [{ name: "population", unit: "birds per day", source: "dailyPopulation() from flock.live_population" }],
    output: { unit: "bird-days", type: "integer" },
    categories: ALL, breeds: ANY_BREED, ages: ANY_AGE, stages: "all stages", systems: ANY_SYSTEM, period: "each farm day in the period, inclusive",
    inclusion: "Sum of the live population on each day.", source: "Directive §22 (cumulative hen-day denominator).", assumptions: "The live figure at the end of each day stands for that day.",
    validRange: "0 or more.", missingData: "Days that fail the ledger give an empty population and 0 bird-days; callers must treat 0 as unavailable.", precision: "Whole bird-days.",
    validation: "Unit-tested against hand-worked periods.", tests: ["tests/farm-engine.test.mjs"], duplicates: [],
  },
  {
    id: "flock.livability", version: 1, name: "Livability",
    purpose: "Share of birds that joined the flock and were not lost to death, culling or going missing.",
    module: "lib/flock-math.mjs", export: "livabilityPercent",
    inputs: [{ name: "joined", unit: "birds", source: "flock ledger everInFlock (placed + added + moved in)" }, { name: "losses", unit: "birds", source: "flock ledger mortality + culls + missing" }],
    output: { unit: "%", type: "decimal" },
    categories: ALL, breeds: ANY_BREED, ages: ANY_AGE, stages: "all stages", systems: ANY_SYSTEM, period: "flock life to date",
    inclusion: "Slaughter, live sales, household use and transfers are not losses.", source: "Directive §21–§22 (EPEF convention: livability as a percentage).",
    assumptions: "Mortality % shown beside it is 100 − livability.", validRange: "0–100.", missingData: "null when losses are unknown or no birds joined.", precision: "Rounded to 2 decimals once, at the end.",
    validation: "Unit tests; same arithmetic as the previous inline formula in lib/flock-cycle.ts.", tests: ["tests/formula-registry.test.mjs"], duplicates: [],
  },
  {
    id: "flock.weight_uniformity", version: 1, name: "Body-weight CV and uniformity",
    purpose: "How even a flock's weights are, from one session of individually weighed birds.",
    module: "lib/flock-math.mjs", export: "weightUniformity",
    inputs: [{ name: "weightsKg", unit: "kg per bird", source: "individual weights from one weighing session (not yet stored per bird; WeightRecord holds averages)" }],
    output: { unit: "% (CV and share within ±10 % of the mean)", type: "decimal" },
    categories: ALL, breeds: ANY_BREED, ages: ANY_AGE, stages: "all stages", systems: ANY_SYSTEM, period: "one weighing session",
    inclusion: "Every bird weighed in the session.", source: "Directive §22: CV = SD ÷ mean × 100; sample (n − 1) definition because a weighing is a sample.",
    assumptions: "±10 % uniformity band is the common breeder-handbook convention; it is shown with its definition, not as a target.", validRange: "CV ≥ 0.", missingData: "Fewer than 2 weights: MISSING. A non-positive weight: UNVERIFIED.", precision: "Mean and SD to the gram; percentages to 2 decimals.",
    validation: "Reference example worked by hand in the test.", tests: ["tests/formula-registry.test.mjs"], duplicates: [],
  },
  {
    id: "layer.hen_day_percent", version: 1, name: "Hen-day production",
    purpose: "Eggs laid per live hen per day over a period.",
    module: "lib/farm-engine.mjs", export: "henDayProduction",
    inputs: [{ name: "eggs", unit: "eggs", source: "EggCollection.totalEggs" }, { name: "henDays", unit: "hen-days", source: "flock.bird_days over the same days" }],
    output: { unit: "%", type: "decimal" },
    categories: ["LAYER"], breeds: ANY_BREED, ages: "laying stage", stages: "LAYING (and MOLT where recorded)", systems: ANY_SYSTEM, period: "complete collection days only",
    inclusion: "A day without a collection record is left out, never counted as zero eggs.", source: "Directive §22; Hy-Line Brown Commercial Layers standards (definition of hen-day %).",
    assumptions: "Multi-day periods use the cumulative hen-day denominator, not today's hens.", validRange: "0–100 in practice; values above 100 indicate a recording error.", missingData: "MISSING when hens or eggs are unknown or hen-days is 0.", precision: "Rounded to 2 decimals at the end.",
    validation: "Unit tests.", tests: ["tests/farm-engine.test.mjs"],
    duplicates: [{ location: "lib/poultry-metrics.mjs calculateHenDayProduction", note: "Same ratio for one day, unrounded; used by app/layers/page.tsx and /api/layers/performance. Consolidate in Phase 3." }],
  },
  {
    id: "layer.saleable_eggs", version: 1, name: "Saleable eggs",
    purpose: "Eggs available to sell from a collection, after what the farmer marked as not for sale.",
    module: "lib/farm-engine.mjs", export: "classifyEggs",
    inputs: [{ name: "collected", unit: "eggs", source: "EggCollection" }, { name: "cracked, broken, dirty, floor, unsuitable, household, incubation", unit: "eggs", source: "EggCollection breakdown" }],
    output: { unit: "eggs", type: "integer" },
    categories: ["LAYER"], breeds: ANY_BREED, ages: "laying stage", stages: "LAYING", systems: ANY_SYSTEM, period: "one collection",
    inclusion: "Dirty eggs are saleable only when the farm's rule says so.", source: "Directive §16.", assumptions: "Only what the farmer recorded is classified; nothing is guessed from breed targets.",
    validRange: "0 to collected.", missingData: "A breakdown larger than the eggs collected is refused.", precision: "Whole eggs.",
    validation: "Unit tests and directive acceptance scenario §66 (950 collected, 30 rejected → 920).", tests: ["tests/farm-engine.test.mjs", "tests/formula-registry.test.mjs"], duplicates: [],
  },
  {
    id: "layer.pack_plan_fifo", version: 1, name: "Egg packing plan (oldest lots first)",
    purpose: "Which loose egg lots a carton run takes, without packing more eggs than exist.",
    module: "lib/poultry-metrics.mjs", export: "buildEggPackingPlan",
    inputs: [{ name: "packSize", unit: "eggs per pack", source: "operator" }, { name: "packCount", unit: "packs", source: "operator" }, { name: "lots", unit: "eggs", source: "InventoryItem loose egg lots" }],
    output: { unit: "eggs per source lot", type: "integer" },
    categories: ["LAYER"], breeds: ANY_BREED, ages: "laying stage", stages: "LAYING", systems: ANY_SYSTEM, period: "one packing run",
    inclusion: "Lots taken by collection date, then id.", source: "Directive §16 (packing transforms loose into packed stock).", assumptions: "Packing never creates eggs.",
    validRange: "Pack size 1–60, up to 10,000 packs.", missingData: "Refused when lots cannot cover the run.", precision: "Whole eggs.",
    validation: "Unit tests; acceptance scenario §66 (900 packed from 920 leaves 20 loose).", tests: ["tests/poultry-metrics.test.mjs", "tests/formula-registry.test.mjs"], duplicates: [],
  },
  {
    id: "layer.period_performance", version: 1, name: "Hen-housed production, egg mass and feed per dozen",
    purpose: "Layer period indicators on the layer performance page.",
    module: null, export: null, location: "app/api/layers/performance/route.ts (inline)",
    inputs: [{ name: "collections, hens housed, egg weights, feed", unit: "eggs, birds, g, kg", source: "EggCollection, Batch, FeedUsage" }],
    output: { unit: "eggs per hen housed; g per hen-day; kg feed per dozen", type: "decimal" },
    categories: ["LAYER"], breeds: ANY_BREED, ages: "laying stage", stages: "LAYING", systems: ANY_SYSTEM, period: "selected reporting window, complete days only",
    inclusion: "Days with missing collections are excluded and the flock is blanked for the window.", source: "Existing route notes; directive §16.", assumptions: "Egg mass uses averageEggWeightG samples.",
    validRange: "Non-negative.", missingData: "Blank (null) where any required day is missing.", precision: "As returned by the route.",
    validation: "Not yet unit-tested as pure functions.", tests: [], duplicates: [], consolidate: "Move into a pure module and register each indicator separately (Phase 3).",
  },
  {
    id: "feed.store_balance", version: 1, name: "Feed in store and feed eaten",
    purpose: "Feed left in the store and, where leftovers were weighed, feed actually eaten.",
    module: "lib/farm-engine.mjs", export: "feedBalance",
    inputs: [{ name: "receivedKg", unit: "kg", source: "FeedPurchase (normalised with feed.unit_to_kg)" }, { name: "issues", unit: "kg", source: "FeedUsage issued, leftover, spillage, returned" }],
    output: { unit: "kg", type: "decimal" },
    categories: ALL, breeds: ANY_BREED, ages: ANY_AGE, stages: "all stages", systems: ANY_SYSTEM, period: "to date",
    inclusion: "Store = opening + received − issued + returned. Eaten = issued − leftover − spilt − returned, only on days leftovers were weighed.",
    source: "docs/DATA_FLOW_AUDIT.md second round; directive §15.", assumptions: "Issued is not eaten. A purchase is counted once; consumption is not a second expense.",
    validRange: "Store ≥ 0.", missingData: "Eaten is MISSING when no leftover was weighed; partial weighing is CALCULATED_PARTIAL.", precision: "Summed in whole grams, returned to 3 decimals.",
    validation: "Unit tests; acceptance scenario §62 (4 × 50 kg → 200 kg; 100 kg out → 100 kg).", tests: ["tests/farm-engine.test.mjs", "tests/formula-registry.test.mjs"],
    duplicates: [{ location: "app/api/procurement/route.ts feedOnHandKg", note: "Bought − used, clamped at 0, ignores returns; can disagree with lib/feed-ledger.ts feedStore. Consolidate in Phase 2 (KNOWN_ISSUES KI-02)." }],
  },
  {
    id: "feed.unit_to_kg", version: 1, name: "Feed quantity to kilograms",
    purpose: "Convert kg, lb, bags of a stated size or a farm measure to kilograms.",
    module: "lib/farm-engine.mjs", export: "feedToKg",
    inputs: [{ name: "quantity", unit: "as entered", source: "operator" }, { name: "unit", unit: "kg | g | lb | bag | measure", source: "operator / FeedProduct / FeedMeasure" }],
    output: { unit: "kg", type: "decimal" },
    categories: ALL, breeds: ANY_BREED, ages: ANY_AGE, stages: "all stages", systems: ANY_SYSTEM, period: "n/a",
    inclusion: "Bags need their actual weight; no 50 kg default.", source: "1 lb = 0.45359237 kg exactly (international yard and pound, 1959).", assumptions: "None beyond the stated bag or measure weight.",
    validRange: "≥ 0.", missingData: "A bag or measure without its weight is refused with what to set.", precision: "Exact factors; result rounded to the gram.",
    validation: "Unit tests.", tests: ["tests/farm-engine.test.mjs"], duplicates: [],
  },
  {
    id: "feed.per_bird_day", version: 1, name: "Feed per bird per day",
    purpose: "Average feed per live bird per day.", module: "lib/farm-engine.mjs", export: "perBirdDay",
    inputs: [{ name: "totalKg", unit: "kg", source: "feed.store_balance issued or eaten" }, { name: "days", unit: "bird-days", source: "flock.bird_days" }],
    output: { unit: "kg per bird-day", type: "decimal" },
    categories: ALL, breeds: ANY_BREED, ages: ANY_AGE, stages: "all stages", systems: ANY_SYSTEM, period: "matched period for feed and bird-days",
    inclusion: "Say whether the feed figure is issued or eaten.", source: "Directive §21.", assumptions: "None.", validRange: "≥ 0.", missingData: "null when either side is missing or bird-days is 0.", precision: "5 decimals.",
    validation: "Unit tests.", tests: ["tests/farm-engine.test.mjs"], duplicates: [],
  },
  {
    id: "feed.fcr_weight_gain", version: 1, name: "Feed conversion ratio (weight-gain basis)",
    purpose: "Kilograms of feed per kilogram of live weight gained in a period.",
    module: "lib/farm-engine.mjs", export: "feedConversion",
    inputs: [{ name: "feedKg", unit: "kg", source: "feed.store_balance" }, { name: "start/end birds", unit: "birds", source: "flock.live_population" }, { name: "start/end average weight", unit: "kg", source: "WeightRecord" }, { name: "lossesKg", unit: "kg", source: "optional: weight of birds lost" }],
    output: { unit: "kg feed ÷ kg gain", type: "decimal" },
    categories: ["BROILER"], breeds: ANY_BREED, ages: ANY_AGE, stages: "growing", systems: ANY_SYSTEM, period: "between two weighings",
    inclusion: "Gain = end flock weight − start flock weight (+ weight of birds lost when supplied, which makes it mortality-adjusted). The method string says which.",
    source: "Directive §22: weight-gain, live-weight and mortality-adjusted FCR kept apart.", assumptions: "Average weights stand for the flock.", validRange: "> 0.",
    missingData: "MISSING without both weighings; UNVERIFIED when no gain is shown.", precision: "3 decimals.",
    validation: "Unit tests.", tests: ["tests/farm-engine.test.mjs"],
    duplicates: [{ location: "lib/poultry-metrics.mjs calculateIntervalFcr", note: "Same weight-gain definition without the losses term, unrounded; used by lib/operations.ts and lib/poultry-performance.ts. Consolidate in Phase 3." }],
  },
  {
    id: "feed.coverage_days", version: 1, name: "Days of feed left (forecast)",
    purpose: "How long the feed in store lasts at the recent daily use.", module: "lib/farm-engine.mjs", export: "feedCoverage",
    inputs: [{ name: "storeKg", unit: "kg", source: "feed.store_balance" }, { name: "dailyUseKg", unit: "kg/day", source: "recent recorded use" }],
    output: { unit: "days", type: "integer" },
    categories: ALL, breeds: ANY_BREED, ages: ANY_AGE, stages: "all stages", systems: ANY_SYSTEM, period: "from today",
    inclusion: "Whole days, rounded down.", source: "Directive §22 (a forecast, not a guaranteed duration).", assumptions: "Use continues at the recent rate.",
    validRange: "≥ 0.", missingData: "MISSING without store or a positive daily use.", precision: "Whole days.", validation: "Unit tests.", tests: ["tests/farm-engine.test.mjs"], duplicates: [],
  },
  {
    id: "water.to_feed_ratio", version: 1, name: "Water-to-feed ratio",
    purpose: "Litres of water per kilogram of feed on the same days.", module: "lib/farm-engine.mjs", export: "waterToFeed",
    inputs: [{ name: "waterL", unit: "L", source: "WaterReading / DailyFlockCheck" }, { name: "feedKg", unit: "kg", source: "FeedUsage" }],
    output: { unit: "L per kg", type: "decimal" },
    categories: ALL, breeds: ANY_BREED, ages: ANY_AGE, stages: "all stages", systems: ANY_SYSTEM, period: "matched days",
    inclusion: "Water disappearance, not water drunk.", source: "Directive §18.", assumptions: "Leaks and spills are inside the water figure.", validRange: "> 0.",
    missingData: "null when either side is missing or feed is not positive.", precision: "2 decimals.", validation: "Unit tests.", tests: ["tests/farm-engine.test.mjs"], duplicates: [],
  },
  {
    id: "broiler.epef", version: 1, name: "European Production Efficiency Factor",
    purpose: "Single score for a broiler cycle.", module: "lib/economics-rules.mjs", export: "epef",
    inputs: [{ name: "livabilityPercent", unit: "%", source: "flock.livability" }, { name: "liveWeightKg", unit: "kg", source: "WeightRecord / slaughter" }, { name: "ageDays", unit: "days", source: "Batch placement date" }, { name: "fcr", unit: "ratio", source: "feed.fcr_weight_gain" }],
    output: { unit: "score", type: "integer" },
    categories: ["BROILER"], breeds: ANY_BREED, ages: "end of cycle", stages: "grow-out", systems: ANY_SYSTEM, period: "flock cycle",
    inclusion: "Not calculated for layers.", source: "Directive §22: livability % × live weight kg ÷ (age days × FCR) × 100, livability as a percentage.",
    assumptions: "Livability as 0–100, not a fraction.", validRange: "Commonly 200–450.", missingData: "null if any input is missing or not positive.", precision: "Whole number.",
    validation: "Unit tests.", tests: ["tests/economics-rules.test.mjs", "tests/formula-registry.test.mjs"], duplicates: [],
  },
  {
    id: "broiler.cost_per_kg", version: 1, name: "Cost per kilogram",
    purpose: "Cash and full cost per kg of dressed (or estimated live) weight.", module: "lib/economics-rules.mjs", export: "costPerKg",
    inputs: [{ name: "cashMinor, fullMinor", unit: "minor currency units", source: "Expense allocations" }, { name: "dressedKg / liveKgEstimate", unit: "kg", source: "SlaughterEvent" }],
    output: { unit: "minor currency units per kg", type: "integer" },
    categories: ["BROILER"], breeds: ANY_BREED, ages: "end of cycle", stages: "grow-out", systems: ANY_SYSTEM, period: "flock cycle",
    inclusion: "Unpaid labour is named as missing.", source: "Existing economics rules; directive §21 cash vs economic profit.", assumptions: "Allocation policy as in finance.shared_cost_allocation.",
    validRange: "≥ 0.", missingData: "null per-kg values without a weight.", precision: "Whole minor units.", validation: "Unit tests.", tests: ["tests/economics-rules.test.mjs"], duplicates: [],
  },
  {
    id: "finance.shared_cost_allocation", version: 1, name: "Shared cost allocation",
    purpose: "Share farm-wide costs between flocks by live birds that day (or equally).", module: "lib/economics-rules.mjs", export: "allocateShared",
    inputs: [{ name: "expenses", unit: "minor currency units", source: "Expense / RecurringExpense with AllocationMethod" }, { name: "liveByFlock", unit: "birds per day", source: "flock.live_population" }],
    output: { unit: "minor currency units per flock", type: "integer" },
    categories: ALL, breeds: ANY_BREED, ages: ANY_AGE, stages: "all stages", systems: ANY_SYSTEM, period: "expense day",
    inclusion: "A cost on a day with no birds is left unallocated.", source: "Existing accounting model (no policy change).", assumptions: "Cents are distributed so totals add up exactly.",
    validRange: "≥ 0.", missingData: "Unallocated amount is returned, never dropped.", precision: "Whole minor units.", validation: "Unit tests.", tests: ["tests/economics-rules.test.mjs"], duplicates: [],
  },
  {
    id: "broiler.processing_yield", version: 1, name: "Processing yield",
    purpose: "Edible output as a share of live weight, and the unaccounted part.", module: "lib/farm-engine.mjs", export: "processingYield",
    inputs: [{ name: "liveKg", unit: "kg", source: "SlaughterEvent.liveWeightKg" }, { name: "outputs", unit: "kg", source: "ProcessingOutput" }],
    output: { unit: "%", type: "decimal" },
    categories: ["BROILER"], breeds: ANY_BREED, ages: ANY_AGE, stages: "processing", systems: ANY_SYSTEM, period: "one slaughter",
    inclusion: "Measured outputs only.", source: "Directive §17.", assumptions: "The gap is never filled with a benchmark.", validRange: "0–100.",
    missingData: "MISSING without a live weight.", precision: "2 decimals; kg to the gram.", validation: "Unit tests.", tests: ["tests/farm-engine.test.mjs"], duplicates: [],
  },
  {
    id: "broiler.growth_forecast", version: 1, name: "Weight forecast",
    purpose: "Expected live weight at an age from this flock's own weighings.", module: "lib/farm-engine.mjs", export: "growthForecast",
    inputs: [{ name: "samples", unit: "kg at age in days", source: "WeightRecord" }],
    output: { unit: "kg", type: "decimal" },
    categories: ["BROILER"], breeds: ANY_BREED, ages: "up to 21 days past the last weighing", stages: "grow-out", systems: ANY_SYSTEM, period: "forecast",
    inclusion: "Straight line with 3–4 weighing days, curve with 5+.", source: "Least-squares fit; docs/DATA_FLOW_AUDIT.md.", assumptions: "Growth continues on the fitted shape.",
    validRange: "> 0.", missingData: "MISSING with fewer than 3 weighing days.", precision: "kg to 3 decimals with a 95 % prediction range.", validation: "Unit tests; backtesting not yet done (directive §26).", tests: ["tests/farm-engine.test.mjs"], duplicates: [],
  },
  {
    id: "housing.stocking_density", version: 1, name: "Stocking density",
    purpose: "Live biomass per square metre of usable floor.", module: null, export: null, location: "lib/pen-layout-rules.mjs (inline in the pen assessment)",
    inputs: [{ name: "live birds", unit: "birds", source: "flock.live_population" }, { name: "weightKg", unit: "kg", source: "latest WeightRecord" }, { name: "area", unit: "m²", source: "pen configuration" }],
    output: { unit: "kg/m²", type: "decimal" },
    categories: ["BROILER"], breeds: ANY_BREED, ages: ANY_AGE, stages: "grow-out", systems: "ceiling depends on housing type", period: "now",
    inclusion: "Needs a recent weight.", source: "Ross Broiler Management Handbook ceilings by housing (as cited in lib/pen-layout-rules.mjs).",
    assumptions: "Handbook ceilings are recommendations, not legal limits.", validRange: "≥ 0.", missingData: "Not worked out without a weight; a note says so.", precision: "1 decimal.",
    validation: "tests/pen-layout-rules.test.mjs.", tests: ["tests/pen-layout-rules.test.mjs"], duplicates: [], consolidate: "Extract to a pure registered function (Phase 3).",
  },
  {
    id: "environment.broiler_target_temperature", version: 1, name: "Broiler house target temperature by age",
    purpose: "Whole-house target temperature for broilers at a given age.", module: "lib/farm-engine.mjs", export: "broilerTargetTemp",
    inputs: [{ name: "ageDays", unit: "days", source: "Batch placement date" }],
    output: { unit: "°C", type: "decimal" },
    categories: ["BROILER"], breeds: "Ross (handbook table); used as a reference for other broiler strains", ages: "0 days onward", stages: "grow-out", systems: "whole-house heating", period: "now",
    inclusion: "±3 °C counted as on target.", source: "Aviagen Ross Broiler Management Handbook table (30 °C at day 0 to 20 °C from day 27).",
    assumptions: "A breed objective, not a legal requirement.", validRange: "20–30 °C.", missingData: "null without a valid age.", precision: "Linear between table rows, 1 decimal.", validation: "Unit tests.", tests: ["tests/farm-engine.test.mjs"], duplicates: [],
  },
  {
    id: "stats.baseline_comparison", version: 1, name: "Change against the flock's own baseline",
    purpose: "Whether today's value is unusual for this flock.", module: "lib/farm-engine.mjs", export: "compareToBaseline",
    inputs: [{ name: "todayPercent", unit: "%", source: "metric of the day" }, { name: "recentPercents", unit: "%", source: "same metric on earlier recorded days" }],
    output: { unit: "percentage points", type: "decimal" },
    categories: ALL, breeds: ANY_BREED, ages: ANY_AGE, stages: "all stages", systems: ANY_SYSTEM, period: "recent recorded days",
    inclusion: "Median baseline; unusual at |modified z| ≥ 3.5.", source: "Iglewicz & Hoaglin modified z-score (median and MAD).", assumptions: "Says what changed, not why.",
    validRange: "n/a.", missingData: "MISSING with fewer than 5 recorded days.", precision: "2 decimals.", validation: "Unit tests.", tests: ["tests/farm-engine.test.mjs"], duplicates: [],
  },
]);

export const FORMULA_IDS = Object.freeze(FORMULAS.map((f) => f.id));

/** The registry entry for an id, or null. */
export function formulaById(id) {
  return FORMULAS.find((f) => f.id === id) ?? null;
}

/** Entries whose metric is still worked out somewhere else as well, for the consolidation backlog. */
export function formulasWithDuplicates() {
  return FORMULAS.filter((f) => f.duplicates.length > 0 || f.consolidate);
}
