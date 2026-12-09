# Flockence projection engine: stage 0 design

Status: **design only, for review.** It was written from `main` at `79588ef` on 8 December 2026. Nothing in the application, the schema or any database has been changed. Every table below is a proposal. A schema change needs owner approval and a reviewed SQL plan (KI-07, D-01).

**What the engine is.** Flockence would look at a flock's actual birds, house, feed, water and history, then forecast:

- feed
- water
- growth
- and later, risk, litter and processing

**Rule 1: every projection is explainable.** It shows:

- where its baseline came from
- which farm conditions changed it
- what was assumed
- how far it can be trusted

**Rule 2: a forecast is never a record.** Predictions never create or change mortality, feed, stock, sales or money. This is already directive §26 ([DIRECTIVE.md](../flockence-modernization/DIRECTIVE.md), lines 830-857).

Related documents:

- [docs/data-foundation/DATA_INVENTORY.md](../data-foundation/DATA_INVENTORY.md) (PR #180) lists the data-quality gaps that limit every model below. §8 maps them.
- [REFERENCE_VALUES.md](../flockence-modernization/REFERENCE_VALUES.md) records which published values have been checked.
- [FORMULA_REGISTRY.md](../flockence-modernization/FORMULA_REGISTRY.md) and `lib/formula-registry.mjs` hold the calculations the engine reuses.

**Figures in this document.** Some come from published guides.

- "**Checked**" means the value is recorded as checked in REFERENCE_VALUES.md, with its edition and page.
- "**To verify**" means the figure was supplied in the owner's brief, but no one has read it in the source yet. It must not go into code until it has been checked.
- The owner gave that OK on 8 December 2026. What was checked that day is in [REFERENCE_VALUES.md](../flockence-modernization/REFERENCE_VALUES.md), "Checked for the projection engine".

**Owner decisions, 8 December 2026** (answers to the questions this document first asked):

1. **Guides:** download them. Ross 308 AP 2022 and Ross 308 2022 are now checked. The Ross 2025 handbook was read again for water and weighing. Cobb and CIMH are still open (§2.2).
2. **Breed is usually not known.** Most farmers here do not know the breed, and some who do will not want to enter it. The field stays, optional, with "Not known" as a normal answer. §2.1 says how projections work without it.
3. **Library and projection tables:** approved in principle. A SQL plan still comes before any change.
4. **Calibration settings:** left to this design. They are set in §5.2, together with the data a flock needs before it counts.
5. **Ranges:** 80 %, and no range at all until the model has been validated. Approved.
6. **Wastage:** set by the farmer, never assumed. Approved. The farmer must be told about this and the other things that make projections better, by email and WhatsApp when the farm is set up. That is the farmer setup guide, a separate PR.

---

## 1. What already exists and will be reused

| Piece | Where | Use in the engine |
|---|---|---|
| Living birds on each day | `lib/farm-engine.mjs:62` `birdBalance`, `:160` `dailyPopulation`; `lib/flock-ledger.ts` `loadFlockLedger` | The population term `N` in every model. Never birds placed. |
| Feed put out, left, spilt and returned; eaten only when leftover is weighed | `lib/feed-ledger.ts` (`feedStore`, `flockFeed`), `farm-engine.mjs:503` `feederConsumption`, `:530` `feederStock` | The three feed measures (§4.1) and the actual outcome for scoring |
| Feed units to kg | `farm-engine.mjs:675` `feedToKg` | Converts planned purchases into bags |
| Water from meter and tank readings | `farm-engine.mjs:322` `meterUsage`, `:553` `tankUsage` | The actual outcome for water |
| Heat: +6.5 % water per °C above 21 °C (**checked**, Ross 2025 p. 56) | `lib/heat-stress.mjs:13-14` `WATER_RISE_PER_C`, `:23-27` `extraWaterPercent` | The water heat adjustment (§4.2) |
| Live weights above 3 kg not recommended in open-sided houses without control (**checked**, Ross 2025 p. 98) | `lib/heat-stress.mjs:16-17` | A limit on target weights in projections |
| Growth forecast from the flock's own weighings, with a 95 % range and a method block (§26) | `farm-engine.mjs:607-660` `growthForecast` (`growth-fit-1`), called by `lib/flock-insights.ts:22` | Today's level-3-only growth method. The comparison baseline for §4.3. |
| Backtests against simple baselines | `lib/forecast-backtest.mjs` (growth), `lib/feed-backtest.mjs` (feed), `scripts/backtest-growth.mjs`, `scripts/backtest-feed.mjs` (`MIN_CASES = 20`) | The validation harness for §7 |
| Feed-buying forecast: last 7 days ÷ 7 × days ahead, "a day with no feed record counts as no feed" | `app/api/procurement/route.ts:47,54,117` | The baseline the feed model must beat |
| Reference guidance (Cobb, Thomas) with citations | `lib/reference-library.mjs` | Its sources move into the reference library (§2). Its `NOT_HELD` list (line 18) says Ross is not held, which is out of date (REFERENCE_VALUES.md). |
| Pen size, housing mode, feeders, drinkers, fans, tank | `app/api/pen-config/route.ts:9-27`, stored in `Setting` as `PENCFG::<userId>::<id>` (`:5-6,30-31`) | The house profile. **It is stored per user, not per farm**, and missing numbers become 0 (§3, §8). |
| What-if calculator | `lib/scenarios.ts:3-10` (`calculateScenario`, inputs in lb and bags typed by hand) | To be replaced by scenario projections (§5.3) |

---

## 2. Reference library

Today, reference values are constants written into the code. Examples:

- `BROILER_TARGET_C` (`lib/farm-engine.mjs:573`)
- the stocking ceilings in `lib/pen-layout-rules.mjs` and `lib/house-advisor.ts`, which exist in two copies (KI-06)
- `COBB_AGE_TEMP` and `THOMAS_TEMP` (`lib/reference-library.mjs:22-27`)
- `WATER_RISE_PER_C` (`lib/heat-stress.mjs:13`)

The library makes each of these a dated, cited, versioned record. Code reads the record, not a literal. The values do not change when they move.

### 2.1 Proposed tables (not applied)

```prisma
/// A published or derived source. Server-wide; written only by the platform admin.
model ReferenceSource {
  id            String   @id @default(cuid())
  publisher     String   // Aviagen, Cobb-Vantress, CIMH, a journal...
  title         String
  edition       String   // "2025", "2022 female", DOI for a paper
  publishedOn   DateTime?
  url           String?
  /// MANUFACTURER_OBJECTIVE | GOVERNMENT_GUIDANCE | PEER_REVIEWED | MEASURED_COMMERCIAL | FLOCKENCE_DERIVED
  evidenceClass String
  /// What the source says it applies to and what it assumes ("good management, suitable nutrition...").
  scope         String
  limitations   String?
  /// DRAFT (entered, not checked) | CHECKED (read against the source by a named person) | RETIRED
  status        String   @default("DRAFT")
  checkedBy     String?
  checkedAt     DateTime?
  curves        ReferenceCurve[]
  constants     ReferenceConstant[]
}

/// One curve for one genetic line and sex: body weight, daily intake, cumulative intake, FCR, house temperature...
model ReferenceCurve {
  id           String  @id @default(cuid())
  sourceId     String
  metric       String  // BODY_WEIGHT_G | DAILY_FEED_G | CUM_FEED_G | CUM_FCR | TARGET_TEMP_C ...
  unit         String  // g, g/bird/day, ratio, °C
  /// What the curve is keyed by: AGE_DAYS or BODY_WEIGHT_G (Ross 2025 Table 2.4 is keyed by weight, not age).
  keyedBy      String
  geneticLine  String  // controlled code, e.g. ROSS_308_AP; never "any broiler"
  sex          String  // MALE | FEMALE | AS_HATCHED
  /// PER_LIVING_BIRD or PER_BIRD_PLACED; whether FCR includes mortality. Must be copied from the source.
  basis        String
  conditions   String? // temperature, RH, house type the table assumes
  version      Int
  pageOrTable  String  // "Table 2.4, p. 27"
  points       ReferenceCurvePoint[]
  @@unique([sourceId, metric, geneticLine, sex, version])
}

model ReferenceCurvePoint {
  curveId String
  key     Decimal @db.Decimal(10,3)  // age in days or body weight in g
  value   Decimal @db.Decimal(14,4)
  @@id([curveId, key])
}

/// A single coefficient or limit: 6.5 % water per °C above 21 °C, 30 kg/m², 12 birds per nipple...
model ReferenceConstant {
  id           String  @id @default(cuid())
  key          String  // WATER_RISE_PCT_PER_C, STOCKING_MAX_KG_M2.CONTROLLED ...
  value        Decimal @db.Decimal(14,4)
  unit         String
  sourceId     String
  pageOrTable  String
  /// A Flockence decision that differs from the source on purpose (e.g. D-16, 90 birds per bell drinker).
  ownerDecision String?
  validFrom    DateTime
  supersededBy String?
  @@unique([key, validFrom])
}
```

**Library rules:**

- **Never mix genetic lines.** A projection selects a curve by exact `geneticLine` and `sex`. It never uses one breed's curve as if it were another's, and never averages curves into a new stored curve.
- **When the line is not known, which is the usual case** (owner, 8 December 2026):
  - Level 1 runs **every** CHECKED curve for the sex separately, for each day. Today that means Ross 308 and Ross 308 AP; Cobb 500 follows once it is checked.
  - The projection shows the **span** between the lowest and the highest of those curves, with the midpoint as the central figure. Every curve used is named in the input snapshot.
  - It is labelled "breed not known: the span of the commercial broiler lines Flockence holds". Its confidence is `LIMITED`.
  - The span is shown as it is. It is not the validated 80 % range of §7, and it is never presented as one.
  - Once the flock has 2 or more weighings, Flockence names the held curve the weighings sit closest to, as "closest held curve, from your weighings". It **never records that as the flock's breed**, and the farmer can ignore it.
  - Level 3 (§5.2) then learns the farm's own factor against that span midpoint. A farm that never knows its breed still gets projections calibrated to its own flocks.
- **When the line is known but not held** (for example Hubbard or a local cross): the same span applies, and the screen says the line is not in the library yet.
- **When the sex is not known:** use the as-hatched curve.
- **Copy the curve's basis.** Some intake figures are per living bird, and some FCR figures exclude mortality, so `basis` is required. Figures with different bases are never compared (owner's brief §F).
- **Only CHECKED values drive projections.** A DRAFT curve can be shown to an admin, but cannot feed a farm projection.
- **Every projection names its source and version** (`referenceCurveId` and `version` in §5.1). A new edition is a new version. Old projections keep pointing at the version they used.

### 2.2 Library content, first entries

| Entry | Status | Notes |
|---|---|---|
| Ross Broiler Management Handbook 2025: house temperature by body weight (Table 2.4, p. 27); RH correction (Table 2.5, p. 29); water +6.5 %/°C above 21 °C (p. 56); stocking in hot climates (p. 98); nipple, bell and feeder ratios (Tables 5.4, 5.6, 5.8) | **Checked** (REFERENCE_VALUES.md) | Move from code into constants and curves. Keep D-16 (90 birds per bell) as an `ownerDecision`. |
| Ross 308 AP performance objectives 2022: as-hatched, male and female, day 0 to 56, metric tables (body weight, daily gain, daily intake, cumulative intake, FCR) | **Checked 8 December 2026.** The brief's day-42 female figures match exactly: 2,856 g, 193 g a day, 4,369 g cumulative, FCR 1.530. | First curve set. Footnotes copied into `basis`: feed is per living bird; FCR includes the weight at placement and does not account for mortality; body weight is on-farm weight, with feed in the gut. |
| Ross 308 / 308 FF performance objectives 2022, the same three tables | **Checked 8 December 2026** | A second held line, for the span in §2.1 |
| Water-to-feed ratio at 21 °C | **Checked 8 December 2026:** Ross 2025 p. 56 gives **1.6-1.8** litres per kg, **with no split by drinker type**. The brief's split (bell 1.8, nipple with cup 1.7, without cup 1.6) is **not in the 2025 edition**. | The model uses 1.7 as the central ratio and 1.6-1.8 as the reference band (§4.2). A split by drinker type needs another source. |
| Weighing sample: at least 100 birds or 1 % of the house, whichever is larger, at least weekly | **Checked 8 December 2026,** Ross 2025 p. 36 and the weekly weighing steps | Sets when a weighing counts as representative (§5.2) and goes into the setup guide |
| Cobb 500 performance and broiler guide | **Not reached.** cobb-vantress.com dropped every connection from this machine on 8 December 2026. The edition is still unsettled: 2020 or 2021 (KI-06). | The owner can download it in a browser and add it to the repository's reference notes. Until then it is not a held line. |
| CIMH 1991-2020 climatologies, Barbados | **Partly checked.** The CIMH Caribbean climatology pages publish the 1991-2020 Barbados normals only as charts (CIMH and GAIA stations: rainfall, mean, maximum and minimum temperature), with no data file. They may be shared "on the condition that the source is clearly cited". Commercial use is not addressed, and non-CariCOF access goes through CIMH (rcc@cimh.edu.bb). | Ask CIMH by email before use. The owner sends it; Flockence does not. Until then the fallback in §4.2 stops at weather observations and forecasts. |
| Feed-intake equations from the literature (for example from bird weight, gain and dietary energy and amino acids) | **To verify**, with population, weight range and sex | A candidate level-2 method only. It must beat level 1 on Flockence flocks (§7) before use. |
| Hy-Line layer guides | Not held (KI-17) | Layers stay out of scope until they are held. |

---

## 3. Flock and house profile

The fields below are what a projection needs. "Exists" means a column or setting holds it today. "Quality" points at the inventory finding that limits it.

| Profile area | Field needed | Exists today | Quality issue | Proposal |
|---|---|---|---|---|
| Genetics | genetic line | `Batch.breed`, `Batch.strain`: free text (`prisma/schema.prisma:406-407`) | Not a controlled term (inventory §5, fix 7) | `Batch.geneticLine`, **optional**: a code from the library list, "Not known" (the expected answer for most farms, owner 8 December 2026), or "other: text". No projection needs it (§2.1). |
| | sex | `Batch.sex`: free text, upper-cased (`app/api/batches/route.ts:96`) | Same | `MALE`, `FEMALE`, `AS_HATCHED`, or `MIXED` with `femalePercent` |
| Population | birds placed; living birds per day | `Batch.initialChicks`; ledger | Set-up edits leave no history (inventory fix 8) | Keep the ledger. Add the history. |
| | placement age | `hatchDate`, `purchaseDate`, `lifecycleDateSource` | – | Keep |
| Chick quality | placement weight; condition | `placementQuality`, `placementNotes` free text | No numbers | `placementAvgWeightG` (nullable), `chickCondition` code |
| | hatchery; source lot | `hatchery`, `sourceLot` free text; `supplierId` | Three ways of naming the source (inventory §5) | Link to `Supplier`, category CHICKS |
| Target | slaughter age; target weight | `targetSlaughterAgeDays` (default 42), `targetLiveWeightKg` | The default 42 is not chosen by the farm (inventory §4) | Nullable, or marked as default |
| House | floor area; housing mode; ventilation | pen config: `lengthM`, `widthM`, `housingMode` (`pen-config/route.ts:12-14`) | **Stored per user in `Setting`**, so two people on one farm can describe the same pen differently. A missing size becomes 0. | A typed `House` table per farm (inventory fix 11). Null when not given. |
| | ventilation equipment | `fans`, `fanCapacityM3H`, `housingMode` | Same | `ventilation` code: NATURAL, FAN_ASSISTED, TUNNEL, plus `cooling` (NONE, FOGGERS, PADS) |
| Feeding equipment | feeder type and count | `feederPans`, `feederPanDiameterCm` (default **33**), `chainFeederMeters` | A defaulted diameter | Keep in `House`, null when unknown |
| Drinking equipment | drinker type and count | `nipples`, `bellDrinkers` | Cups vs no cups is not recorded, but the water ratio depends on it (§2.2) | `drinkerType`: BELL, NIPPLE_CUP, NIPPLE_NO_CUP, with counts |
| Feed | product, stage, form, composition | `FeedProduct` brand, name, `defaultBagKg` (`schema.prisma:1272-1291`); usage often has no `feedProductId` | No stage, form or nutrients. Feed type is free text (inventory fix 6). | On `FeedProduct`, all nullable with a source: `stage` (PRE_STARTER, STARTER, GROWER, FINISHER, WITHDRAWAL), `form` (MASH, CRUMBLE, PELLET), `meKcalPerKg`, `crudeProteinPct`, `digLysinePct`, `calciumPct`, `availPPct`, `compositionSource` (LABEL, SUPPLIER_SHEET, LAB) |
| Water | source; meter; quality; treatment | `WaterReading.source` name; `waterTankLitres` | Meter names are free text (PR #179 water points is open) | Take water points from PR #179 when merged |
| Environment | house temperature and RH | `ThermometerReading`, `DailyFlockCheck.temperatureC`/`humidityPercent` | Heat signs default to false (inventory §4) | Keep. Mark "not checked" separately. |
| | location | none per farm | – | `Farm.latitude`/`longitude` (or parish), for weather and CIMH |
| Management | lighting programme; litter type; practices | none | – | Later. Not needed for the first two models. |

**Size of the farm is not an input in itself.** Projections are calculated per house from that house's birds and conditions, then summed. 10,000 birds in five houses are five projections, not one figure multiplied up.

---

## 4. First models

Each model:

- states its version
- is pure: no database and no clock, like `farm-engine.mjs`
- returns a `status` from the existing vocabulary (`CALCULATED`, `FORECAST`, `MISSING`, `UNVERIFIED`)
- returns the §26 method block (inputs, assumptions, sufficiency, limitations), as `growthForecast` already does

### 4.1 Daily feed (model `feed-demand-1`)

**Demand.** For day `t` and bird group `s` (sex, or the whole flock when as-hatched):

```
F_t = Σ_s  N_{s,t} × I_{s,t} / 1000         kg per day
```

**`N_{s,t}`, living birds:**

- Up to today: `dailyPopulation` (`farm-engine.mjs:160`).
- After today: start from today's ledger count and subtract planned slaughter dates and planned transfers.
- Future losses are an assumption, and it is stated. Level 1 assumes **no further losses**. Level 3 may use the farm's own daily loss rate from completed flocks (§5.2). Both are shown on the projection.
- **Never `initialChicks` × the cumulative intake figure.**

**`I_{s,t}`, intake per bird, grams per day:**

- **Level 1:** the reference `DAILY_FEED_G` curve for the line and sex, read at the bird's age.
- **Level 2, a candidate only.** When weighings show the flock ahead of or behind the reference weight, read the intake curve at the age where the reference reaches the flock's actual weight. This is a "growth-curve comparison" in §26's words.
  - Its value is unproven. It ships only if it beats level 1 in the backtest (§7).
  - **No temperature effect on feed intake is applied** until a checked, source-backed coefficient exists. The projection says "temperature effect on feed not modelled".
- **Level 3:** a farm factor on level 2, shrunk toward 1 (§5.2).

**Three feed measures are kept apart in the output.** The data comes from `lib/feed-ledger.ts`:

| Measure | Meaning | Source |
|---|---|---|
| Supplied | feed delivered to the farm | `FeedPurchase` (+ `FarmTransfer` FEED) |
| Issued, or disappeared | put out to the feeders, net of feed taken back | `FeedUsage.quantityKg − returnedKg` |
| Eaten | issued − weighed leftover − spillage | `feederConsumption`, only on days with a weighed leftover |

**What is forecast:**

- The model forecasts **eaten**: that is the biology.
- The **purchase quantity** is worked out from it:
  `need to buy = Σ F_t over the horizon + wastage allowance − feed on hand`, shown in bags with `feedToKg`.
- The **wastage allowance** is the farm's measured spillage share when leftovers and spillage are weighed. Otherwise it is an allowance the farmer sets. It is **never assumed**, and it is shown on its own line. With no allowance set, the line reads "no wastage allowance set", with a link to set one. The setup guide explains this to the farmer.
- **Feed on hand** must start from the latest `FeedStockCount`. Today `feedStore` assumes an empty opening (inventory §2, fix 9). Until that fix lands, the purchase figure says "on hand counts only feed bought through Flockence".

**How it is scored.** Against **issued** feed (net of returns) when leftovers were not weighed, because that is what is recorded. Against eaten feed only on weighed days. The projection record says which (`actualBasis`, §5.1).

### 4.2 Daily water (model `water-demand-1`)

```
W_t = F_t × r(drinker) × (1 + 0.065 × max(0, T_t − 21))      litres per day
```

- **`r`:** the water-to-feed ratio at 21 °C. Ross 2025 p. 56 gives 1.6-1.8 litres per kg (**checked**). The central ratio is 1.7, and the reference band is 1.6 to 1.8. The 2025 edition gives no ratio by drinker type (§2.2), so the drinker type is not used for `r` until a source gives one. The farm's own water-to-feed ratio, from its meter, replaces the band at level 3.
- **Heat:** 6.5 % per °C above 21 °C (**checked**, Ross 2025 p. 56; `heat-stress.mjs:13-14`).
  - Ross also notes that long hot spells in tropical areas can double daily water use (p. 56). So the model flags any day where the heat term exceeds +100 %. It does not extrapolate the straight line past that.
- **`T_t`, house temperature**, in this order of preference:
  1. House sensor readings for that house: `ThermometerReading`, daily mean, or the time-weighted mean from `temperatureExposure`.
  2. The daily check's `temperatureC`.
  3. Local weather forecast or observation (`WeatherSnapshot`), adjusted by the house's measured offset from outside when one exists.
  4. CIMH 1991-2020 climatology for the month (§2.2).
  5. None. In that case the heat term is left out, and the projection says "temperature unknown: water at 21 °C".

  The source used is recorded per day in the input snapshot. Open-sided and controlled houses in the same parish get different results through step 1, or through the house offset.
- **Birds' drinking vs farm use.** `W_t` is the birds' demand. Metered use (`meterUsage`/`tankUsage`) also includes flushing, cleaning and leaks. `WaterReading.otherUseL` is subtracted when it is recorded. A gap between meter and demand is reported as "unexplained water". It is never folded into the birds' figure.

### 4.3 Growth (model `growth-ref-1`)

- **Level 1:** the reference `BODY_WEIGHT_G` curve for the line and sex.
- **Level 2/3, anchored:** after each weighing, scale the reference curve by the ratio of actual to reference weight at the latest weighing. Use a weighted mean of the last two or three weighings, weighted by birds weighed. Project forward on the scaled curve.
  - This uses the breed's shape, which the current `growth-fit-1` cannot. That fit uses a straight line on 3-4 weighing days, and it "falls behind broilers' speeding growth" (its own limitation note, `farm-engine.mjs:655`).
- **Comparison:** `growth-ref-1` must beat both `growth-fit-1` and the simple baseline already in `lib/forecast-backtest.mjs` on the same replayed flocks before it replaces them.
- **Outputs:** projected average weight by day, a range, and the age at target weight. With open-sided houses, a target above 3 kg is flagged (Ross 2025 p. 98).
- **Uniformity** (CV, % within ±10 %): this needs individual bird weights, which are not stored. `WeightRecord` holds averages only (inventory §2, registry `flock.weight_uniformity`). Proposal: a `WeightSample` child of `WeightRecord`, holding individual weights and the sampling method (RANDOM_CATCH, PEN_CORNERS, SCALE_PLATFORM). Until then, the projection shows no uniformity, and says that one average can hide a split flock.
- **FCR:** projected FCR is projected eaten feed ÷ projected gain, using `feedConversion` (`farm-engine.mjs:293`). It is labelled with its definition:
  - whether the weight of dead birds is in the gain
  - per living bird or per bird placed

  It is compared only with a reference FCR that has the same basis (§2.1).

### 4.4 Later models (outline only)

These come after feed, water and growth have a track record. Each needs its own design document.

- **Mortality and health risk.** A risk category with the measurements that triggered it, never a predicted number of deaths and never a diagnosis.
  - It starts from rules that already exist: water drop plus heat plus slow gain, and `unusualChange` and `compareToBaseline` (`farm-engine.mjs:208,481`).
  - It is judged by recall on real events and false alarms per flock-week, because "no problem" is right almost every day.
- **Litter and manure.** Excreta dry matter, N and P from intake × composition × retention, using **measured** litter analyses (`ManureRecord` has no composition today). Wet litter and ammonia need sampling.
- **Processing.** Yield needs the plant's carcass definition (`SlaughterEvent.dressedDefinition`; `farm-engine.mjs:371-437` already calibrates by definition).

---

## 5. Projection records, the three levels, and scenarios

### 5.1 Projection record (proposed, append-only)

```prisma
/// One forecast as it was made. Never updated except to add its outcome; a recalculation is a new row.
model Projection {
  id                 String   @id @default(cuid())
  farmId             String
  batchId            String
  houseId            String?
  metric             String   // FEED_EATEN_KG | FEED_TO_BUY_KG | WATER_L | LIVE_WEIGHT_KG | FCR ...
  unit               String
  targetDate         DateTime @db.Date   // the farm day forecast (America/Barbados; see KI-19)
  horizonDays        Int
  /// REFERENCE (level 1) | OPERATION (level 2) | FARM_CALIBRATED (level 3)
  level              String
  modelId            String   // feed-demand-1, water-demand-1, growth-ref-1
  modelVersion       String
  referenceCurveId   String?
  referenceVersion   Int?
  /// Every input as read at generation time, with its source and status (MEASURED / CALCULATED / DEFAULT / MISSING).
  inputSnapshot      Json
  inputHash          String
  /// [{ factor, effect, basis, source }] e.g. heat +19.5 % from house sensor mean 24 °C (Ross 2025 p. 56)
  adjustments        Json
  assumptions        Json     // e.g. "no further losses", "temperature effect on feed not modelled"
  central            Decimal  @db.Decimal(14,3)
  lower              Decimal? @db.Decimal(14,3)
  upper              Decimal? @db.Decimal(14,3)
  intervalLevel      Decimal? @db.Decimal(4,3)   // 0.800 = 80 % interval, from validation (§7), never invented
  /// ENOUGH | LIMITED | INSUFFICIENT, from the data sufficiency rules of the model
  confidence         String
  generatedAt        DateTime @default(now())
  /// SYSTEM_DAILY | USER_REQUEST | NEW_OBSERVATION (which record triggered it)
  trigger            String
  triggerRecord      String?
  supersedesId       String?  // the earlier projection for the same metric and day
  scenarioId         String?  // set: a what-if; null: a projection about the real flock
  actual             Decimal? @db.Decimal(14,3)
  /// ISSUED | EATEN | METERED | WEIGHED: what the actual was measured as
  actualBasis        String?
  actualAt           DateTime?
  error              Decimal? @db.Decimal(14,3)  // actual − central
  @@index([farmId, batchId, metric, targetDate])
  @@index([modelId, modelVersion, targetDate])
}

/// A what-if: changed inputs only, never a change to a farm record.
model ProjectionScenario {
  id          String   @id @default(cuid())
  farmId      String
  batchId     String?
  name        String
  /// The inputs overridden, e.g. { birdsPlaced: 1000, slaughterAgeDays: 38, feedProductId: "...", ventilation: "FAN_ASSISTED" }
  overrides   Json
  createdByUserId String
  createdAt   DateTime @default(now())
}
```

**Record rules:**

- **Never overwrite.** A new weighing on day 14 creates new rows with `supersedesId` set. The day-7 rows stay, so the effect of the new measurement on accuracy can be measured.
- **The outcome is added once,** when the actual day is complete. The scoring job fills in `actual`, `actualBasis`, `actualAt` and `error`. Nothing else on the row changes.
- **Farm isolation.** Rows carry `farmId` under the same row security as farm records. Caches of projections are keyed by farm (performance rule, `docs/PERFORMANCE_PRINCIPLES.md`).
- **Volume.** Store one row per metric per day, for the horizon actually shown, on a trigger: a new record, or once a day. Store nothing per page view.

### 5.2 When each level is allowed

| Level | Allowed when | Shown as |
|---|---|---|
| 1. Reference | Living birds are known (the ledger adds up). With a known, held line: that line's CHECKED curve. Otherwise: the span of all held curves (§2.1). | "Ross 308 AP female objective, [edition], adjusted for your birds alive", or "breed not known: span of the lines Flockence holds" |
| 2. Operation-adjusted | Level 1 holds, **and** every adjustment used has: a CHECKED source or a backtested Flockence method; an input that was measured, not defaulted (§3 quality column); and a backtest showing it does not make the forecast worse. | Each adjustment on its own line with its effect and source |
| 3. Farm-calibrated | At least **2** completed flocks of the same line on this farm with complete records for the metric. The factor is shrunk toward 1 (below). | "Your farm's last N flocks ran X % above the objective" |

**Shrinkage.** The settings are decided here (owner, 8 December 2026: "you make that decision"). For a metric, let `k_i` be actual ÷ level-2 for each completed flock `i`. The farm factor is:

```
k_farm = exp( Σ log k_i / (n + n0) )
```

That is, the factors are pooled with `n0` imaginary flocks that sit exactly on the reference.

- With `n0 = 3`, one unusual flock moves the projection by at most a quarter of its difference.
- A flock flagged as unusual (disease, an outage, a ledger gap) is left out, with the reason recorded.
- One completed flock never sets a farm factor on its own.
- **Decided:** at least 2 completed flocks, and `n0 = 3`. With 2 flocks, the farm's own record carries 40 % of the weight. With 10 flocks, it carries 77 %.

**When a flock counts toward calibration.** It must have the data for that metric. A flock that falls short is left out of that metric, never filled in.

| Metric | The completed flock must have |
|---|---|
| All metrics | A ledger that adds up at close (`balance.ok`). The final slaughter or sale of the birds recorded. Placement count and date not edited after the flock closed (until inventory fix 8, this is judged from the audit trail where there is one). |
| Feed | A feed record on at least 90 % of the days from placement to the last bird out. Either a feed stock count at the start or the end, or every bag bought for the flock recorded as purchases. |
| Feed eaten | The above, plus weighed leftovers on at least 1 day a week |
| Growth | At least 3 weighing days, one of them in the last 7 days before slaughter. Each weighing at least 100 birds or 1 % of the house, whichever is larger (Ross 2025 p. 36). Smaller weighings are used, but marked, and they count at half weight. |
| Water | Meter or tank readings covering at least 80 % of days, and other use (flushing, cleaning) recorded when it happens |
| Any | No unusual event flagged for the flock (disease outbreak, a long power or water outage). The farmer or Flockence flags it, with a reason. |

The setup guide tells the farmer this list in plain words, so they know what to record.
**Learning across farms.** The brief's hierarchical "similar farms" step uses other farms' data. It happens **only** through an agreed AgriData programme (`SharingConsent`, `lib/publishing-rules.mjs`), on aggregated and suppressed figures. One farm's records are never read into another farm's projection directly.

### 5.3 Scenarios (what-if)

A scenario runs the same models with `overrides` and writes `Projection` rows with `scenarioId` set. It never writes a farm record, and the screen marks every figure as a scenario. Examples: 500 → 1,000 birds (house capacity checked against the stocking ceilings), another feed product, slaughter at 38 days, fan-assisted ventilation.

This replaces `lib/scenarios.ts`, whose inputs are typed by hand (bags, lb, mortality %), with inputs taken from the flock's profile.

---

## 6. Showing the working (screen)

For "How much feed for the next 7 days?", the answer shows:

- **The figure:** a central value and a range. The range is the validated **80 %** interval for that model and horizon (§7, owner decision 8 December 2026). Until validation exists, **no range is shown and the figure is marked LIMITED**. A range is never invented. The breed-unknown span of §2.1 is shown under its own label, never as this range.
- **The baseline:** the reference source and edition, the line and sex, and the age.
- **What changed it:** each adjustment with its effect, for example:
  - "birds alive 1,412, not 1,500 placed"
  - "heat +19.5 % from house sensor mean 24 °C"
  - "farm factor ×1.04 from 3 flocks"
- **What was assumed:** for example "no further losses", "temperature effect on feed not modelled", "on hand counts only feed bought through Flockence".
- **Why it changed** since the last projection: a diff of input snapshots against the superseded row.
- **Inputs it could not use**, and what to record to improve it. For example, "drinker type not set", "line not in the library".

The layout follows the owner's layout rule: inline, uniform and symmetrical, checked at phone and computer widths.

---

## 7. Validation

The harness is the existing backtest code: `lib/feed-backtest.mjs`, `lib/forecast-backtest.mjs`, the two scripts, and `MIN_CASES = 20`. It is extended per model.

- **Replay.** For every day of every completed flock, make the forecast with only the data known then. Score it against what was recorded afterwards. Score only horizons where the actual is complete. A gap in the records is never taken as zero, as the feed backtest already does.
- **Out-of-sample.** Leave-one-flock-out for farm calibration. Leave-one-farm-out (within a consented programme) for anything learned across farms.
- **Baselines every model must beat:**
  - feed: the procurement method (`procurement/route.ts:47,54`) and level 1
  - growth: `growth-fit-1` and the last-weight-plus-gain baseline in `forecast-backtest.mjs`
  - water: feed × a fixed ratio with no heat term
- **Per model and horizon (7, 14, 21 days), measure:**
  - mean absolute error, in units and in %
  - bias (mean signed error)
  - **interval coverage:** the share of actuals inside the stated range, compared with its nominal level (an 80 % range should hold about 80 % of outcomes)
- **Split by:** genetic line, sex, housing mode, drinker type, flock size band, and season. For Barbados, use dry (December-May) and wet (June-November). Confirm the season split against CIMH climatology.
- **Ship rule (§26):** a more complex method is used only if it beats the simpler one on these measures, with at least `MIN_CASES` cases. Results are stored per `modelVersion`, for example in a `ModelEvaluation` table or a versioned report under `docs/projection-engine/evaluations/`.
- **Live monitoring:** the same measures computed from `Projection.error` as outcomes arrive, so the track record builds from real use.

---

## 8. Data quality the models depend on

This maps each model input to the findings in [DATA_INVENTORY.md](../data-foundation/DATA_INVENTORY.md). The fix numbers are its §7 list.

| Input | Used by | Finding | Fix | Must land before |
|---|---|---|---|---|
| Genetic line, sex | all, curve selection | free text (inventory §5) | 7 | **Level 1 of any model** |
| Living birds per day | feed, water, FCR | ledger sound; household, processing and transport events can duplicate without a retry key (§3.2); `DailyFlockCheck.liveCount` stores the ledger figure as if counted (§4) | 2, 4 | Feed level 1 (keys); calibration (counted vs derived) |
| Feed issued (the actual) | feed scoring, calibration | keys optional on feed routes; the daily check overwrites `feedKg` while adding `FeedUsage` rows (§3.1) | 1, 2 | **Feed scoring and level 3** |
| Feed eaten | feed scoring on weighed days | leftover null when not weighed (good); feeders assumed empty before the first record (§2) | 9 | Feed eaten scoring |
| Feed on hand | purchase quantity | store figure ignores `FeedStockCount` (§2) | 9 | Purchase quantity (until then, labelled) |
| Feed product and composition | feed level 2, cost | `feedType` free text, product optional, usage copies the purchase text (§5) | 6, plus new composition fields (§3) | Feed level 2 |
| Feed cost | cost projections | `costMinor` 0 when no price is known (§4) | 5 | Cost per bird or kg projections |
| Weights | growth, FCR, feed level 2 | silent overwrite (§3.1); no who or how (§6); no individual weights | 1, 3, plus `WeightSample` (§4.3) | Growth level 3; uniformity |
| House temperature | water heat term | sensor data good; heat signs default false; UTC vs farm day (KI-19) | 5, 10 | Water level 2 (day boundary) |
| Water actual | water scoring | `DailyFlockCheck.waterLiters` stored as calculated; meter names free text; PR #179 open | 4, 7 | Water scoring |
| House size, drinkers, ventilation | density, water ratio, level 2 | pen config per user in `Setting`, missing numbers as 0 | 11 | Water level 1 (drinker type); all housing adjustments |
| Mortality history | future losses (level 3), risk | reasons free text; who and how missing | 3, 7 | Level-3 loss rate; risk models |
| Set-up history | everything per bird placed | `PUT /api/batches` has no audit (§3.1) | 8 | Calibration on past flocks |

---

## 9. Build order

Each step is its own PR, reviewed before the next. **Steps that change the schema need owner approval and a SQL plan.**

1. **Reference library tables, and moving existing constants into them.** No behaviour change: each moved value is tested to give the same result. This also merges the two copies of the stocking ceilings (KI-06).
2. **Profile:** `Batch.geneticLine` and sex as codes (fix 7), the `House` table (fix 11), feed composition fields.
3. **Data fixes that block scoring:** fixes 1, 2 and 9 from the inventory.
4. **`Projection` table and a scoring job; `feed-demand-1` at level 1** for one CHECKED line (Ross 308 AP once held), with its backtest.
5. `water-demand-1` (needs the drinker type and the verified ratios).
6. `growth-ref-1` against `growth-fit-1`; `WeightSample`.
7. Level-2 adjustments, one at a time, each with its backtest. Then level-3 calibration.
8. Scenarios on the engine, replacing `lib/scenarios.ts`.
9. Risk, litter and processing models, each with its own design.

---

## 10. Decisions and what is still open

Decided on 8 December 2026 (top of this document): guides, breed optional, tables in principle, calibration settings, 80 % ranges, and wastage set by the farmer with a setup guide.

Still open:

1. **Cobb 500:** the guide could not be fetched from here. The owner can download it in a browser.
2. **CIMH:** ask CIMH whether the 1991-2020 normals may be used in Flockence (rcc@cimh.edu.bb). The owner sends that email.
3. **A water ratio by drinker type:** needs a source other than Ross 2025.
4. **SQL plans** for the library, profile and projection tables, one PR each (§9).
