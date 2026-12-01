# Flockence AgriData Exchange: pressure test and refined brief (2026-11-30)

The owner's proposal is a national, consent-governed agricultural data exchange, built on Flockence and starting with
Barbados poultry. This document:

1. checks the proposal against the Flockence code as it is on `main` (`566c580`)
2. stress-tests it: what breaks, what is premature, what is missing
3. gives a refined first-release scope
4. gives a refined build prompt for Claude Code, at the end

## Verdict

**Keep the vision. Change the first build.**

The proposal's eight risks and its statistical principles are right:
- inventory from events
- feed consumption from stock
- cash versus full economic cost
- quality labels on every figure
- participant totals are never national totals

But the build prompt describes Flockence as if most of this does not exist yet, and asks for six phases, fifteen
deliverables and a national dashboard from one session. Given that prompt, an AI builder would most likely create a
second ledger next to the one Flockence already trusts. That produces two sources of truth for bird and feed numbers,
which is the exact failure the proposal is trying to prevent.

**What the first release should be:** make the farm records Flockence already keeps auditable and complete enough to
aggregate. Add a consent ledger that shares nothing until a real programme and a legal review exist.

## 1. What Flockence already has

The proposal's "Phase 1 and 2" largely exists. It must be extended, not rebuilt.

| Proposal asks for | Already in Flockence | Gap |
| --- | --- | --- |
| Bird inventory from events | `lib/flock-ledger.ts`: placed (`Batch.initialChicks`) + `BirdMovement` ADDITION − `MortalityEvent` (died, culled, missing) − `SlaughterEvent.sentQuantity`. Head counts are observations; calculated counts are rebuildable projections. | **Live-bird sales and household use:** not found in the ledger (confirm). **Flock split/merge:** no lineage. **Transfers:** house-to-house only, never farm-to-farm. |
| Corrections, not overwrites | `BirdMovement` is voided with a reason, never deleted. `AuditLog` exists. | The same void-and-supersede pattern is not applied to mortality, feed, slaughter or sale records (check each route). |
| Feed: purchased ≠ consumed | `lib/feed-ledger.ts`, `FeedPurchase` (bag size, bags), `FeedUsage` (issued, returned, spilt), `FeedProduct`, `FeedMeasure`. | No counted opening or closing stock. The code itself says the store figure is "stock bought through Flockence". No farm-to-farm feed transfer. |
| Slaughter and yields | `SlaughterEvent` (sent, slaughtered, condemned, live and dressed kg, dressed definition), `ProcessingOutput`, `TransportEvent`. | No dead-on-arrival or rejection reasons. One slaughter belongs to one flock, so mixed-flock lots are not possible. The processor's own record is not linked. |
| Transactions | `Sale` / `SaleItem` (quantity, kg, unit price in minor units, flock link), `Customer`, `Supplier`, `InventoryMovement`. | No sales channel, product class or currency per line. |
| Units | Feed bag sizes, `FeedMeasure`, kg fields. | Original entry versus canonical value is not kept everywhere. |
| Provenance | `createdAt` on rows; Farm Vision keeps the model's answer apart from the farmer's label. | No provenance class (self-reported, document, partner-matched, AI-proposed and confirmed). |
| Duplicates | The offline outbox replays idempotently (per the handoff). The Oriya and Aura integrations have their own checks. | No general idempotency key on the create routes. |
| Tenancy and access | Farm is the tenant. Row security and a restricted runtime role exist. Roles are owner, supervisor, farm hand, read only, plus pen access. There is a platform console across farms (#82). | A user belongs to exactly one farm (`User.farmId`, globally unique email). There is no operator, holding or site above the farm. |
| Consent | Oriya link, Farm Vision image-sharing setting, data export, farm deletion. | No dataset, recipient or purpose permission model. |

## 2. Stress test

### A. Things that would break or mislead

1. **A parallel ledger.**
   - The prompt specifies a generic "agricultural event ledger" with its own quantities and units.
   - Built beside `MortalityEvent`, `FeedUsage` and `SlaughterEvent`, every number would exist twice, and the two copies would drift.
   - **Fix:** no new write path for poultry events. Extend the existing tables (void, supersede, provenance, recorded-at) and build exchange datasets as read-side projections that can be rebuilt from them.
2. **Live birds that leave without a record.** If live sales and household use do not reduce the flock, every later count is too high. Close this before any aggregate is trusted.
3. **Farm-to-farm transfers only cancel when both ends are matched.**
   - If the other farm is not in Flockence, the transfer is a sale or purchase with an outside party.
   - If it is, both ends need one shared transfer reference.
   - Without pairing, a national total either double counts or loses the birds.
4. **"Independently verified" with no verifier.**
   - Nobody independent checks records today, so the label would be empty or, worse, applied loosely.
   - Real verification available now is cross-party matching: the farm says 500 sent, the processor says 497 received. Documents (invoices, slaughter slips) are evidence, not verification.
   - **Labels to start with:** self-reported, document attached, partner-matched, AI-proposed and confirmed, calculated.
5. **Feed reconciliation without stock counts.** The proposal's formula needs opening and closing stock. Flockence has no stock count, so "feed consumed" would still really mean "feed issued". Add a dated stock count first.

### B. Things that are premature

6. **Too few farms for statistics to exist.**
   - Small-cell suppression (for example, no figure from fewer than 5 farms, and none where one farm is more than about 60% of the total) is correct. With a handful of farms, it suppresses almost everything.
   - Poultry in a small market tends to be concentrated in a few large integrated producers; check how true that is
     for Barbados. Where it is true, a dominance rule matters as much as a minimum count, or a large producer's
     figures can be read back from the total.
   - Until roughly 15 to 20 comparable farms take part, the honest outputs are each farm's own data-quality view and anonymous benchmarks at most.
7. **A participant registry for everyone.**
   - Hatcheries, importers, wholesalers, retailers, government and research participants have no users, data or agreements yet.
   - Modelling all of them now creates tables nobody fills. Model farms and the first counterparty that has real data (processors), and keep the participant type open-ended.
8. **The import and foreign-exchange model.** There is no customs data feed, agreement or credential. "Prepare the architecture" here produces dead code. Keep it in the roadmap and out of the build.
9. **Government and research APIs.** No agreement, recipient or legal basis exists yet. Build the permission ledger (who may get what, for what purpose, until when) and a manual, logged export first. A partner API comes after the first signed agreement.
10. **Standards compliance.** FAO, WOAH, GS1 and SDMX are right as references. For now, use them for vocabulary only (CTE/KDE naming, holding and establishment terms). An SDMX export is a Phase 5 task.
11. **Operator, holding and site above the farm.**
    - This touches sign-in, row security, export and every query scoped by farm.
    - It is a big, risky change for a need no current farm has.
    - **For now:** add a site list under `Farm` and leave `User` → `Farm` alone. Plan the operator layer as its own migration with a rehearsal on a restored database.

### C. Legal and commercial gaps

12. **Data Protection Act, 2019.**
    - Most poultry production data is business data. For sole traders and family farms it is also personal data.
    - For day-to-day records Flockence is a processor. Once it aggregates and publishes, it becomes a controller of those datasets, which may need registration.
    - This is a gate before any external sharing, not a task for later. The proposal is right; keep it a gate.
13. **Fair Competition Act.** Sharing prices and production plans among competitors is the classic risk. Rules before any price statistic leaves a farm:
    - publish with a delay (for example a full quarter)
    - publish ranges or indices rather than raw prices
    - apply minimum count and dominance rules
    - never show forward plans
    - never offer a live competitor feed
14. **Who pays and who benefits.**
    - **Farmers:** they need a reason to share. Benchmarks need many farms; a free data-quality check and easier record keeping do not.
    - **Government:** no buyer or partner has been identified. BARMIS already covers marketplace and farm management on paper.
    - **Positioning:** a data and technology partner to BARMIS and the census, not a rival registry.
    - **First step:** before a national build, a letter of intent or a pilot agreement with the Ministry or the Barbados Agricultural Development and Marketing Corporation, plus a written methodology the statistical service has seen.
15. **The census (from the Ministry's fact sheet and the GIS notice the owner supplied).**
    - **Status:** the 2025 Census of Agriculture pilot ran 14 to 17 July 2025, to test the questionnaire and IT before
      the full national count. The last census was in 1989. The FAO supports it; the Ministry (or statistical office)
      runs it.
    - **Confidentiality:** answers are confidential, published only in aggregate, and "never shared nor sold". So
      Flockence will never receive census data, and census lists cannot be used to measure Flockence's coverage.
      Coverage has to be measured against published census totals once they appear, by parish and type of holding.
    - **It is compulsory.** Refusing or giving wrong information is an offence. The questions overlap with what
      Flockence already records:
      - animals by age and sex
      - animal housing capacity
      - buildings and their condition
      - land use
      - household and employee labour
    - **The opportunity:** a "census-ready farm summary" that a farmer can print or show the enumerator, built from
      their own records. It is useful on day one, needs no data sharing, and supports the Ministry's census rather than
      competing with it.
    - **Position:** the census is the national structural snapshot every ten years. Flockence is the continuous
      operational record in between. Results and the full-rollout date still need confirming with the Ministry
      (535-5100).
    - **BARMIS:** its page lists the marketplace as phase one, and market information and farm management as phase
      two, with no dates or API.

### D. Problems with the build prompt itself

- **Scope and stop conditions contradict.** It says "do not stop after a proposal" but asks for 15 deliverables and 6 phases. A single run would end with many half-built modules, which is the outcome the proposal warns against. Give one milestone with acceptance tests, then stop.
- **Rules that work against each other:** "build the government API foundation" versus "do not activate"; "legal review required" versus "continue into implementation". Separate what is built from what is switched on.
- **It conflicts with the repo's own working agreement (`AGENTS.md`):** GitHub is the source of truth, no local app checkout as the normal workflow, nothing deployed without the owner, and the live VPS is the reference for checks.
- **Small errors:** the branch name has a stray space (`feature/agr idata-…`). The Next.js version is right (16.4.6 on `main`).

## 3. Refined first release: "Poultry records you can aggregate"

Three milestones, each one PR, each shippable on its own behind `AGRIDATA_ENABLED`.

**1a. Record integrity**
- Void-and-supersede (reason, who, when, replaced-by) for mortality, feed purchases, feed use, slaughter and sale lines, as `BirdMovement` already does. No hard deletes of these records.
- `occurredAt` versus `recordedAt` on each of them, where missing.
- A provenance class on each of them.
- An idempotency key on their create routes, shared by offline replay and Oriya.
- **Tests:** a corrected record changes the ledger once; a replayed request creates one row; voided rows stay readable.

**1b. Close the ledger gaps**
- **Live birds and household use:** live-bird sales and household use reduce the flock in `lib/flock-ledger.ts`, if they don't already.
- **Split and merge:** flock lineage, a source-to-target link with bird counts, so totals are unchanged.
- **Farm-to-farm transfers:** a paired transfer reference, so both ends match or the transfer is flagged.
- **Feed stock counts:** dated counts, and the proposal's consumption formula with a "not reconciled" state.
- **Slaughter:** dead on arrival and rejection reasons.
- **Tests:** the proposal's stress scenarios that touch these. The final section of the prompt below lists them.

**1c. Consent ledger and the farm's own data-quality view**
- **Data Sharing Centre:** programmes, dataset categories, recipient, purpose, policy version, grant, expiry, withdraw, history.
  - It ships with **no external programme active** and says so plainly.
- **Data quality (per farm):**
  - flocks whose numbers don't balance
  - feed not reconciled
  - missing days
  - records by provenance
  - what would be suppressed if shared
  - This view is useful to the farmer on day one.
- **Aggregation library:** count and dominance suppression, publication delay, a participant-versus-national label and a methodology version, with tests. It is used by an admin-only preview, not published.

**Also early, needing no sharing:** a census-ready farm summary for each farm, built from its own records (see 2C, point 15).

**Not in the first release:**
- import and foreign-exchange data
- government or partner APIs
- an SDMX export
- the operator, holding and site layer
- other sectors
- public dashboards

Each needs real data, a counterparty or a legal decision first.

**Before any external sharing (gates):**
1. a legal review of the Data Protection Act and Fair Competition Act points above
2. a written statistical methodology
3. a signed pilot agreement naming the recipient and purpose
4. enough farms to pass suppression

## 4. Refined build prompt

Give this to Claude Code with the repository open, on branch `feature/agridata-foundation`, one milestone at a time.

```text
PROJECT: Flockence AgriData Exchange, first release ("poultry records you can aggregate")

Role: senior engineer on the Flockence codebase (Darkside246/flockence, Next.js 16, Prisma 6, PostgreSQL with farm
row security). Read AGENTS.md and docs/AGRIDATA_EXCHANGE_BRIEF.md first and follow them.

Goal: make the poultry records Flockence already keeps auditable and complete enough to aggregate later, and add a
consent ledger that shares nothing yet. This is the foundation for a consent-governed agricultural data exchange
(Barbados first). It complements the Ministry's BARMIS and the agricultural census; it does not compete with them.

Ground rules
- Extend the existing records; do not create a second ledger. Bird numbers come from lib/flock-ledger.ts
  (Batch, BirdMovement, MortalityEvent, SlaughterEvent, BirdCount); feed from lib/feed-ledger.ts (FeedPurchase,
  FeedUsage, FeedProduct, FeedMeasure); sales from Sale/SaleItem. Any exchange dataset is a read-side projection that
  can be rebuilt from these.
- Keep User → Farm as it is. No operator/holding layer in this release.
- Missing is never zero. Self-reported is never "verified". A participant total is never a national figure.
- Money stays in minor units or Decimal, never float. Keep the original entry (e.g. 2 bags of 30 kg) and the
  canonical value (60 kg).
- Every change behind AGRIDATA_ENABLED (off by default). Existing screens and the Oriya integration keep working.
- Additive migrations only, each with a note in docs/PRODUCTION_DATABASE_MIGRATION_BASELINE.md style. No production
  access, no secrets printed or committed, no deploy.
- Do one milestone per pull request, with tests, then stop and report what is done, what is not, and what needs a
  human or legal decision. Do not start the next milestone without being asked.

Milestone 1a: record integrity
- Void-and-supersede (voidedAt, voidReason, voidedByUserId, supersededById) for MortalityEvent, FeedPurchase,
  FeedUsage, SlaughterEvent and SaleItem, following BirdMovement. Remove hard deletes of these through the API.
- occurredAt vs recordedAt where missing; provenance enum on each: SELF_REPORTED, DOCUMENT_ATTACHED,
  PARTNER_MATCHED, AI_PROPOSED_CONFIRMED, CALCULATED.
- Optional idempotency key on their create routes (unique per farm), used by the offline outbox and Oriya.
- Ledgers ignore voided rows. Tests: correction changes totals once; replay creates one row; history stays readable;
  another farm's ids are refused.

Milestone 1b: ledger gaps
- Confirm whether live-bird sales and household use reduce the flock; if not, make them ledger events.
- Flock split and merge with lineage (source flock, target flock, birds) so totals are conserved.
- Farm-to-farm transfer with a shared transfer reference; an unmatched end is flagged, never counted twice.
- Dated feed stock counts; consumption = opening + receipts + transfers in − closing − transfers out − wastage, with
  a "not reconciled" state when a count is missing. Feed transfers between farms.
- Slaughter: dead on arrival and rejection reasons, kept apart from condemned and slaughtered.
- Tests for: placement, partial mortality, several slaughter dates, split, merge, house transfer, farm transfer
  (matched and unmatched), live sale, correction of last month, duplicate submission, several bag sizes, partial
  delivery, stock carried forward, wastage, wrong stock count, dead on arrival, rejected birds, live vs dressed kg.

Milestone 1c: consent ledger and data quality
- Data Sharing Centre (owner only, phone-first, existing design system): programmes, dataset categories, recipient,
  purpose, policy version, granted by and when, expiry, withdrawal, history, download of the farm's own data.
  Ships with no external programme active and says so. Using Flockence never depends on it.
- Farm data-quality view: flocks that do not balance, feed not reconciled, missing days, records by provenance.
- lib aggregation rules: minimum contributors (configurable, default 5), dominance rule (no contributor above a
  configurable share, default 60%), publication delay, "participant total" label, methodology version. Tested; used
  only by an admin preview. Nothing is published or sent outside Flockence.

Not in this release: imports and foreign exchange, government or partner APIs, SDMX export, operator/holding/site
layer, other sectors, public or national dashboards. Note anything you would prepare for them in the report instead.

Deliverables per milestone: the PR, tests passing (npm test, typecheck), migration notes, and a short update to
docs/AGRIDATA_EXCHANGE_BRIEF.md "Status" listing done, not done, and decisions or legal questions for the owner.
```

## Status

- 2026-11-30: brief written. Nothing built.
- **Legal:** review not started.
- **Ministry:** not contacted.
- **Census:** pilot held July 2025 (Ministry fact sheet and GIS notice). Full rollout date and results not yet confirmed.
- **Milestone 1a (record integrity):** PR #99.
  - Cancelling a loss, feed purchase or feed use moves the whole record to `VoidedRecord`.
  - Records carry a provenance label.
  - Database tests for cancelling, rollback and farm isolation were added; they caught two bugs, both fixed.
  - Waiting on CI and review.
- **Milestone 1b (ledger gaps):** PR #101, stacked on #99, for issue #100.
  - Built: live sales and household use; flock split and merge; paired farm transfers of birds and feed; feed stock
    counts with store reconciliation; slaughter dead-on-arrival and rejected birds; slaughter cancellation with stock
    reversal.
  - Database tests run in CI in normal and restricted (row-security) modes.
  - Not built: screens; undoing a split or merge.
  - Open decisions are in `docs/AGRIDATA_LEDGER.md`.
- **Milestone 1c:** not started.
