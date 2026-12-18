# 05 Data flow architecture

Directive §9: *enter information once, reuse it wherever appropriate.* This document says, entity by entity, where the
one true record lives, what reads it, where the farmer still types the same fact twice, and what to change.

## 1. How Flockence propagates today: read models, not copies

Flockence mostly follows the right pattern already (**Verified**): an event is stored **once**, and the other modules
**read** it through a shared calculation, instead of the save copying numbers into several tables. That is why there are
few "circular updates" to worry about.

| Event stored once | Table | Read by (each calls the same function) |
|---|---|---|
| Birds placed (and chick price) | `Batch.initialChicks`, `Batch.chickCostMinor` | flock ledger (`lib/flock-ledger.ts`), dashboard live birds, finance overview "Chicks placed" (`lib/finance-overview-data.ts`), cost per bird, harvest estimate (`expectedSlaughter` from `targetSlaughterAgeDays`) |
| A death or cull | `MortalityEvent` | flock ledger → live birds everywhere (KI-01 closed in phase 2a), mortality %, flock insights, briefing, Vision context, layer hen-days |
| A move, addition or correction | `BirdMovement`, `BirdCount` (counted only) | flock ledger, house occupancy |
| Feed bought | `FeedPurchase` | feed ledger (store stock), finance overview "Feed bought", procurement (days of feed left), supplier history (`FeedProductSupplier`) |
| Feed put out / returned | `FeedUsage` | feed ledger, FCR, flock insights, house stock (D-14) |
| Eggs collected | `EggCollection` + grades | egg stock (`InventoryItem`), hen-day %, layer performance, packing |
| Sale | `Sale` + `SaleItem` | inventory movement (stock out), finance overview, customer history |
| Harvest | `SlaughterEvent` | flock ledger (birds out), processing, trace |

Guards that keep this accurate (**Verified**): one flock lock per write (`lib/poultry-lock.ts`), retry keys on 20 event
routes (`lib/submission.ts`), every version of checks, weights and eggs kept (`RecordRevision`), who saved each record
and how (`createdByUserId`, `channel`), voids instead of deletes (`VoidedRecord`), and "never count an unknown as zero"
(PR #187).

## 2. Authoritative source for each entity

| Entity | Source of truth | Status |
|---|---|---|
| Farm, location, preferences | `Farm`, `Setting` (`lib/farm-preferences.ts`) | One source. Farm setup (PR #205) fills empty settings, never overwrites. |
| House / pen | Pen configuration (`/api/pen-config`, `Setting`) and `Batch.placementHouse` | **Two representations**: the house plan and the flock's placement house are matched by name. Renaming a house can orphan flocks (Assumption; to test). |
| Flock | `Batch` | One source; shown as "flock", stored as "batch" (see 14 below). |
| Live birds | flock ledger (calculated) | One calculation (KI-01 closed). |
| Feed product | `FeedProduct` (+ `FeedProductSupplier`) | One source. |
| Feed stock | feed ledger (calculated) | One calculation (KI-02 closed). |
| Supplier | `Supplier` | One table, but chick dealers ("hatchery" text on the flock) and feed dealers are picked in different ways. |
| Customer | `Customer` | One source; AURA/WhatsApp orders link to it. |
| Medicine | `Treatment` (product text) | **No product catalogue**: the medicine name is typed each time (Verified: `Treatment` has free-text product fields). |
| Vaccination | none | **Gap**: no vaccination programme or schedule exists (Verified: one reference to "vaccin" in the code, in quick-log rules). |
| Equipment | `Equipment` | Model exists; no page manages it (Verified: no `/equipment` page or route). |
| Employees | `User` + pen access | One source. |
| Expenses | `Expense` (free-text category) | **Overlaps** with `FeedPurchase` and `BeddingPurchase`: "Bedding" is also an expense category, so bedding can be recorded two ways (Verified in `app/finances/page.tsx`). |
| Environment | `DailyFlockCheck` readings, `ThermometerReading`, `WeatherSnapshot`, `HealthObservation` (environment) | Three sources of house temperature; the daily check also copies its reading into a `HealthObservation` (`app/api/daily-flock-check/route.ts`), a real copy. |

## 3. Where the farmer still enters the same fact twice

From FORM_AUDIT.md (phase 7b) re-checked on `7389e79`, plus new findings (**Verified** unless marked).

| # | Fact | Entered in | Problem | Proposed change |
|---|---|---|---|---|
| D1 | A death | Record activity panel, daily flock check, flock page "Birds died", Flock numbers, quick log, offline page, WhatsApp capture (off) | Seven entry points for one fact. Each is guarded (ledger, retry keys, "already recorded that day" notice), so this is a findability and consistency issue, not double counting. | Keep the daily check and Record activity as the two front doors; make the flock page's "Birds died" a shortcut that opens the same Record activity form prefilled with the flock (one form component, one route). |
| D2 | Feed put out | daily flock check, Feed used (flock page), Record activity, quick log | Same as D1. Since D-18 each adds its own record, which is correct, but the farmer cannot tell which one to use. | Same as D1: one feed form, opened from several places. |
| D3 | Chick purchase | New flock form (birds and price per chick) and, if the farmer also logs it, an expense | Finance counts "Chicks placed" from the flock; an expense for the same chicks would count twice. Nothing warns. (Assumption: farmers do this; observed risk, not observed behaviour.) | On the expense form, when the category or text looks like chicks, show "Chicks are counted from the flock (120 × $1.20). Record only extra costs here." |
| D4 | Bedding bought | Bedding purchase and an expense with category "Bedding" | Two places for the same money. | Remove "Bedding" from the expense category suggestions and point to the bedding purchase; keep old expenses. |
| D5 | House temperature | daily check, thermometer, Vision context, health observation copy | The check's reading is copied into a `HealthObservation`. | Read the check directly where the observation is shown; stop the copy after a migration that keeps old rows. |
| D6 | Flock for every form | Every form asks for the flock | Mostly prefilled when there is one active flock (FORM_AUDIT §1); not on all forms. | One rule: the flock you came from, else the only active flock, else the last one you recorded for (remembered per person). |
| D7 | Price per unit on a sale | typed each time | Prices are remembered for chicks, not for sales. | Suggest the last price for that product and customer (06). |
| D8 | Medicine name, dose unit, supplier | typed each time | No catalogue. | A small medicine list built from what was typed before (06), never a dose suggestion. |

## 4. New flock: what one confirmation should feed (directive example)

| Module | Today (Verified) | Proposed |
|---|---|---|
| Flock population | Yes: `Batch` + opening `BirdCount` | – |
| House occupancy | Yes: `placementHouse` | Warn when the house already has an active flock. |
| Chick cost | Yes: `chickCostMinor` → finance "Chicks placed" | Show the total (birds × price) on the form before saving. |
| Supplier / hatchery | Yes: supplier created from the hatchery text | Suggest the last hatchery. |
| Expected harvest | Yes for broilers: `expectedSlaughter` = placement + target age (default 42 days) | Show it on the form, editable. |
| Feed forecast | Partly: procurement uses recent use, not the new flock | Add the new flock's expected use from the farm's own past cycles (06 §4), marked as an estimate. |
| Vaccination schedule | **No** | Out of scope for this audit's "no new features" rule; listed as P4 in 15. |
| Cost per bird | Yes, read model | – |

## 5. Proposed propagation rules (for implementation, after approval)

1. **No new copies.** New features read the ledgers; they do not store derived numbers. Exceptions are snapshots for
   history (`RecordRevision`, `FlockDayFact`) and must say so in the table comment.
2. **One form per fact.** A fact may be reachable from many pages but is saved by one component and one route, so its
   rules (lock, retry key, revision, who/how) cannot drift.
3. **Suggestions are not records.** A suggested value is shown as a suggestion and saved only when the person confirms
   the form (06 §5). Nothing is created in the background.
4. **Every derived figure names its source** on hover or in a "how this is worked out" line (already the pattern in the
   flock ledger panel and the briefing).

## 6. Risks

Merging entry points (D1, D2) touches the busiest write paths; each must keep its retry key and database tests.
Stopping the temperature copy (D5) changes what health history shows and needs a reviewed SQL plan (KI-07).
