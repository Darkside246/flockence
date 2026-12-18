# 19 Government portal audit

Portal directive §6–§7, §16, §24, §27. Subject: AgriData Studio as a government partner would use it, on main
`e6f64d2`. Method: code reading, the Studio's own unit tests, and three tests written for this audit against
`lib/studio-rules.mjs` `runQuery` with synthetic rows (30 §2). The real Studio was **not** opened with real farm data:
no partner account or consenting farm was available to this audit (blocker B1, §5).

## 1. Findings

| ID | Pri | Finding | Evidence | Status |
|---|---|---|---|---|
| **G1** | **P0** | **Hidden figures can be worked out by subtracting two published figures.** The query API accepts any start and end day and any subset of parishes or production types. Each figure passes the rules on its own; the rules never look at what other queries already released. Three cases were run: (a) *Saint Philip + Saint Lucy* minus *Saint Philip* gave Saint Lucy's losses exactly (279), although asking for Saint Lucy alone was refused as "too few farms"; (b) 1–31 March minus 1–30 March gave one day's losses (23), although that day alone was refused as "one farm dominates"; (c) in a by-parish table, two hidden parishes of 2 farms each were released together as *total − shown* (72, from 4 farms, below the 5-farm rule). | 30 §2 tests D1–D3; `checkQuery` and `runQuery` in `lib/studio-rules.mjs` | **Verified** in the engine; not tried through the live API (no account) |
| G2 | P1 | **Consent reaches back in time.** A programme counts every historic day of a farm whose consent covers the dataset *today*: `consentCovers(c, dataset, new Date())`, then all facts in the period. A farm that joins in December 2026 contributes its 2024 records. This may be what farms agreed to, but the consent screen does not say so. | `lib/studio.ts` `loadRows` | Verified in code; owner and legal decision (25 §3) |
| G3 | P1 | **The audit log cannot show an attack like G1.** `PartnerAccessLog` keeps actor, programme, dataset and the number of figures shown and hidden, not the query (period, filters, breakdown). | `studioQuery` | Verified |
| G4 | P1 | **Data freshness depends on farm activity.** `FlockDayFact` is rebuilt when a farm opens Performance or Flock cycles, an Oriya integration asks, or an alert round runs; there is no scheduled rebuild for all farms. A quiet farm's facts can be weeks old, and the Studio cannot tell "no deaths" from "not rebuilt". | `lib/analytics.ts` `rebuildAnalysisArea` (needs a farm session), callers listed in 30 §4 | Verified in code |
| G5 | P2 | **Viewers can run any query.** Viewer is described as "dashboards and exports", but `/api/studio/query` checks only that the person may read, so a viewer can post any query, including G1's. The difference is in the screens only. | `app/api/studio/query/route.ts`, `studioAccess(request)` with `write=false` | Verified in code. **Accepted** by the owner (18 Dec): since PR #209 every answer is protected, so viewers keep their pages |
| G6 | P2 | **Steward dry run uses every farm, including farms that never consented.** Figures are still suppressed and logged as `STUDIO-INTERNAL`, and stewards are Flockence staff; but it is processing for a purpose farms were not asked about. | `parseScope` → INTERNAL; `loadRows` with no consent filter | Verified; owner and legal decision (25 §3) |
| G7 | P2 | **"Not recorded" parish is a group like any other.** Farms without a parish in their profile form their own group, often small, and the group name says the farm did not give a parish. | `DIMENSIONS`, `groupOf` | Verified |
| G8 | P2 | **Rate limit allows about 600 reads per 15 minutes per person**, enough to automate G1 across every parish and day. | `studioAccess` | Verified |
| G9 | P2 | Participation is not shown as coverage. Figures say "PARTICIPANTS" and the number of contributing farms, but not what share of known farms or birds they are, so a user may read them as national. | `runQuery` `coverage` | Verified (no registered-population source exists, 26 §2) |
| G10 | P3 | Proposed sidebar (Overview, Production, Geography, Health, Food Security, Economics, Data Explorer, Reports, Data Quality, Settings) vs today's (Overview, Explorer, Dashboards, Catalogue, five topics, Official statistics, Quality, Publishing, Audit, Help). Health, Food Security and Economics have **no data** behind them today. | `components/studio/studio-shell.tsx` NAV | Verified |

## 2. Capability classification (directive §28)

| Capability (directive §7) | Class | Note |
|---|---|---|
| National overview with KPIs, trend, parish map | Already implemented | Studio Overview; "national" must read "participating farms" (G9) |
| Production intelligence (live birds, losses, feed, slaughter, dressed weight) | Already implemented | 7 measures (24) |
| Geographic intelligence (parish choropleth, parish table) | Partially implemented | Parish only; no finer level is safe (23) |
| Expected production / placements / harvest timing | Dependent on data that exists but is not aggregated | Placements and expected harvest dates exist per flock; not yet measures (24 §3 candidates) |
| Animal health and biosecurity | Dependent on unavailable data | Health cases exist per farm but are not in any consented dataset; reportable-disease data belongs to the Veterinary Services, not Flockence |
| Food security | Dependent on unavailable data | Needs imports, consumption and official production; only official trade imports can be loaded today (`/studio/official`) |
| Economic intelligence (prices, costs) | Not currently justified | `SALES_PRICES` dataset exists but no measure; competition and confidentiality review first (docs/AGRIDATA_STUDIO.md decision 5) |
| Data quality and reporting coverage | Partially implemented | Governance page counts farms with facts and parishes; no completeness by period (26) |
| Feed demand forecast | New | Baseline method in 27; needs 24 months of history first |
| Insights panel | New | Rules in 20 §3 of the directive → 27 §5 |
| Reports | Partially implemented | Browser print and SDMX exports; no report document (29) |
| Data Explorer, dashboards | Already implemented | Must be fixed for G1 before any partner gets access |

## 3. What is already good (Verified)

- Farm-level rows never leave the server; browsers send a checked query object, never SQL.
- Missing values are never zero (`aggregateFigure` counts them separately).
- Rates are built from published totals, bird-weighted, never averages of farm percentages (`RATIO` kind).
- Live birds are a level averaged over days, never summed across months.
- Every hidden figure carries a reason in words; exports carry SDMX confidentiality codes and never a value.
- Partner identities cannot reach farm routes; the portal host serves no farm API.

## 4. Recommendations (to 34)

1. **G1 fix (P0), before any partner is given access: protected months.** Restricting queries to whole months
   and one parish or all is **not enough**: tested (30 D5), a hidden March was recovered as quarter − January −
   February. Suppression has to be decided once for a whole table, not per question. The owner's requirement (18 Dec)
   is that partners can pull data whenever they need it, with no release calendar. Design (built in PR #209): each
   programme month is **frozen** the first time any question needs it after its publication delay. The rules are
   applied to every cell of month × parish × production type, with all totals and the quarter and year that month
   closes, and extra cells are hidden until no hidden figure, and no hidden group along a total, can be solved from
   everything shown (checked by solving the equations). Frozen months never change, so answers asked at different
   times can't be subtracted. Every partner answer is a sum of shown cells; day ranges become whole months. Stewards
   keep the live engine for dry runs. Cost: no day-level periods for partners; a farm that joins counts from the next
   frozen month; late corrections don't reach frozen months. Alternatives considered: fixed query shapes alone (fails
   D5); fixed quarterly releases (rejected by the owner: partners must pull any time); random noise (hard to explain,
   totals stop adding up); a query budget (kept as an extra, G8, not a fix). Proof: 33 T1–T3, now in
   `tests/studio-protect.test.mjs` on PR #209.
2. Log the checked query with each access (G3).
3. A nightly rebuild of facts for all farms with active or recent flocks, with a "facts as of" date per farm, so a
   figure can say how fresh it is (G4).
4. ~~Viewers query only the saved dashboards shared with them (G5).~~ Not done, by the owner's decision (18 Dec): with protected months a viewer's questions are as safe as an analyst's. A scope that isn't the partner's own is now refused with 403 and logged (PR #210).
5. Owner and legal decisions on G2 and G6 (25 §3).

## 5. Blockers

- B1: no partner account, programme or consenting farm was available to this audit, so nothing was tried through the
  live API; whether any exist in production was not checked.
- B2: no registered-population source (how many poultry farms and birds Barbados has), so coverage cannot be stated.
- B3: legal review under the Data Protection Act, 2019 has not been done by counsel (25).
