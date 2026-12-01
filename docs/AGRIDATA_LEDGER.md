# AgriData ledger: data dictionary and reconciliation (milestones 1a and 1b)

Flockence must always be able to say where every bird and every kilogram of feed went. This file records which records
hold each fact, the formulas that turn them into balances, and how corrections stay auditable. The existing ledgers
remain the only source of truth:
- birds: `lib/flock-ledger.ts`
- feed: `lib/feed-ledger.ts`, plus the store reconciliation in `lib/ledger-gaps.ts`
- stock: `lib/inventory-ledger.ts`

There is no second running total anywhere.

## Birds

**One mapping.** Every population figure comes from `toBirdEvents()` in `lib/flock-ledger.ts`:
- the flock ledger
- feed per bird and feed conversion (`lib/feed-ledger.ts`)
- flock insights (`lib/flock-insights.ts`)

- Oriya's farm summary (`lib/oriya.ts`, under its restricted database role, which can now read `BirdMovement`)
- the dashboard's live birds and the flock summary (`lib/operations.ts`), and flock performance
  (`lib/poultry-performance.ts`), through `snapshotMovements()`

Before 1b, feed per bird and flock insights counted additions only. Oriya, the dashboard and flock performance counted
deaths and slaughter only, with no bird movements at all.

| Event | Record | Effect |
| --- | --- | --- |
| Birds placed | `Batch.initialChicks` | + |
| Added (bought, hatched in) | `BirdMovement` ADDITION | + |
| Moved between houses | `BirdMovement` TRANSFER | 0 (out of one house, into another) |
| Died / culled / missing | `MortalityEvent` DIED, CULLED, MISSING | − |
| Sent to slaughter | `SlaughterEvent.sentQuantity` | − |
| Refused alive by the processor and brought back | `BirdMovement` SLAUGHTER_RETURN (reference: the slaughter) | + |
| Sold live | `BirdMovement` LIVE_SALE (reference: the `SaleItem`, `liveBirds = true`) | − |
| Taken live for the household | `BirdMovement` HOUSEHOLD (reference: the `HouseholdConsumption`, `liveBirds = true`) | − |
| Split or merge, out | `BirdMovement` LINEAGE_OUT (reference: `FlockLineage`) | − |
| Split or merge, into an existing flock | `BirdMovement` LINEAGE_IN (reference: `FlockLineage`) | + |
| Split or merge, into a new flock | the new flock's `Batch.initialChicks`, with `derivedFromLineageId` | + (not new birds) |
| Sent to another farm | `BirdMovement` FARM_TRANSFER_OUT (reference: transfer reference) | − |
| Received from another farm | `BirdMovement` FARM_TRANSFER_IN (reference: transfer reference) | + |
| Refused by the other farm, confirmed back | `BirdMovement` FARM_TRANSFER_RETURN (reference: transfer reference) | + |

```
closing = placed + added + moved in + received + returned
        − died − culled − missing − sent to slaughter − sold live − household − moved out − sent to other farms
```

- **Dates:** every event counts on the date it happened (`date`). When it was recorded is `createdAt`. As-of figures
  use `date`.
- **Distinct kinds:** each kind keeps its own total (`liveSales`, `household`, `lineageOut`...). None is folded into
  losses.
- **Meat and eggs:** sales of meat or eggs come out of stock (`InventoryItem`), never out of the flock.
- **Paired movements:** a movement with a `referenceType` belongs to a split, merge, transfer, sale or slaughter. It can
  only be changed through that record (`/api/bird-movements` refuses), so its other half is never left unmatched.

## Split and merge (`FlockLineage`)

- **Split:** one source, one or more targets. **Merge:** several sources, one target. Each target is either existing
  or new.
- **Birds are moved, never created.** For each leg, the source gets LINEAGE_OUT and the target LINEAGE_IN, or a new
  target's placement equals the birds moved in.
- **Earlier records are never changed.** As-of counts before the date are unchanged.
- **New flocks:** a new flock keeps the birds' age, because its `hatchDate` is copied from the source (or the source's
  start date). Its chick cost is 0, because cost allocation between split flocks is a decision still open (below).
- **Refused, with nothing written:** moving more birds than a source had on the date, an inactive or other-farm flock,
  or a flock that is both source and target.

## Farm-to-farm transfers (`FarmTransfer`, birds and feed)

**Two ends.** Each farm keeps its own row:
- `SENDER` in the sending farm, `RECEIVER` in the receiving farm
- both share a readable reference, `TR-XXXX-XXXX`
- a unique index on `(reference, role)` allows at most one sender and one receiver anywhere

**No cross-farm writes.** Neither farm ever writes the other's rows. The other end's kind, quantity and status are read
by reference only, outside the transaction. Inside the transaction, the unique index decides every race:
- a receipt inserts the RECEIVER row
- a cancel inserts a CANCELLED marker into the same RECEIVER slot, kept in the sender's own farm
- whichever lands first wins

This works in the restricted database mode, which refuses cross-farm reads inside a farm transaction.

**States, as each farm sees them (`listTransfers`):**
- IN_TRANSIT: sent, not yet received
- RECEIVED
- PARTIAL
- REJECTED: received 0
- CANCELLED
- EXTERNAL: the other party is not on Flockence, so the transfer can never be matched

**Representation:**
- The sender's flock drops at dispatch.
- The receiver's flock rises by the number it accepted.
- A shortfall needs a reason (`DISCREPANCY_REASONS`):
  - REJECTED_RETURNED: those birds go back to the sender's flock once the sender confirms they arrived.
  - Any other reason (died in transit, miscount, lost): stays visible as `unresolved` on both ends. It is never
    erased and never counted twice.
- Across the network: `dispatched = received + returned + unresolved`, and in transit until received.
- Idempotency: dispatch uses a submission id; a second receipt by the same farm returns the first.

## Feed store (`FeedStockCount`)

**Counts.** A dated physical count of one feed is kept as entered (KG, LB or BAG with its stated kg; never an assumed
bag size) and in kg. Counts are never changed; a later count supersedes.

**Store reconciliation, between two counts of the same feed:**
```
book closing = opening count + purchases + transfers in − issued to pens + returned to store − transfers out
variance     = physical closing count − book closing
```

- **Spillage and leftovers** happen in the feeders after feed left the store, so they never change store stock.
- **Feed eaten** is a different, existing figure (`feederConsumption`). It is issued + yesterday's leftover − today's
  leftover − spillage − returned, and only on days the leftover was weighed; otherwise it is MISSING or UNVERIFIED.
  Feed issued is never labelled as eaten.
- **No opening count:** the period is NOT_RECONCILED, with no book figure and no variance. Never zero.
- **Variance reason:** a count that differs from the books by more than 0.5 kg or 1% needs a reason (spoiled, pests,
  miscount).
- **Feed transfers** use the same `FarmTransfer` pairing, in kg.

## Slaughter outcomes

```
sent = slaughtered + condemned + dead on arrival + rejected
```

This keeps Flockence's existing meaning: condemned is separate from slaughtered.
- **Rejected birds** need a reason (`REJECTION_REASONS`) and a disposition:
  - returned to the farm: they rejoin the flock (SLAUGHTER_RETURN)
  - destroyed at the facility
  - sold elsewhere
- **Counts versus meat:** birds slaughtered is a count of birds; meat is `dressedWeightKg` and the stock lot.
  `liveWeightKg` and `dressedWeightKg` are separate fields.

## Corrections

**Loss, feed purchase, feed use (1a).** `POST /api/records/void` moves the whole record into `VoidedRecord`, with who,
when and why, and writes an audit row. Totals follow at once. An offline replay cannot bring it back.

**Slaughter (1b).** `POST /api/records/void` with `entity: SlaughterEvent`:
1. Every stock lot it made must be untouched: same quantity, AVAILABLE, no other movement, sale or packing. Otherwise
   nothing changes and the user is told to correct the stock first.
2. Each lot gets an ADJUSTMENT movement (−quantity, `SLAUGHTER_CANCELLED`). The lot is kept at 0 as DISPOSED, never
   deleted.
3. The processing outputs and the slaughter move to `VoidedRecord`.
4. Birds the processor returned are voided.
5. The flock balance, projections, status and slaughter date are worked out again.

A repeat finds the cancellation and changes nothing.

**Live sale.** Cancelling the order (`/api/orders`, CANCELLED) voids its live-bird movements. A cancelled order that sold
live birds is not reopened; record a new sale instead.

**Split, merge, transfer.** A transfer is cancelled by the sender before receipt. Splits and merges have no undo yet
(below).

## Feature flag and APIs

**Behind `AGRIDATA_ENABLED`** (off by default), for owners and supervisors:
- `POST /api/flock-lineage`
- `GET`, `POST`, `PATCH /api/farm-transfers`: dispatch, receive, cancel, confirm-return
- `GET`, `POST /api/feed-stock`

**Not behind the flag** (ledger correctness):
- live sales (`liveBirds` on sale lines), live household use (`liveBirds`), and order cancellation returning live birds
- slaughter outcomes (dead on arrival, rejected) and slaughter cancellation

There are no new screens yet.

## Migrations

- `ops/postgres/add-record-integrity.sql` (1a), then `ops/postgres/add-ledger-gaps.sql` (1b). Both are additive and
  safe to run twice, and both are in `ops/release/switch-release.sh`. Rollbacks are in each file's header.
- New tables are in `farm-rls.sql` and `lib/farm-scope.ts` (`FARM_MODELS`, `FOREIGN_KEYS`).

## Open decisions

- **Splits:** chick cost and earlier costs between split flocks (now 0 on the new flock); undoing a split or merge.
- **Live sales on orders:** do live birds leave on the sale date even for orders not yet delivered? Currently yes,
  unless the order is cancelled.
- **Birds that die in transit:** they stay as `unresolved` on the transfer. Should they also count as mortality for
  national statistics?
- **Feed product matching:** store reconciliation matches feed by name (case-insensitive). Matching by `FeedProduct`
  id is better once every record carries one.

## Milestone 1c: data quality, census summary, publishing rules and sharing (switched off)

**Farm data page (`/farm-data`)**, for owners and supervisors:
- **Data quality** (`lib/farm-data.ts` `dataQuality`):
  - flocks that don't balance, and head-count gaps
  - birds by house that don't add up
  - missing daily checks in the last 14 days
  - feed never counted, or a count gap with no reason
  - records by provenance
  - the publishing rules, explained
- **Census summary** (`censusSummary`):
  - the holding (from the farm profile)
  - poultry by type, age band and sex, from the flock ledger
  - housing from profile pens and Pens-page pens
  - team by role
  - a list of what Flockence does not record

  It prints cleanly.
- **Data sharing:** shown only with `AGRIDATA_ENABLED`.

None of this shares anything.

**Publishing rules (`lib/publishing-rules.mjs`)**
- `aggregateFigure` publishes a total only when:
  - at least `minFarms` (5) farms contributed
  - no farm is more than `dominanceShare` (60%) of it
  - the period ended at least `publicationDelayDays` (90) ago
- **Hidden figures:** otherwise the figure is hidden, with the reason.
- **Labels:** every figure is labelled PARTICIPANTS and carries `METHODOLOGY_VERSION`.
- **Missing values:** never zero; they're counted as `farmsWithoutData`.
- **Programme limits:** a programme may tighten the rules, never loosen them below 3 farms, 80% and 30 days.

These thresholds are a floor for a small market, not proof of safety. Each programme's rules are set with the
recipient and reviewed.

**Sharing tables**
- **`SharingConsent`** (farm boundary): one farm's permission for one programme, for chosen datasets, with policy
  version, who granted it, when, expiry and withdrawal.
  - Never edited: a change closes the old row and adds a new one.
  - Farms grant consent to ACTIVE programmes only.
- **`PartnerOrganisation`, `SharingProgramme`, `PartnerAccessLog`** (server-wide, in `GLOBAL_MODELS`): read-only to
  farm sessions (`farm-tenant-access.sql` grants SELECT), written only by the platform admin as the owner role.
- **Opening a programme** (DRAFT → ACTIVE) needs both:
  - `AGRIDATA_EXTERNAL_SHARING=on`, after the legal review
  - an ACTIVE partner with an agreement reference

**Platform console › AgriData** (with `AGRIDATA_ENABLED`):
- Add partners and programmes.
- **Preview** what a programme would publish (consenting farms only), or **Dry run, all farms**, an internal test of
  the rules that never leaves Flockence.
- Every preview is logged.

**Partner portal:** not built. Its address will be `PARTNER_PORTAL_HOST` (any host the owner chooses). Partner sign-in,
API keys and portal pages come with the first signed agreement.

**Migration:** `ops/postgres/add-data-sharing.sql`, additive, in the release script.

## Milestone 1d: catalogue, analysis area, Farm Performance Intelligence, Oriya insights

**Data catalogue and metric registry (`lib/catalogue.mjs`, `GET /api/catalogue`)**
- **Datasets:** each one states:
  - its **grain** (what one record is)
  - keys, unit, source and frequency
  - which tables hold it
  - quality rules, limitations and allowed use
- **Metrics:** each one states its formula, its input datasets, its **level** and a version.
- **Levels:** FACT, CALCULATED, STATISTICAL (an association, never a cause) and FORECAST. They are never mixed.
- **Self-check:** `catalogueProblems()` checks the catalogue against itself in the tests.

**Analysis area (`FlockDayFact`)**
- **Grain:** one row per flock per calendar day, in farm time (`FARM_UTC_OFFSET`, default -04:00).
- **Built from:** the flock ledger, losses, feed (issued, and eaten only on days the leftover was weighed), daily-check
  water, live weighings, house sensors and outside weather (`lib/analytics.ts`, `lib/flock-day-rules.mjs`).
- **Grain safeguard:** sensor and weather readings are reduced to daily min, max and mean first, then joined. Hourly
  readings never multiply a day's feed (tested).
- **Missing data:** missing stays null. A day with no temperature reading is "unknown", not "cool".
- **Derived only:** nothing is entered into this table. It's rebuilt when older than 6 hours or on request
  ("Recalculate"), for active flocks and flocks closed in the last 120 days. The operational records stay the only
  source of truth.
- **Migration:** `ops/postgres/add-analysis-area.sql`.

**Farm Performance Intelligence** (Performance page, owners and supervisors; `GET /api/farm-performance`)
- **Per flock:**
  - live birds, mortality %
  - feed put out per bird per day, feed eaten per bird per day
  - FCR
  - daily-check coverage
  - hot days, and losses on hot days compared with other days (an association, needing at least 3 of each)
- **Every figure** carries its metric id, level, version, and what it needs when missing.
- **Trend:** a 30-day chart of live birds, deaths and hot days.
- **Own data only:** from the farm's own records; nothing is shared.

**Oriya insights (`POST /api/integrations/oriya/insights`)**
- **The narrow analysis service for Oriya:** the same signed farm link, replay protection and rate limit as the pen
  report.
- **What it returns:** only the linked farm's own performance figures, with each metric's definition, level and what's
  missing, plus a short `formatted` text.
- **What it never returns:** other farms, raw records, money, or shared data.
- **Plans:** free on every plan.
- **Existing Oriya links:** the pen report, push, provisioning and camera frames are unchanged.

## Milestone 1e: cycle results, cost per kg, early warnings, scheduled weather

**Scheduled weather** (`lib/weather.ts` `runAllWeather`)
- **What:** every farm that pinned its location gets an outside weather snapshot at most hourly, from the server's
  10-minute timer, so the analysis area has each day's weather even when nobody opened it.
- **Needs:** `WEATHER_API_KEY`.

**Flock cycles** (`lib/flock-cycle.ts`, `GET /api/flock-cycles`, Performance page). For each flock (active, and
finished in the last two years):
- **Placement:** date, birds, breed, hatchery.
- **Results:** livability, mortality, cycle FCR, average live weight and EPEF (broilers).
  - **Cycle FCR** = all feed put out ÷ all live weight produced (sent to slaughter, plus live birds × latest weight).
  - **EPEF** = livability % × live kg ÷ (age × FCR) × 100.
- **Slaughter:** sent, slaughtered, condemned, dead on arrival, refused alive, and dressed yield.
- **Costs:** chicks, feed (feed-use cost, or purchases for the flock), bedding, flock expenses, slaughter, transport,
  and a share of farm-wide costs.
  - **Cash cost** = what was paid.
  - **Full cost** = economic costs only (`Expense.economicCost`), with transport at `max(cash, economic)`.
  - **Farm-wide costs** (expenses and transport with no flock) are split between the flocks on the farm that day:
    equally for `EQUAL_ACTIVE_BATCH`, otherwise by live birds.
    - The split is cent-exact (largest remainder).
    - A cost on a day with no flock is charged to nobody, and is shown.
- **Cost per kg:** cash and full cost divided by dressed kg, or by estimated live kg before slaughter. Unpaid labour is
  not recorded, so it's listed as missing.
- **Revenue and margin:** sales lines and household value linked to the flock, and the margin over cash cost.
- **Comparison:** an active flock is compared with the farm's own finished flocks of the same type, each average with
  the number of cycles behind it.
- **Missing inputs** are listed, never filled. A flock from a split or merge has no chick cost yet; that's an open
  decision.

**Early warnings** (`lib/economics-rules.mjs` `earlyWarnings`). Facts about the farm's own records, never a diagnosis,
judged on the latest day that has records:
- **Water:** 20%+ below the 3 recorded days before.
- **Deaths:** at least double the 7-day average, and at least 0.1% of birds.
- **Feed:** 25%+ below the 3 days before.
- **Heat:** a hot day (32 °C+) with losses above average. Shown as happening together, not as the cause.

## The owner's decisions on the poultry ledger (Dec 2026), following industry practice

1. **Costs follow the birds through splits and merges (cost-pool method).**
   - At each leg, the source's costs to date move to the target in proportion to the birds moved
     (`splitCostTransfers`).
   - Costs to date = chick cost, plus other costs spread by bird-days.
   - Merges add the pools together. The transfers always sum to zero.
   - Shown in the cycle report as `splitTransferCashMinor` and `splitTransferFullMinor`.
2. **Reversing a split or merge** works only while nothing was recorded on its flocks since (`reverseLineage`).
   - The legs are voided, with a reason.
   - Flocks it created are removed and kept whole in `VoidedRecord`.
   - `FlockLineage.reversedAt` records it.
   - Once later records exist, a split or merge back is recorded instead.
3. **Live birds on an order leave the flock when it is out for delivery or completed** (transfer of control, as in
   IFRS 15) (`syncLiveSale`).
   - Before that they are reserved (`reservedLiveBirds`).
   - Going back to an earlier status, or cancelling, returns them.
   - Sales recorded as completed in the past leave on the sale date.
4. **Birds that die on the road are dead on arrival:** a transit loss of the sender's dispatch, kept out of either
   flock's on-farm mortality.
   - Transfers show `deadOnArrival` separately.
   - Only miscounts and losses stay "unresolved".
   - Confirmed returns stop being unresolved.

Migration: `ops/postgres/add-ledger-defaults.sql` (the three reversal columns on `FlockLineage`).
