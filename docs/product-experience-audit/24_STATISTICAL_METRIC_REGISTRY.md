# 24 Statistical metric registry

Portal directive §16. The registry is the **single source** for every figure a partner sees. Today the definitions
live in code (`MEASURES` in `lib/studio-rules.mjs`, base sums `BASE`, rules in `lib/publishing-rules.mjs`, methodology
version `2026.12-1`). This document restates them in the directive's fields; the proposal (§4) is to generate this
table from the code so they cannot drift.

Common to every measure (Verified): **source** `FlockDayFact` (built from farm records by `lib/analytics.ts`) or
`SlaughterEvent`; **inclusion** farms in the programme whose latest unwithdrawn, unexpired consent covers the measure's
dataset (INTERNAL: all farms); **exclusion** figures with fewer than 5 farms, one farm over 60 %, or a period ending
within 90 days (programme rules may be stricter, never weaker than 3 / 80 % / 30); **missing** a missing value is never
zero, it is left out and counted as `farmsWithoutData`; **label** PARTICIPANTS (never national).

## 1. Published measures

| Id | Name, unit | Kind | Formula (per bucket) | Numerator / denominator | Missing data | Known limitations |
|---|---|---|---|---|---|---|
| `live_birds` | Live birds, birds | AVERAGE_LEVEL | Σ farm bird-days ÷ days in bucket | – | flock-days without a live count are not in the facts | a level: never added across months; depends on fact freshness (19 G4) |
| `losses` | Bird losses, birds | SUM | Σ deaths (died, culled, missing) | – | a day with no loss recorded is a real zero (deliberate) | **finding M1** below |
| `mortality_rate` | Loss rate, % of live birds | RATIO | losses ÷ live_birds × 100 | published losses / published live birds | shown only if both are published | a period rate, not annualised; not comparable between periods of different length |
| `feed_kg` | Feed put out, kg | SUM | Σ feed issued | – | days without feed are left out | feed issued ≠ eaten |
| `feed_per_bird` | Feed per bird per day, g | RATIO | Σ feed issued on fed days ÷ Σ bird-days on fed days × 1,000 | feed / bird-days, same days | days without feed left out of both sides | bird-weighted, never a mean of farm means |
| `slaughtered` | Birds slaughtered, birds | SUM | Σ slaughtered (not condemned, DOA, rejected) | – | – | processor records not linked |
| `dressed_kg` | Dressed weight, kg | SUM | Σ dressed weight | – | events without weight left out | only when weighed |

Version history: one methodology version for all measures (`METHODOLOGY_VERSION`); bump on any rule or definition
change. Proposal: a version per measure as well, so a change to one does not reset the others' history.

## 2. Findings

| ID | Pri | Finding | Evidence | Recommendation |
|---|---|---|---|---|
| M1 | P1 | **A farm that stops recording looks like a farm with no deaths.** The fact builder treats a day with no loss recorded as a real zero, on purpose (`lib/flock-day-rules.mjs` line 65: "losses are recorded when they happen"). That is right for a farm that records daily. It is wrong for a farm that has stopped using Flockence for a while: its live birds still count in the denominator and its losses count as 0, so the loss rate falls. | `buildFlockDays`; `FlockDayFact.deaths Int @default(0)`; `loadRows` | Keep the rule for active recorders. Mark each fact day as *reporting* when the farm has any record for that flock in the surrounding days (daily check, event, count), and leave non-reporting flock-days out of both sides of the loss rate, like feed per bird. Additive column; facts are rebuilt, so no data is lost. The threshold (e.g. 3 days without any record) is a methodology decision to record in the version history. |
| M2 | P2 | The comparison period for a whole period uses the same number of days just before, so month-length differences affect SUM measures (28 vs 31 days). | `comparisonPeriod` | Compare whole calendar units (month with month) once periods are whole units (22 §3). |
| M3 | P2 | No median, percentiles or spread are offered. | `MEASURES` | Only after G1: a median of farm values needs the same ≥ 5 rule *and* must not reveal a single farm (a median of 5 is one farm's value). Propose: interquartile range only with ≥ 10 farms; never min or max. |
| M4 | P3 | Rounding: 3 decimals for sums, 2 for rates; exports carry `DECIMALS`. | `aggregateFigure`, `studio-export.mjs` | Keep. |

## 3. Candidate measures (not built)

| Candidate | Data | Class | Caution |
|---|---|---|---|
| Chicks placed | `Batch.initialChicks`, `startDate` | New, data exists | placements are forward-looking market information: 90-day delay at least |
| Expected harvest (birds, month) | flock start + target age | New, estimate | label ESTIMATE; never for the current quarter for business partners |
| Average age at slaughter | flock start and slaughter dates | New | bird-weighted |
| Condemnation rate | slaughter records | New | ratio of published totals |
| Eggs produced, laying rate | layer records | New, data exists | hen-days denominator, like live birds |
| Prices | `SALES_PRICES` | Not justified now | 20 B3 |

## 4. Proposal

**Do not start a second registry.** The farmer portal already has one: `lib/formula-registry.mjs` (28 entries, each
pointing at its single implementation, with statuses RECORDED / MEASURED / CALCULATED / ESTIMATED / FORECAST /
MISSING) and its document `docs/flockence-modernization/FORMULA_REGISTRY.md`. Studio measures are aggregates of those
farm formulas. Proposal: add the seven Studio measures to that registry as entries of a new kind *published aggregate*,
each naming the farm formula it aggregates, its publishing rules and its own version. Then:

A CI check fails if a Studio measure has no registry entry or the entry's definition text differs from `MEASURES`,
so the document and the code cannot disagree. The Studio's Data Catalogue page reads the same object today, so partners
already see definitions from the single source.
