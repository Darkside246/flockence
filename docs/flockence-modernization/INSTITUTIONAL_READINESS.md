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
