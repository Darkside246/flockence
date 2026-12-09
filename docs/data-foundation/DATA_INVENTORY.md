# Flockence data inventory (Agricultural Data Foundation, stage 1)

Status: **read-only audit.** Read in the code on `main` at `79588ef` (merge of PR #175), 8 December 2026. Nothing in the application, the schema or any database was changed to write it. Line numbers refer to that commit.

Scope: every Prisma model, the API routes that write them, the calculations, and five risks to the data's future use for analysis: overwrites and duplicates, missing values stored as 0 or blank, free-text vocabulary, and missing source tracking. It ends with a prioritised list of fixes.

It builds on, and does not repeat, these documents:

- [docs/DATA_FLOW_AUDIT.md](../DATA_FLOW_AUDIT.md): November 2026, live birds moved onto one ledger.
- [docs/flockence-modernization/DATA_SOURCE_MAP.md](../flockence-modernization/DATA_SOURCE_MAP.md): which table is authoritative for each quantity.
- [docs/flockence-modernization/FORMULA_REGISTRY.md](../flockence-modernization/FORMULA_REGISTRY.md) and `lib/formula-registry.mjs`: one entry per metric.
- [docs/flockence-modernization/FORM_AUDIT.md](../flockence-modernization/FORM_AUDIT.md): form fields and duplicate entry between pages.
- [docs/flockence-modernization/KNOWN_ISSUES.md](../flockence-modernization/KNOWN_ISSUES.md): issue numbers KI-01 to KI-19 are cited from there.

Open draft PRs that touch the findings below. **None is merged on `main`, so none is counted as fixed here:**

- #177 (WhatsApp capture slice 1a)
- #178 (egg collection add-or-edit)
- #179 (water points)

---

## 0. How to read this

**Who supplies a value.** These codes are used in the tables below:

| Code | Meaning |
|---|---|
| **F** | Owner or manager, through a web form. |
| **W** | Any farm role including WORKER. The default for `currentUserOrRoleResponse` is OWNER, MANAGER and WORKER (`lib/current-user.ts:58-61`). |
| **O** | Offline queue on the device, synced later. The record id is derived from `offline.id` by `lib/offline-event.ts`. |
| **D** | A device: thermometer push, camera or Vision. |
| **I** | An integration or import: Aura (WhatsApp orders), Oriya, the weather provider, official statistics. |
| **S** | Calculated or defaulted by the system, never typed. |

**Required:** "yes" means the column is non-null in the schema, or the route refuses a save without it. "default *x*" means the column is non-null, but the database fills it in when the route sends nothing.

**Retry key.** Some write routes accept a client-generated `submissionId`, or an offline `offline.id`. They turn it into the record's primary key (for example `"loss:" + submissionId`). A resend then finds the existing row instead of creating a second one. Elsewhere this document calls that a *retry key*. `Sale.externalId` (`prisma/schema.prisma:852,860`) is the only retry key stored in its own column. Every other key is hidden in the `id` string, so it cannot be queried as a field.

**Correction history.** "AuditLog before/after" means the route writes an `AuditLog` row with `beforeJson` (`prisma/schema.prisma:956-969`). "Voided" means the row is moved whole into `VoidedRecord` (`prisma/schema.prisma:1375-1389`, `lib/record-void.ts`).

---

## 1. Models, fields and the routes that write them

There are 73 models in `prisma/schema.prisma`. They are grouped by area. Plumbing models get one line each: rate limiting, partner sign-in, sessions and saved dashboards.

### 1.1 Farm, people and settings

| Model (schema lines) | Important fields: meaning · unit · supplier · required | Written by |
|---|---|---|
| `Farm` (185-237) | `name` · F · yes; `currency` ISO code · F · default `"BBD"` (189) | `auth/signup`, `auth/free-signup` → `lib/free-registration.ts`, `settings` PUT (`app/api/settings/route.ts:65`), `farm-setup`; `ensureFarm` upserts (`lib/operations.ts`). `health/tests` and `health/treatments` call `farm.upsert` with the hard-coded name "Alchemy Farms" (`app/api/health/tests/route.ts:9,17`, `app/api/health/treatments/route.ts:27,41`). |
| `User` (379-393) | `role` OWNER, MANAGER, WORKER or READ_ONLY · F · default OWNER; `email` unique · F · yes | `auth/signup`, `auth/oriya/callback` (upsert), `team`, `lib/email-team-invites.ts`, `lib/team-members.ts` (delete) |
| `Setting` (908-916) | key/value text per farm. It holds configuration, and also **operational data**: pens, offline receipts (`OFFLINE_EGG_RECEIPT::…`, `OFFLINE_SALE_RECEIPT::…`), inspection photos, chick prices and layer plans. | about 30 routes and lib files, for example `pens`, `pen-config`, `chick-prices`, `planning/layers`, `egg-collections:316`, `sales` |
| `AuditLog` (956-969) | `action`, `entity`, `entityId`, `beforeJson`, `afterJson` as text · S · `userId` is optional | Written only by: `mortality` PATCH, `bird-movements` PATCH (void), `egg-collections` (withdrawal condemnation only), `health/treatments`, `slaughter` (storage override only), `team`, `vision/people`, `offline/inspections` DELETE, `lib/record-void.ts`, `lib/ledger-gaps.ts`, `lib/layer-withdrawal.ts`, `lib/vision-findings.ts`, `lib/vision-camera-pens.ts`, `lib/data-sharing.ts` |
| `RateLimitBucket` (178-183) | plumbing | `lib/rate-limit` |

### 1.2 Flocks and bird numbers

| Model | Important fields | Written by |
|---|---|---|
| `Batch` (395-461) | See below. | `batches` POST, PUT, PATCH and DELETE; `lib/farm-setup-flocks.ts`; `lib/ledger-gaps.ts` (split/merge targets); `layer-stage` (`layerStage`); `slaughter` (status); `bird-movements` (reopen); `lib/flock-ledger.ts` (close) |
| `BirdCount` (463-472) | `liveCount` birds. These are either **head counts** (W, from the daily check, `app/api/daily-flock-check/route.ts:253`) or **projections** (S, `note` "Calculated after mortality entry", `app/api/mortality/route.ts:125-132`, `daily-flock-check:189`). Only the free-text `note` tells them apart. | `mortality`, `daily-flock-check`, `slaughter`, `batches`, `lib/flock-ledger.ts` (`rebuildBirdProjections` deletes and recreates them) |
| `MortalityEvent` (474-492) | `quantity` birds · W/O · yes; `kind` DIED, CULLED or MISSING · W · default DIED (a String, not an enum); `disposal` · W · optional; `reason` free text · W · optional; `correctedAt` · S; `provenance` · S · default SELF_REPORTED | `mortality` POST and PATCH (`app/api/mortality/route.ts:109,181`), `daily-flock-check:188`, `lib/record-void.ts` (void and restore) |
| `BirdMovement` (1215-1245) | `type` String (ADDITION, TRANSFER, LIVE_SALE, HOUSEHOLD, LINEAGE_*, FARM_TRANSFER_*, SLAUGHTER_RETURN); `quantity` birds; `source` free text ("hatchery, supplier or own hatch"); `createdByUserId` · S; void fields | `bird-movements` (`app/api/bird-movements/route.ts:57-61`), `sales`, `household`, `slaughter`, `lib/ledger-gaps.ts` |
| `FlockLineage` (1394-1409) | `kind` SPLIT or MERGE; `createdByUserId`; reversal fields | `flock-lineage` → `lib/ledger-gaps.ts:153` |
| `FarmTransfer` (1414-1445) | `kind` BIRDS or FEED; `quantity` birds or kg; `unit` free String; `status`; `receivedQuantity`; `discrepancyReason`; `createdByUserId` | `farm-transfers` → `lib/ledger-gaps.ts:307,353,384` |
| `LayerStageEvent` (266-280) | `fromStage`/`toStage` enum; `date`; `reason` free text (also the system marker `INITIAL_SETUP`) | `layer-stage:101`, `batches` POST and PUT |

**`Batch` fields:**

- `initialChicks`: birds placed · F · yes.
- `startDate`, `hatchDate`, `purchaseDate`: F. `lifecycleDateSource`: S, default START_DATE.
- `productionType`: BROILER or LAYER · F · optional. `species`: String, default `"BROILER_CHICKEN"` (403).
- `breed`, `strain`, `sex`, `hatchery`, `sourceLot`, `placementQuality`, `placementHouse`: free text · F · optional.
- `chickCostMinor`: minor currency units per chick · F · **required. The route fills in 0 when no price is sent** (`app/api/batches/route.ts:82`).
- `targetSlaughterAgeDays`: days · default 42 (417). `targetLiveWeightKg`: kg · F · optional.
- `supplierId`: optional.

### 1.3 Daily records: checks, weights, water, environment

| Model | Important fields | Written by |
|---|---|---|
| `DailyFlockCheck` (239-263), unique `(batchId, date)` | See below. | `daily-flock-check` POST, upsert at `app/api/daily-flock-check/route.ts:230-248` |
| `WeightRecord` (895-906) | `quantity` birds weighed · W · yes; `avgWeightKg` kg · W · yes; `scope` (SAMPLE and others, `WEIGHT_SCOPES`) · W · String; `liveOrDressed` LIVE or DRESSED · String | `weights` POST (`app/api/weights/route.ts:114-133`), `daily-flock-check:258-263` |
| `WaterReading` (1249-1268) | `source`: the meter or tank's free-text name · W · yes; `kind` METER or TANK · String; `readingL` litres · W · yes; `addedL`, `otherUseL` litres · optional; `readAt`; `createdByUserId` · S | `water-readings` POST (`app/api/water-readings/route.ts:53`), `daily-flock-check:202` |
| `ThermometerReading` (1199-1211), unique `(farmId, sensor, readAt)` | `sensor` free-text name; `temperatureC` °C · D/I · yes; `humidityPercent`; `source` String | `integrations/thermometers/readings` (token auth, default farm only, `route.ts:25-28`) → `lib/thermometers.ts:17-19` (`createMany … skipDuplicates`) |
| `WeatherSnapshot` (357-377) | `tempC`, `feelsLikeC` °C, `humidityPercent`, `windKph`, `precipitationMm`; `provider`; `observedAt`, `fetchedAt` · I · yes | `weather` → `lib/weather.ts:118` |
| `StorageTemperatureLog` (779-792) | `temperatureC` °C · W · yes; `measuredBy` **free text, not a user id** (`app/api/storage-temperature/route.ts:96`) | `storage-temperature:108` |
| `FlockDayFact` (1471-1496) | Derived analysis table: one row per flock per day. Nullable means "not recorded", except `deaths` (default 0) and `houseReadings`/`outsideReadings` (default 0). `version` · S | `lib/analytics.ts` only (delete and rebuild) |

**`DailyFlockCheck` fields:**

- `liveCount`: birds · yes. This is either the counted figure (W) or **the ledger figure when nothing was counted** (S, `daily-flock-check:218`). Nothing records which.
- `feedKg`: kg · W/O · optional.
- `waterLiters`: litres · W, or S from meter or tank readings (`:198-211`).
- `avgWeightKg`: kg, with `weightSampleQuantity` in birds.
- `temperatureC` °C, `humidityPercent` %, `ammoniaPpm` ppm: optional.
- `litterCondition`: free String.
- `pantingObserved`, `wingSpreadingObserved`: Boolean · **default false**.
- `notes`.
- There is **no column for deaths**. Deaths typed on the check become `MortalityEvent` rows.

### 1.4 Feed

| Model | Important fields | Written by |
|---|---|---|
| `FeedPurchase` (494-512) | `feedType` **free text, required**; `feedProductId` optional; `bagSizeKg` kg; `quantityBags`; `unitCostMinor` minor units per bag; `supplierId` optional; `provenance` default | `feed` POST (`app/api/feed/route.ts:53`), `lib/record-void.ts`, `lib/feed-catalogue.ts` (backfills `feedProductId`) |
| `FeedUsage` (514-540) | See below. | `feed-usage` POST (`app/api/feed-usage/route.ts:55-60`), `daily-flock-check:273`, `lib/record-void.ts` |
| `FeedStockCount` (1449-1466) | `enteredQuantity`, `enteredUnit` (KG, LB or `BAG:<kg>`), `quantityKg`; `reason`; `createdByUserId`. "Never changed." | `feed-stock` → `lib/ledger-gaps.ts:495` |
| `FeedProduct` (1272-1291), unique `(farmId, brand, name)` | `brand`, `name` · F; `defaultBagKg` kg; `preferredSupplierId` | `feed-products`, `feed` (fills in `defaultBagKg`), `lib/feed-catalogue.ts` (seeded from the built-in Barbados list) |
| `FeedProductSupplier` (1294-1305) | `bagSizeKg`, `unitCostMinor`: **last** price | `feed` POST (upsert, `feed/route.ts:56`), `feed-products` |
| `FeedMeasure` (1309-1320) | `kgPerUnit`: kg per scoop, pan or bucket · F · optional (never assumed) | `feed-measures` |
| `BeddingPurchase` (542-556), `BeddingUsage` (558-567) | `material`, `unit`: free text; `quantity`; `unitCostMinor`/`costMinor` | **No writing route found in `app/api`.** |

**`FeedUsage` fields:**

- `quantityKg`: kg put out · W/O · yes.
- `leftoverKg`, `spillageKg`, `returnedKg`: kg · optional.
- `enteredQuantity`, `enteredUnit`: what was typed.
- `feedType`: free text · **S: copied from the latest purchase, or `"Feed"`** (`feed-usage/route.ts:57`, `daily-flock-check:268`).
- `costMinor`: · S · **0 when no price is known** (`feed-usage/route.ts:56`).
- `penId`, `provenance`.

### 1.5 Eggs (layers)

| Model | Important fields | Written by |
|---|---|---|
| `EggCollection` (282-309), unique `(batchId, date)` | See below. | `egg-collections` POST (`app/api/egg-collections/route.ts:205-212`), `lib/layer-withdrawal.ts` |
| `EggCollectionGrade` (311-321) | `grade` enum; `quantity` eggs; `inventoryItemId` | `egg-collections:284-288` (upsert) |
| `EggPackRun` (323-344), `EggPackInput` (346-355) | `packSize`, `packCount`, `totalEggs`; `packCode` unique; `bestBeforeDate` | `egg-packs:215,246,288` |

**`EggCollection` fields:**

- `liveHens`: birds · **S, from the flock ledger since D-17** (`:147-149`). The schema default is 0 (287).
- `totalEggs`, `saleableEggs`: eggs · W/O · yes.
- `dirtyEggs`, `crackedEggs`, `floorEggs`, `rejectedEggs`: default 0, required by the validator.
- `brokenEggs`, `householdEggs`, `hatchingEggs`: **0 when blank** (`lib/poultry-metrics.mjs:557-558`).
- `averageEggWeightG`: g · optional.
- `withdrawalBlocked`: S.

### 1.6 Harvest, processing, stock, sales

| Model | Important fields | Written by |
|---|---|---|
| `SlaughterEvent` (625-652) | `sentQuantity`, `slaughtered` birds · F · yes; `condemned`, `deadOnArrival`, `rejected` · default 0; `liveWeightKg`, `dressedWeightKg` kg · optional; `dressedDefinition`; `slaughterCostMinor` · yes; `rejectionReason` | `slaughter` POST (`app/api/slaughter/route.ts:119-`), `lib/ledger-gaps.ts` (delete when reversed) |
| `ProcessingOutput` (654-681) | `productName`, `category`, `unit` free text; `quantity`; `weightKg`; `costBasisMinor` default 0; `lotCode` | `slaughter`, `processing:164` |
| `TransportEvent` (683-715) | `type` enum; `birdsLoaded`, `birdsArrived` optional; `birdsDeadOnArrival` **default 0** (`transport-events/route.ts:94`); `ambientTempC`; `carrier`, `vehicle`, `driverName` free text | `transport-events:232` |
| `TransportationExpense` (605-623) | `fuelMinor`, `otherMinor`, `actualCashMinor`, `economicMinor` · default 0; `distanceKm` | `transport:22` |
| `Product` (717-727) | `name`, `unit` free text | `products`, `inventory`, `processing`, `slaughter`, `egg-collections:252`, `egg-packs:264` (upsert by name) |
| `InventoryItem` (729-757) | `quantity`; `costBasisMinor` default 0 (eggs are created at 0, "unallocated", `egg-collections:263,280`); `status`; `lotCode` | `inventory`, `processing`, `slaughter`, `egg-collections`, `egg-packs`, `sales`, `household`, `integrations/aura/orders/confirm` |
| `InventoryMovement` (794-816) | `movementType` enum; `quantity`; `unit` free; `referenceType`/`referenceId` | `lib/inventory-ledger.ts` (called from stock routes) |
| `StorageLocation` (759-777) | `type` free; `capacityKg`; temperature limits | `storage-locations` |
| `Sale` (837-861) | `customerId` or `customerName` (free text); `totalMinor`; `amountPaidMinor` default 0; `paymentMethod`; `source` default MANUAL; `externalId` unique per farm | `sales` POST, `integrations/aura/orders/confirm` (`source: "AURA_WHATSAPP"`, `route.ts:75`), `orders` PATCH (status) |
| `SaleItem` (863-878) | `description` free; `quantity`; `unitPriceMinor`; `liveBirds` | `sales`, `aura/orders/confirm` |
| `HouseholdConsumption` (880-893) | `product` free text; `quantity`; `estimatedValueMinor` · **0 when not given** (`household/route.ts:26`) | `household:32,57` |
| `Customer` (944-954), `Supplier` (918-942) | `Supplier.category` default OTHER, "or a category the farm typed itself" (924); `productsSupplied` free | `customers`, `suppliers`, `batches` POST (creates a supplier), `aura/orders/confirm` |
| `ManureRecord` (818-835) | `material`, `unit`, `disposition` free text; `amountMinor`, `transportMinor` default 0 | `manure:36` |

### 1.7 Money and planning

| Model | Important fields | Written by |
|---|---|---|
| `Expense` (569-589) | `category`, `description` free text (category up to 80 characters, `expenses/route.ts:28`); `amountMinor`; `recordStatus`; `allocationMethod` | `expenses` POST |
| `RecurringExpense` (591-603) | `category` free; `frequency` String | `recurring-expenses` |
| `ProductionPlan` (971-983) | `expectedMortalityPercent` | `plans` |

### 1.8 Health and biosecurity

| Model | Important fields | Written by |
|---|---|---|
| `HealthCase` (985-1028) | `affectedCount`, `deathsCount` · **0 when not given** (`health/cases/route.ts:28`); `suspectedCause`, `confirmedDiagnosis` free text; `openedByUserId` | `health/cases` POST and PATCH, `health/tests`, `health/treatments` |
| `HealthCaseEvent` (1032-1047) | Append-only case history: `type`, `fromStatus`/`toStatus`, `userId` | `health/cases:63`, `health/tests`, `health/treatments` |
| `HealthObservation` (1049-1077) | `symptom` free text · yes; `category` free; `affectedCount` · **default 1, and 1 when blank** (`health/observations/route.ts:23`); `severity`; `temperatureC`; `visionAssessment` JSON | `health/observations:23`, `daily-flock-check:278-286`, `offline/inspections`, `lib/oriya.ts:241` (Oriya alerts), `lib/vision-inspection.ts` |
| `Treatment` (1091-1120) | `productName`, `activeIngredient`, `doseText`, `route`, `frequency`, `veterinarian` free text; `withdrawalDays`, `withdrawalClearsAt`; `administeredByUserId` | `health/treatments` POST and PATCH |
| `DiagnosticTest` (1122-1145) | `laboratory`, `testName`, `sampleType` free; `status` enum; `resultSummary` | `health/tests` POST and PATCH |
| `BiosecurityLog` (1181-1196), `Equipment` (1147-1161), `FarmTask` (1163-1179) | `area`, `eventType`, `category` free text | `tasks` (FarmTask), `lib/layer-withdrawal.ts`. **No route writes `BiosecurityLog` or `Equipment`.** |

### 1.9 Vision and cameras

| Model | Important fields | Written by |
|---|---|---|
| `VisionFinding` (1324-1356) | `kind`, `severity`, `state`, `confidence` as Strings; `history` JSON of every state change | `lib/vision-findings.ts` |
| `VisionMedia` (1079-1089), `CameraPenLink` (1359-1370) | storage key, camera-to-pen history | `lib/vision-inspection.ts`, `lib/vision-camera-pens.ts` |

### 1.10 AgriData, partners and official statistics

| Model | Notes |
|---|---|
| `VoidedRecord` (1375-1389) | Whole snapshot of a cancelled MortalityEvent, FeedPurchase or FeedUsage. Written by `lib/record-void.ts` and `lib/ledger-gaps.ts`. |
| `SharingProgramme` (1680-1699), `SharingConsent` (1703-1716) | Consent is append-only ("never edited"). Written by `lib/data-sharing.ts`. |
| `PartnerAccessLog` (1720-1732) | Every partner read. Written by `lib/data-sharing.ts` and `lib/studio.ts`. |
| `OfficialImport` (1630-1646), `OfficialObservation` (1650-1676) | Imported statistics (I) with `licence`, `sourceUrl`, `importedBy`, `obsStatus` (SDMX, where M = missing), and `value` nullable. Written by `lib/official-stats.ts`. |
| `PartnerOrganisation`, `PartnerMember`, `PartnerAccount`, `PartnerDomain`, `PartnerLink`, `PartnerSession`, `PartnerAuthEvent`, `StudioDashboard` (1501-1626) | Partner identity and Studio plumbing. Written by `lib/partner-accounts.ts`, `lib/official-stats.ts` and `lib/studio.ts`. They hold no farm observations. |

### 1.11 Where the WhatsApp/Oriya path writes today

- **No route on `main` turns an Oriya or WhatsApp message into a structured farm record.** `quick-log` reads a typed or spoken note and returns *proposed* records only. Each proposal is then saved through the ordinary form route (`app/api/quick-log/route.ts:9-16`).
- `lib/oriya.ts:241-246` writes Oriya alerts as `HealthObservation` rows. Those rows have `category` `ORIYA:<kind>`, `observedAt = now`, no `batchId`, and no retry key.
- `integrations/aura/orders/confirm` writes WhatsApp *orders* as `Sale` rows, with `source = "AURA_WHATSAPP"` and an idempotency key in `externalId`.
- The capture contract is draft PR #177.

---

## 2. Calculations

`lib/formula-registry.mjs` holds 29 registered metrics. Each entry names its implementation, inputs, units and source tables, assumptions and missing-data rule. `formulasWithDuplicates()` reports three entries whose old duplicates were consolidated in Phase 3a. All three now have empty `duplicates` lists.

| id | Implementation | Inputs → source | Output |
|---|---|---|---|
| flock.live_population | `farm-engine.mjs:62 birdBalance` | `Batch.initialChicks`; events from BirdMovement, MortalityEvent, SlaughterEvent, live Sale and Household, FlockLineage, FarmTransfer; head counts from `BirdCount` (observed only) | birds |
| flock.bird_days | `farm-engine.mjs:173 birdDays` | daily population | bird-days |
| flock.livability | `flock-math.mjs livabilityPercent` | ledger joined and losses | % |
| flock.weight_uniformity | `flock-math.mjs weightUniformity` | individual weights. **Not stored**: `WeightRecord` holds averages only. | % CV |
| layer.hen_day_percent | `farm-engine.mjs:181 henDayProduction` | `EggCollection.totalEggs`; hen-days | % |
| layer.saleable_eggs | `farm-engine.mjs:192 classifyEggs` | the EggCollection breakdown | eggs |
| layer.pack_plan_fifo | `poultry-metrics.mjs:659 buildEggPackingPlan` | pack size and count (operator); loose egg lots | eggs per lot |
| layer.hen_housed_output, layer.eggs_per_hen_housed | `layer-metrics.mjs` | `EggCollection.totalEggs`; `Batch.initialChicks` | eggs per 100 hens / eggs per hen |
| layer.egg_mass_per_hen_day | `layer-metrics.mjs eggMassPerHenDay` | eggs, `averageEggWeightG`, `liveHens` | g per hen-day |
| layer.per_dozen_saleable | `layer-metrics.mjs perDozenSaleable` | `FeedUsage` kg or cost; saleable eggs | kg or minor units per dozen |
| feed.store_balance | `farm-engine.mjs:240 feedBalance` | `FeedPurchase` kg; `FeedUsage` issued, leftover, spillage, returned | kg |
| feed.on_hand_for_buying | `farm-engine.mjs:276 feedOnHand` | store balance | kg, or null when negative |
| feed.house_stock | `farm-engine.mjs:530 feederStock` | FeedUsage per day | kg |
| feed.unit_to_kg | `farm-engine.mjs:675 feedToKg` | quantity and unit (KG, G, LB, BAG, MEASURE); `FeedProduct.defaultBagKg`, `FeedMeasure.kgPerUnit` | kg (lb × 0.45359237, line 670) |
| feed.per_bird_day | `farm-engine.mjs:284 perBirdDay` | kg; bird-days | kg per bird-day |
| feed.fcr_weight_gain | `farm-engine.mjs:293 feedConversion` | feed kg; start and end birds and average kg (`WeightRecord`) | ratio |
| feed.coverage_days | `farm-engine.mjs:302 feedCoverage` | store kg; recent daily use | days (FORECAST) |
| water.to_feed_ratio | `farm-engine.mjs:333 waterToFeed` | `WaterReading` / `DailyFlockCheck.waterLiters`; `FeedUsage` | L per kg |
| broiler.epef | `economics-rules.mjs epef` | livability, live kg, age in days, FCR | score |
| broiler.cost_per_kg | `economics-rules.mjs costPerKg` | Expense allocations; `SlaughterEvent` kg | minor units per kg |
| finance.shared_cost_allocation | `economics-rules.mjs allocateShared` | Expense and RecurringExpense, live birds per flock per day | minor units per flock |
| broiler.processing_yield | `farm-engine.mjs:442 processingYield` | `SlaughterEvent.liveWeightKg`; `ProcessingOutput` kg | % |
| broiler.growth_forecast | `farm-engine.mjs:614 growthForecast` | `WeightRecord` samples | kg (versioned `growth-fit-1`) |
| housing.stocking_density | `housing-metrics.mjs stockingDensity` | live birds; latest weight; pen area from settings | kg/m² |
| environment.broiler_target_temperature | `farm-engine.mjs:574 broilerTargetTemp` | age in days (Ross table, lines 573) | °C |
| environment.heat_extra_water | `heat-stress.mjs extraWaterPercent` | latest check °C, else the house thermometer | % |
| stats.baseline_comparison | `farm-engine.mjs:208 compareToBaseline` | metric history (median, MAD) | percentage points |

**Calculations that are not in the registry but feed stored or shown figures:**

- `farm-engine.mjs:313 waterUsed`, `:322 meterUsage`, `:553 tankUsage`: litres between readings. A fall or rise is flagged UNVERIFIED and is not turned into a number. Used by `water-readings` and `daily-flock-check:205-207`, and the result is **stored** in `DailyFlockCheck.waterLiters`.
- `farm-engine.mjs:503 feederConsumption`: feed eaten per day.
- `farm-engine.mjs:345 temperatureExposure`, `:381-437`: yield, recovered weight and live-weight estimate.
- `poultry-metrics.mjs:305 calculateLiveBirdsOnFarm`, `:454 reconcileLiveBirdsFromSnapshot`, `:503 calculateLiveBirdsAtDate`: the older snapshot live-bird path. KI-01 says the readers moved to the ledger, but the functions are still exported.
- **Stored calculated values.** These are written into records, so a later fix to the formula does not change them:
  - `FeedUsage.costMinor`: `quantityKg × unitCostMinor ÷ bagSizeKg` of the latest purchase (`daily-flock-check:266-268`), or `feedCostPerKg` (`feed-usage:54-56`).
  - `FeedUsage.feedType` (copied).
  - `DailyFlockCheck.liveCount` when not counted.
  - `DailyFlockCheck.waterLiters` from readings.
  - `EggCollection.liveHens`.
  - `BirdCount` projections.
  - `Batch.expectedSlaughter` (`batches/route.ts:67-70`).
  - `FlockDayFact` (versioned, rebuildable).

**Calculation assumptions that affect analysis:**

1. **Unknown bird numbers counted as zero.** Two places do this:
   - `birdDays` counts a day with an unknown population as 0 bird-days (`farm-engine.mjs:174`). Its one caller, `lib/feed-ledger.ts:98`, divides feed by those bird-days, so feed per bird-day comes out *higher* on flocks with ledger gaps.
   - Weekly hen-day % in `lib/layer-planning.mjs:79` adds hen-days as `Number(c.liveHens) || 0`. A collection saved with `liveHens` 0 (the schema default, pre-D-17 rows, KI-15) adds its eggs but no hens, which pushes hen-day % *up*.
2. **Feed store assumed empty at the start.** The store figure the app shows (`lib/feed-ledger.ts:16-25` `feedStore`) is bought − put out + taken back, with no opening stock. It does not read `FeedStockCount`, even though counts are recorded and reconciled one to the next in `lib/ledger-gaps.ts:477-496`. The code comment (`feed-ledger.ts:14`) asks the screen to say this is "stock bought through Flockence". `feedOnHand` returns null when the figure goes negative (`farm-engine.mjs:276-282`), which is right, but a positive figure built on an unknown opening is not marked. `feedBalance` (`farm-engine.mjs:240`, `openingKg = 0`) has the same default, though no app code calls it today.
3. `feederConsumption` assumes the feeders were empty before the first record (`opening = 0, openingKnown = true`, `farm-engine.mjs:505`). `feederStock` does the same when nothing was ever weighed (`:535`).
4. `classifyEggs` reads missing breakdown parts as 0 (`farm-engine.mjs:194`). This is consistent with how they are stored (§4), so it inherits that ambiguity.

---

## 3. Overwrite and duplicate risks

### 3.1 Routes where a second save replaces an existing record

| Route | What is replaced | Retry key | Correction history | Verdict |
|---|---|---|---|---|
| `POST /api/egg-collections` | The whole `EggCollection` row for `(batchId, date)`: counts, notes, weight (`route.ts:205-209`); grade quantities (`:284-288`) | offline `offline.id` only (`:66`, receipt in `Setting` `:316`); online has none | Grade **deltas** become `InventoryMovement` ADJUSTMENT rows (`:236-248`). The collection's previous counts (dirty, cracked, floor, notes) are **not kept**. No AuditLog. | **Silent overwrite.** A second collection on the same day replaces the first. Draft PR #178 (not merged) adds add-or-edit. |
| `POST /api/daily-flock-check` | `DailyFlockCheck` for `(batchId, date)`. Every field is rewritten, and a field left blank on the second save is **set to null or false** (`route.ts:240-247`). | `submissionId` (losses, water, feed only); offline `syncId` | None | **Silent overwrite**, including erasure of earlier values. The check's `feedKg` is overwritten, but a **new** `FeedUsage` row is added each time (`:271-273`), so the check and the feed ledger can disagree. |
| same route | `WeightRecord` (latest SAMPLE/LIVE for the date) updated in place (`:258-260`) | – | None | **Silent overwrite.** |
| same route | `HealthObservation` "Daily environment check" or "Heat / welfare signs" for the day, updated in place (`:278-286`) | – | None | **Silent overwrite.** A change of symptom creates a second row and leaves the first. |
| `POST /api/weights` | `WeightRecord` for `(batchId, date, scope, liveOrDressed)` (`route.ts:114-125`) | offline only (`:38`) | None | **Silent overwrite.** KI-12/KI-13 treat this as a safe retry. It is, for an identical resend, but a *different* value replaces the old one with no trace. |
| `PUT /api/batches` | `Batch` set-up: `name`, `initialChicks`, `startDate`, `hatchDate`, `breed`, `strain`, `hatchery`, `sourceLot`, `placementHouse`, chick price, targets (`route.ts:211-217`). The initial `BirdCount` and `INITIAL_SETUP` stage date follow (`:221-224`). Projections are rebuilt. | – | None | **Silent overwrite** of the flock's denominators: placement count and age basis. |
| `PATCH /api/mortality` | `quantity`, `kind`, `reason` (`route.ts:181-184`) | – | **AuditLog before/after** and `correctedAt` (`:188-192`); a reason is required | Correction with history. |
| `PATCH /api/bird-movements` | voids, never edits (`route.ts:95-99`) | – | AuditLog before/after | Good. |
| `DELETE /api/feed-usage`, `records/void` | moves the row to `VoidedRecord` | – | snapshot, user, reason | Good. Only MortalityEvent, FeedPurchase and FeedUsage can be voided (`lib/record-integrity-rules.mjs:7`). |
| `PATCH /api/health/cases` | case fields (`route.ts:62`) | – | `HealthCaseEvent` per change (`:63`) | History kept as events, not as before/after values. |
| `PATCH /api/health/tests` | `status`, `resultSummary`, `confirmedCondition`, `reportReference` (`route.ts:43`) | – | `HealthCaseEvent` only when linked to a case | **Overwrite.** An earlier result summary is lost. |
| `PATCH /api/health/treatments` | status, end date; notes are *appended* (`route.ts:178`) | – | – | Mostly additive. |
| `PATCH /api/suppliers`, `/api/feed-products`, `/api/feed-measures`; `PUT /api/settings`, `/api/storage-locations` | catalogue and configuration | – | None | Overwrite. Changing `FeedMeasure.kgPerUnit` does **not** change past `FeedUsage.quantityKg` (already converted and stored with `enteredQuantity`/`enteredUnit`), which is good. Renaming a `FeedProduct` changes the label shown for every past record linked by id, but not the copied `feedType` text. |
| `POST /api/feed` | `FeedProductSupplier.bagSizeKg`/`unitCostMinor` upsert (`route.ts:56`) | – | None | The "last price" is overwritten by design. Price history exists only in the `FeedPurchase` rows. |
| `DELETE /api/batches` | **hard-deletes** the flock and, by cascade, its mortality, feed usage, daily checks, weights and bird counts (`route.ts:146`). It is blocked only when slaughter, stock, sales, treatments, tests, eggs or transport exist (`:125-128`). | – | None | Hard delete without a snapshot. OWNER only, and the person must type "DELETE". |
| `lib/flock-ledger.ts` `rebuildBirdProjections` | deletes and recreates "Calculated after" `BirdCount` rows | – | – | Acceptable for projections. **Head counts are told apart only by `note` text.** |
| `lib/thermometers.ts:17-19` | `createMany … skipDuplicates` on `(farmId, sensor, readAt)` | the natural key | – | A resend is dropped. A *corrected* reading at the same timestamp is silently ignored. |

### 3.2 Routes where a resend creates a duplicate event

**With a retry key.** A resend returns the first record:

| Route | Key prefix |
|---|---|
| `mortality` | `loss:` (`route.ts:58-60`) |
| `daily-flock-check` | `daily-died:`, `daily-culled:`, `water:`, `daily-feed:` (`:184,200,271`), **only when the client sends `submissionId`** |
| `feed-usage` | `use:` (`:37`) |
| `feed` | `feed:` (`:45`) |
| `water-readings` | `water:` (`:47`) |
| `expenses` | `expense:` (`:55`) |
| `slaughter` | `slaughter:` (`:119`) |
| `bird-movements` | `move:` (`:41`) |
| `farm-transfers` | `xfer:` (`lib/ledger-gaps.ts:288`) |
| `sales` | `externalId`, plus an offline receipt |
| `aura/orders/confirm` | `externalId` |
| offline sync of eggs, weights, sales, treatments, inspections, expenses | `offline-<sha256>` |

Mortality, feed-usage and feed also refuse to bring back a voided record (`wasVoided`).

Without a `submissionId`, the `daily-flock-check`, `mortality`, `feed-usage`, `feed`, `water-readings`, `slaughter` and `bird-movements` routes **create a new row on every save**. The key is optional in every one of them. `lib/submit-once.mjs` stops a double tap in the browser, but does not stop a resend after a dropped connection.

**No retry key at all.** A second save creates a second row:

- `health/observations:23`
- `health/cases:28`
- `layer-stage:101`
- `egg-packs:215`
- `processing:164`
- `household:32,57`
- `manure:36`
- `transport:22`
- `transport-events:232`
- `storage-temperature:108`
- `tasks:34`
- `customers:26`
- `products`, `inventory:35`, `recurring-expenses`, `plans:16`
- `feed-stock` (`lib/ledger-gaps.ts:495`)
- `flock-lineage` (`lib/ledger-gaps.ts:153`)
- `lib/oriya.ts:241` (every Oriya answer with alerts adds new observation rows)

For analysis, the most important are household (live birds leave the flock), processing, transport events (dead on arrival), layer-stage events and feed-stock counts.

**One record per day by design.** `EggCollection` and `DailyFlockCheck` are unique on `(batchId, date)` (`schema.prisma:306,260`). Two real events on the same day (a morning and an afternoon collection) cannot both be stored. The only options are to sum them, or for the second to replace the first.

---

## 4. Missing values stored as 0, false or a computed value

| Field | What is stored when the value was not given | Reference |
|---|---|---|
| `EggCollection.brokenEggs`, `householdEggs`, `hatchingEggs` | 0 | `lib/poultry-metrics.mjs:557-558`, schema 294-296 |
| `EggCollection.dirtyEggs`, `crackedEggs`, `floorEggs`, `rejectedEggs` | required by the validator. The schema defaults them to 0 (290-293), so older rows or direct writes cannot be told apart. | `poultry-metrics.mjs:550-554` |
| `EggCollection.liveHens` | schema default 0 (287); "kept as typed" for rows saved before D-17 (KI-15) | |
| `DailyFlockCheck.liveCount` | the **ledger figure**, stored as if counted | `daily-flock-check/route.ts:218,233` |
| `DailyFlockCheck.pantingObserved`, `wingSpreadingObserved` | `false`. "Not looked at" reads as "not seen". | `:236-237`, schema 253-254 |
| deaths on a daily check | a blank "died" is read as 0 (`:59-60`) and nothing is stored, so "no deaths" and "deaths not asked" look the same | |
| `FlockDayFact.deaths` | 0, by decision ("a day with no loss recorded is a real zero") | `lib/flock-day-rules.mjs:65`, schema 1477 |
| `FeedUsage.costMinor` | 0 when no feed price is known | `feed-usage/route.ts:56` |
| `FeedUsage.feedType` | `"Feed"`, or the latest purchase's type (inferred, not observed) | `feed-usage/route.ts:57`, `daily-flock-check:268` |
| `Batch.chickCostMinor` | 0 when no price is sent | `batches/route.ts:82` |
| `Batch.targetSlaughterAgeDays` | 42 | schema 417, `batches/route.ts:65` |
| `HealthObservation.affectedCount` | **1** | `health/observations/route.ts:23`, schema 1057 |
| `HealthCase.affectedCount`, `deathsCount` | 0 | `health/cases/route.ts:28`, schema 998-999 |
| `TransportEvent.birdsDeadOnArrival` | 0 | `transport-events/route.ts:94`, schema 699 |
| `SlaughterEvent.condemned`, `deadOnArrival`, `rejected` | 0 | schema 631-634 |
| `TransportationExpense.*Minor`, `ManureRecord.amountMinor`/`transportMinor`, `Sale.amountPaidMinor` | 0 | schema 612-615, 827-828, 844 |
| `HouseholdConsumption.estimatedValueMinor` | 0 | `household/route.ts:26` |
| `InventoryItem.costBasisMinor`, `ProcessingOutput.costBasisMinor` | 0. Egg lots say "unallocated", but the stored value is 0. | `egg-collections:263`, schema 664,735 |
| `WeightRecord.quantity` from the daily check | `weightSampleQuantity ?? 1`. Unreachable today because the route requires the sample size (`:145`), but it is the fallback in code. | `daily-flock-check:260,262` |
| `FeedPurchase.provenance` and others | `SELF_REPORTED` for every record, including system-made ones (§6) | |

These handle missing values well and can serve as models:

- `FeedUsage.leftoverKg` is null when not weighed, and `feedBalance` reports eaten as MISSING (`farm-engine.mjs:248`).
- `WaterReading.addedL`/`otherUseL` are nullable.
- `FlockDayFact` columns are nullable.
- `OfficialObservation.value` is nullable with `obsStatus` (SDMX).
- `feedToKg` refuses to assume a bag or scoop weight.
- `meterUsage`/`tankUsage` flag instead of inventing.

---

## 5. Free text that should be a controlled term

| Field | Today | Reference |
|---|---|---|
| `FeedPurchase.feedType`, `FeedUsage.feedType`, `FarmTransfer.feedType`, `FeedStockCount.feedType` | Free text. `feedProductId` is optional on all of them, and `feed` accepts a typed `feedType` with no product (`feed/route.ts:32`). Usage copies the purchase text. | schema 499-500, 518, 1427, 1454 |
| `MortalityEvent.reason`, the daily check's `diedReason` | Free text, up to 120 characters ("Optional" input, `app/operations/page.tsx:55`; `daily-flock-check:70`) | schema 483 |
| `MortalityEvent.kind`, `disposal` | Checked against lists in the route, but stored as String, not enum | schema 480-482 |
| `Batch.breed`, `strain`, `sex`, `hatchery`, `sourceLot`, `placementQuality` | Free text (`sex` is upper-cased only) | `batches/route.ts:94-97,214` |
| `Batch.species` | String. Mixed legacy values: default `BROILER_CHICKEN` (schema 403), `CHICKEN` written by the route (`batches/route.ts:60`), and `LAYER` still read as layer (`egg-collections:35`) | |
| `Batch.hatchery` vs `Batch.supplierId`; `BirdMovement.source` | Chick source held three ways: free text, supplier link, free text | |
| `Supplier.category` | "or a category the farm typed itself" | schema 924 |
| `Supplier.productsSupplied`, `Customer.name`, `Sale.customerName` | Free text (WhatsApp orders create "WhatsApp customer" placeholders, `aura/orders/confirm:32`) | |
| Units: `BeddingPurchase.unit`, `BeddingUsage.unit`, `ProcessingOutput.unit`, `Product.unit`, `InventoryMovement.unit`, `ManureRecord.unit`, `FarmTransfer.unit`, `FeedUsage.enteredUnit` | Free strings. Only feed has a converter (`feedToKg`) | |
| `ProcessingOutput.productName`/`category`, `HouseholdConsumption.product`, `SaleItem.description` | Free text; `Product` is matched by exact name | |
| `DailyFlockCheck.litterCondition` | Any string is stored (`daily-flock-check:235`) | |
| `HealthObservation.symptom`/`category`, `HealthCase.suspectedCause`/`confirmedDiagnosis`, `DiagnosticTest.testName`/`laboratory`/`sampleType`/`confirmedCondition` | Free text | |
| `Treatment.productName`, `activeIngredient`, `doseText`, `route`, `frequency`, `veterinarian` | Free text. Withdrawal rules key on these records. | |
| `Expense.category`, `RecurringExpense.category`/`frequency` | Free text, up to 80 characters | `expenses/route.ts:28` |
| `WeightRecord.scope`, `liveOrDressed`; `WaterReading.kind`; `VisionFinding.kind`/`severity`/`state` | Checked in code but stored as String | |
| `WaterReading.source`, `ThermometerReading.sensor`, `penId`/`placementHouse`/`fromHouse`/`toHouse` | Free-text names of physical things. Pens are ids in `Setting`. Houses are free text. Renaming a meter starts a new series. | |
| `StorageTemperatureLog.measuredBy` | A typed name, not a user | `storage-temperature/route.ts:96` |
| `BiosecurityLog.area`/`eventType`, `Equipment.category`, `StorageLocation.type` | Free text | |

---

## 6. Source tracking: who, when and how

**Who.** Only these models record the user who created them:

- `BirdMovement.createdByUserId`
- `WaterReading.createdByUserId`
- `FeedStockCount.createdByUserId`
- `FarmTransfer.createdByUserId`
- `FlockLineage.createdByUserId`
- `HealthCase.openedByUserId`
- `HealthCaseEvent.userId`
- `Treatment.administeredByUserId`
- `SharingConsent.grantedByUserId`
- `VoidedRecord.voidedByUserId`

**None of the core observation tables do.** These have no user field:

- `MortalityEvent`
- `DailyFlockCheck`
- `EggCollection`
- `WeightRecord`
- `FeedUsage`
- `FeedPurchase`
- `SlaughterEvent`
- `HealthObservation`
- `LayerStageEvent`
- `BirdCount`
- `ProcessingOutput`
- `HouseholdConsumption`
- `Expense`
- `Sale`
- `TransportEvent`
- `StorageTemperatureLog` (a typed name only)

For offline rows the user is hashed into the id (`lib/offline-event.ts`), and the hash cannot be read back.

**When.** Most tables have `createdAt`. Several do not have `updatedAt`, so an in-place change is invisible:

- `WeightRecord` (895-906) is updated in place by two routes.
- `HealthObservation` (1049-1077) is updated by the daily check.
- `BirdCount`, `MortalityEvent` and `FeedUsage` have no `updatedAt` either. `MortalityEvent` has `correctedAt` instead.

`DailyFlockCheck` and `EggCollection` have `updatedAt`, but no record of what changed. Calendar dates are stored as UTC midnight and read in America/Barbados time (`lib/poultry-metrics.mjs:2`). The analysis table uses UTC days (KI-19).

**How (channel and method).** Nothing records whether a row came from:

- the web form
- the offline queue (visible only from the `offline-` id prefix)
- the daily check (visible only from id prefixes and `note` text such as "From the daily flock check.")
- Quick log or its AI reader
- Oriya or WhatsApp

`provenance` exists on `MortalityEvent`, `FeedPurchase`, `FeedUsage`, `SlaughterEvent` and `FeedStockCount`. Its vocabulary is `SELF_REPORTED`, `DOCUMENT_ATTACHED`, `PARTNER_MATCHED`, `AI_PROPOSED_CONFIRMED` and `CALCULATED` (`lib/record-integrity-rules.mjs:4`). **No route ever writes anything but the default**, so every record is `SELF_REPORTED`, including:

- AI-read Quick log entries (`AI_PROPOSED_CONFIRMED` appears only in a display label, `app/farm-data/page.tsx:29`)
- system-copied feed types

How a value was measured is also missing:

- head count vs ledger figure (`DailyFlockCheck.liveCount`)
- scale vs estimate (`WeightRecord`)
- meter vs typed litres (`DailyFlockCheck.waterLiters`)

The exceptions: `FeedUsage.enteredUnit` keeps how feed was counted, the daily check returns `waterBasis`/`feedBasis` text **to the screen but does not store it** (`daily-flock-check:290`), and `Batch.lifecycleDateSource` records how age was derived.

**Integrations do carry a source:**

- `Sale.source` (`MANUAL` or `AURA_WHATSAPP`)
- `ThermometerReading.source`
- `WeatherSnapshot.provider`
- `OfficialImport.source`/`licence`/`importedBy`
- Oriya `HealthObservation.category` `ORIYA:*` with "From Oriya (…)" in `notes`

---

## 7. Prioritised fixes

Ordered by how much damage the current behaviour does to future analysis, and how hard it is to repair after the fact. Each fix that changes the schema or stored data needs the owner's approval and a reviewed SQL plan (KI-07, D-01). Nothing here is applied.

| # | Fix | Where | Risk to analysis if left |
|---|---|---|---|
| 1 | **Stop silent overwrites of daily observations.** Keep the earlier values (AuditLog `beforeJson`, or an append-only revision) when `EggCollection`, `DailyFlockCheck` and `WeightRecord` are saved again. Treat a blank on a second save as "unchanged", not null. Allow several collections per day (PR #178 covers eggs). | `egg-collections:205-209`, `daily-flock-check:240-247,259-260`, `weights:120-125` | Corrections and second events are lost for good, with no trace. Past overwrites cannot be recovered (as KI-16 already found for feed). Daily production, weight and environment series cannot be verified against what was first recorded. |
| 2 | **Make retry keys required on every event-creating route**, and store the key in its own column (like `Sale.externalId`), unique per farm. Add keys to household, processing, transport events, layer stage, feed stock, egg packs, health observations, storage temperature and Oriya alerts. | §3.2 list | Duplicate events from WhatsApp or Operator Mode resends, poor connections and retries inflate losses, harvests and feed. These duplicates are indistinguishable from real repeats. |
| 3 | **Record who and how on every observation.** Add `createdByUserId` and a `channel` (WEB, OFFLINE, DAILY_CHECK, QUICK_LOG, OPERATOR_WHATSAPP, DEVICE, IMPORT) to the core tables in §6, and write `provenance` truthfully: `CALCULATED` for system-made rows, `AI_PROPOSED_CONFIRMED` for Quick log and Operator Mode. | §6 tables; `lib/record-integrity-rules.mjs:4` | Records cannot be weighted, audited or traced to a person. Machine-converted WhatsApp data cannot be separated from typed data, which defeats the "verifiable" goal. |
| 4 | **Separate measured from calculated values in stored columns.** Mark `DailyFlockCheck.liveCount` as counted or derived (or store null when not counted). Store the water basis. Mark `BirdCount` head counts by a typed field, not `note` text. | `daily-flock-check:218,233`; `BirdCount.note` | Ledger output stored as head counts makes the count look verified when it is not. It breaks any independent check of the flock ledger. |
| 5 | **Stop storing "not given" as 0 or 1.** Make the egg breakdown, `HealthObservation.affectedCount`, `HealthCase.affectedCount`/`deathsCount`, `TransportEvent.birdsDeadOnArrival`, `FeedUsage.costMinor`, `Batch.chickCostMinor` and cost bases nullable, or add an explicit "not recorded" flag. Store the heat signs as tri-state. | §4 table | Averages, rates and costs are biased toward zero: dead-on-arrival rates, broken-egg rates, cost per kg. "None" and "not checked" cannot be told apart in surveys or benchmarking. |
| 6 | **Control the feed vocabulary first.** Require `feedProductId` on purchases, usage and stock counts (with a catalogue fallback for "own mix"). Keep `feedType` as the label at the time. Stop copying the latest purchase's type into usage. | `feed/route.ts:32`, `feed-usage:57`, `daily-flock-check:268` | Feed comparisons across farms and over time split on spelling. Usage is attributed to the wrong feed when two feeds are used. |
| 7 | **Control mortality reasons, breeds and strains, units, and supplier or hatchery** with code lists and an "other: text" escape. Normalise `Batch.species`. | §5 | Cause-of-death, breed-performance and supplier-quality analysis needs manual cleaning. Values cannot be mapped to national or FAO codes. |
| 8 | **Keep history for set-up edits and deletions.** AuditLog before/after on `PUT /api/batches` (placement count, dates, breed). Snapshot instead of hard delete on `DELETE /api/batches`. History on health test results and catalogue renames. | `batches/route.ts:211-224,146`; `health/tests:43` | Denominators (hens housed, age) change silently. Every per-bird and per-age figure computed earlier no longer reproduces. A deleted flock removes its mortality and feed history from any dataset. |
| 9 | **Mark unknown openings in calculations.** Report the feed store balance and feeder stock as "from an assumed empty start" when no opening count exists. Exclude unknown-population days from bird-days and hen-days explicitly, and report how many were left out. | `farm-engine.mjs:174,505,535`; `feed-ledger.ts:16-25,98`; `layer-planning.mjs:79` | Feed on hand, feed per bird-day and hen-day % can look precise while resting on an assumption. A small bias, but systematic, and it would feed straight into any projection built on them. |
| 10 | **Use one farm calendar day** for the analysis table and the routes (KI-19). Record `updatedAt` on `WeightRecord`, `HealthObservation` and `BirdCount`. | `lib/flock-day-rules.mjs`; schema | Off-by-one-day joins between observations and weather or temperature in the evening hours. In-place edits are invisible. |
| 11 | **Move operational data out of `Setting`**: offline receipts, pens, inspection photos, chick prices and layer plans become typed tables. | `Setting` users in §1.1 | It cannot be validated, joined or exported with the rest of the data. Receipts are mixed with configuration. |
| 12 | **Retire the unused snapshot live-bird functions** and the unused bedding, biosecurity and equipment models, or wire them up. | `poultry-metrics.mjs:305,454,503`; schema 542-567, 1147-1161, 1181-1196 | Low risk. It creates confusion about which number is authoritative, and empty tables look like "zero activity". |

---

*Method:* read `prisma/schema.prisma` in full. Listed every `create`, `update`, `upsert` and `delete` call in `app/api/**/route.ts` and `lib/**`. Read the write paths of the daily check, eggs, mortality, weights, feed, water, expenses, batches, sales, slaughter, bird movements and quick log. Loaded `lib/formula-registry.mjs` to list the registered formulas. Cross-checked against KNOWN_ISSUES.md and DATA_SOURCE_MAP.md. No test suite was run, because this document makes no code change.
