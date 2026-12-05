# Institutional readiness (architecture note)

Directive §58. **Nothing here authorises** government accounts, new institutional permissions, cross-farm access, public farm records, external APIs, automated regulatory submissions or certification claims. Tenant isolation stays as it is.

## What already exists (verified in code)

- **AgriData Studio** (`/studio/*`, `lib/studio*.ts`): a separate partner shell with partner organisations, members, domains, sessions and an access log (`PartnerOrganisation`, `PartnerMember`, `PartnerAccount`, `PartnerSession`, `PartnerAccessLog`).
- **Consent-based sharing** (`SharingProgramme`, `SharingConsent`, `lib/data-sharing.ts`, `/farm-data`): farms opt in; covered by `tests/data-sharing.db.mjs`.
- **Official statistics** (`OfficialImport`, `OfficialObservation`, `lib/official-stats*.ts`, `/studio/official`).
- **Farm-day facts** (`FlockDayFact`, versioned by `FLOCK_DAY_VERSION`) as the reconciled per-flock daily series that aggregate views read.
- **Census summary** (`/api/census-summary`).

## Principles for any future institutional view

1. **Data ownership and consent**: a farm's records leave its tenant only through an explicit, revocable `SharingConsent` for a named programme and purpose.
2. **Provenance**: every shared figure carries its formula id and version (`lib/formula-registry.mjs`), reporting period and data status (recorded, calculated, estimated).
3. **Aggregation before exposure**: institutions see aggregates with small-cell suppression; never row-level farm records without a separate legal basis.
4. **Reporting periods**: calendar day in the farm's time zone; periods with incomplete data are flagged, not filled.
5. **Authorisation**: partner roles stay separate from farm roles; access is logged (`PartnerAccessLog`).
6. **No re-entry**: institutional figures are computed from the farmer's normal records only.

## Open questions for the owner (not blocking current work)

Which institutions, which legal basis per jurisdiction (Barbados first?), suppression threshold, and retention period for shared aggregates.

## Future government-dashboard architecture (Phase 14 note, 2026-12-04)

This is a plan only. Building any of it needs the owner's approval: directive §58, and §78 item 7 for new institutional permissions or external data sharing.

### Layers, from the farm outwards

1. **Farm records (inside the farm's tenant).** The farmer's normal entries: flocks, losses, feed, eggs, harvests, health cases and stock. Row-level security keeps each farm separate (`runAsFarm`, `farm-tenant-access.sql`); `tests/farm-isolation.db.mjs` covers it.
2. **Reconciled facts (still inside the tenant).** Flockence's own calculations, each with a formula id and version in `lib/formula-registry.mjs`:
   - flock-ledger live birds;
   - feed and egg ledgers;
   - `FlockDayFact` (derived and rebuildable).
   A figure whose records do not add up is "not known", never 0, and Farm data → Data quality names the records behind it.
3. **Programme extract (leaves the tenant only with consent).** For a named `SharingProgramme`, only farms with an active `SharingConsent` contribute, and only the measures that programme lists. The extract carries:
   - the reporting period;
   - formula id and version;
   - data status (recorded, calculated, estimated);
   - a completeness flag.
4. **Aggregation and suppression.** Figures are combined by area and period. Any cell with fewer farms than the suppression threshold is withheld. Row-level farm records are never exposed through this path.
5. **Institution view (AgriData Studio).** Partner accounts are separate from farm accounts (`PartnerAccount`, `PartnerSession`). Every read is logged (`PartnerAccessLog`). Studio already uses the shared presentation system and its charts.

### Rules any future build must keep

- **Ownership:** the farm owns its records; an institution receives an aggregate under a consent the farm can withdraw. Withdrawing stops future extracts.
- **Consent:** one consent per programme and purpose, shown to the farmer in plain words, revocable in Farm data → Sharing.
- **Provenance:** every published figure states its formula id and version, its period and its status. A forecast is labelled as a forecast.
- **Reporting periods:** calendar days in the farm's time zone (America/Barbados by default), rolled up to week, month, quarter and year. A period with missing farm-days is flagged, not filled in.
- **Privacy:** no names, addresses or exact locations leave the tenant, and money figures are published only as aggregates.
- **Authorisation:** institution roles never grant farm access. There are no cross-farm reads, and nothing is submitted to a regulator automatically.
- **No re-entry:** every figure comes from records the farmer already keeps.

### Data definitions for institutional reporting (§58 list)

| §58 measure | Source in Flockence | Formula / rule | Ready today? |
|---|---|---|---|
| Registered farms | `Farm` (active farms on the server) | count | Yes. Areas are not stored (see below). |
| Verified poultry populations | Flock ledger live birds, by flock and house | `flock.live_population` | Yes. Flocks whose records do not add up are counted as "not known". |
| Broiler production | `SlaughterEvent`, `ProcessingOutput` | `broiler.processing_yield`, `broiler.cost_per_kg` | Yes |
| Layer production | `EggCollection` and ledger hens | `layer.hen_day_percent`, `layer.hen_housed_output`, `layer.eggs_per_hen_housed` | Yes |
| Egg production | `EggCollection` (saleable and graded), packing lots | `layer.saleable_eggs`, `layer.per_dozen_saleable` | Yes |
| Meat production | `ProcessingOutput` (dressed weight and cuts) | `broiler.processing_yield` | Yes |
| Regional agricultural capacity | Pens and houses (area and stocking ceilings) | `housing.stocking_density` | **Partly.** Capacity exists per farm, but farms have no stored parish or area (only a weather map pin). A structured area per farm would be a schema change needing approval. Official statistics already use `BB-01`…`BB-11`. |
| Animal health trends | `HealthCase` (statuses), treatments and withdrawal | counts by status and period | Yes, as counts; no diagnosis is inferred from Farm Vision. |
| Feed requirements | Feed ledger and per-bird-day use | `feed.per_bird_day`, `feed.coverage_days` | **Recorded use: yes.** Forecast need waits for the real-data backtest (D-20). |
| Food supply information | `InventoryItem` (eggs, meat) and sales | stock on hand by product | Yes |
| Traceability | `/trace`, packing and processing lots | lot lookup | Yes, inside the farm. Outside it only with a separate authorisation. |
| Agricultural economic indicators | Finance overview (cash basis, §46b) | `finance.shared_cost_allocation` | Inside the farm only. Publishing needs the owner's policy decision (§78 item 5). |

### Open owner decisions before any institutional build

- Which institutions, and the legal basis in each jurisdiction (Barbados first?).
- The suppression threshold (for example, at least 5 farms per cell).
- How long shared aggregates are kept.
- Whether to add a structured parish or area to each farm.
