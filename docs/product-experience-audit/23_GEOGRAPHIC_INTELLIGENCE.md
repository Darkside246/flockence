# 23 Geographic intelligence

Portal directive §14, §24 (maps as a leak).

## 1. Today (Verified)

- Geography is the **parish**, read from each farm's profile setting `FARM_PROFILE_V1.parish`; farms never give an
  exact location to programmes (`DATASETS.FARM_PROFILE`: "never the exact location").
- The map draws real parish outlines from geoBoundaries (CC BY 2.5, boundary year 2005, `lib/barbados-parishes.ts`),
  credited on the map. Not survey-grade.
- Exports use ISO 3166-2:BB parish codes (`PARISH_ISO` in `lib/studio-export.mjs`).
- Farms without a parish fall into a "Not recorded" group (19 G7).
- Drill-down below parish is ruled out by the current rules (`docs/AGRIDATA_STUDIO.md`).

## 2. Risks

| ID | Pri | Risk | Evidence | Control |
|---|---|---|---|---|
| GE1 | P0 | Parish subsets make differencing easy (19 G1 case a) | 30 D1 | Protected months (19 §4): parish cells and island totals suppressed together |
| GE2 | P1 | Small parishes: with 11 parishes and few participating farms, many parish cells will be hidden; a map with most parishes hatched is honest but not useful | demo data shows parishes hidden at 3 farms (`demoRows` weights) | Offer fixed **regions** (groups of neighbouring parishes agreed once and published) for maps when parishes are mostly hidden; regions are fixed so they cannot be combined into differences |
| GE3 | P1 | A map can identify a farm without numbers: "the only hatched parish with data" or a parish with one large producer | dominance rule hides the value; the shading still says "there is data" | Show "hidden" and "no data" with the **same** pattern on maps for partners (the reason text stays in the table for stewards) |
| GE4 | P2 | Parish comes from a free farm setting; some farms will leave it blank or choose wrongly | `FARM_PROFILE_V1` | Ask for parish at farm setup (required for sharing programmes); show it on the consent screen |
| GE5 | P3 | Boundaries are not survey-grade | `docs/AGRIDATA_STUDIO.md` decision 3 | Lands and Surveys licence if legal precision is ever needed; not needed for statistics |

## 3. Proposal

- Keep the parish as the finest level. No points, no heat maps of farm locations, no address search, ever, for
  partners.
- Add a fixed region layer (for example North, East, South, West, Central: exact grouping is an owner decision with
  the Ministry) as a second map level used when parish cells are mostly hidden.
- Map legend with fixed class breaks per measure and period, stated in words; colour plus pattern for hidden.
- The reference images' satellite and catchment maps (Oracle drought map, Foursquare catchment, ArcGIS agriculture
  dashboard) are **not** a model here: they show point-level and grid data that would identify farms in Barbados.

## 4. Reconciliation (directive §27)

Parish totals add up to the island total **only** when no parish is hidden. When some are hidden, the island total is
shown and the gap is labelled "hidden parishes: n" rather than forcing the parts to add up. A test compares the sum of
published parts plus the stated hidden count with the total (30 §2).
