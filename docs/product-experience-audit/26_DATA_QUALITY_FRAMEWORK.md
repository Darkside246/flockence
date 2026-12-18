# 26 Data quality framework

Portal directive §18. Users must know how reliable a figure is, without invented confidence scores.

## 1. Today (Verified)

| Check | Where | What it does |
|---|---|---|
| Farm "Record gaps" page | `/farm-data`, `lib/farm-data.ts`, `lib/data-quality-rules.mjs` (version `data-quality-2`, tested) | checks the farm's own records: likely double entries within 10 minutes, live weights above 6 kg, weight drops of 20 % within 14 days, weighing gaps, egg gaps, stale sensors; says why, which records, and where to correct them; never changes a record |
| Missing ≠ zero | `aggregateFigure` (`farmsWithoutData`) | missing values are left out and counted |
| Contributing farms per figure | `runQuery` | shown in card footers and exports |
| Studio Data Quality page | `studioGovernance` | farms in total, farms with facts in the last 90 days, farms with a parish, programmes and consenting farms |
| Every figure's reason when hidden | `REASON_TEXT` | words, not colour |

## 2. Gaps

| ID | Pri | Gap | Evidence | Proposal |
|---|---|---|---|---|
| Q1 | P1 | Fact freshness is unknown to the Studio (19 G4) | `rebuildAnalysisArea` needs a farm session | nightly rebuild; `facts as of` per farm; a figure built from facts older than 7 days says so |
| Q2 | P1 | Non-reporting farms count as zero losses (24 M1) | `flock-day-rules.mjs` line 65 | reporting flag per fact day |
| Q3 | P1 | No coverage against a known population | no registered-farm or census source in Flockence | state coverage only as "n participating farms"; when the Ministry provides registered counts per parish, add "n of N registered farms" with the source and date. **No percentage is shown until N exists.** |
| Q4 | P2 | No completeness by period | – | per bucket: share of contributing flock-days that were *reporting* (Q2); show below 80 % as "incomplete period" |
| Q5 | P2 | Duplicate entries are found within a farm (`data-quality-rules`), but not across farms (one operation registered twice) | – | steward list of farms with the same parish, same flock starts and sizes within a week; a person decides |
| Q6 | P2 | Outlier checks exist for weights only (`DQ_LIMITS`) | – | extend the same rules module: per measure, farm-level values outside the farm's own 1st–99th percentile history flagged to the **farmer** (Record gaps), never shown to partners |
| Q7 | P3 | Units: feed in kg, weights in kg, but farms set bag sizes | feed settings convert bags to kg | keep conversion in one place (`lib/feed-ledger`); test that every feed fact is kg |

## 3. Dimensions and how each is measured

| Dimension (directive) | Measure | Shown to |
|---|---|---|
| Completeness | reporting flock-days ÷ flock-days | partners (per figure), stewards |
| Timeliness | days since a farm's last record; fact age | stewards |
| Validity | values outside allowed ranges at entry (already validated by zod on routes) | – |
| Consistency | live birds reconcile with placements − losses − sales (flock ledger) | farmers, stewards |
| Uniqueness | Q5 | stewards |
| Accuracy | Vision accuracy for counts (Farm Vision > Accuracy); otherwise not measurable without field audits | stewards |
| Geographic coverage | farms with parish ÷ participating farms | partners |
| Participation | participating farms per programme over time | partners |
| Historical continuity | months with ≥ 5 contributing farms in a row | partners (series breaks marked) |

## 4. Showing it

A small **quality line** under each figure: "12 farms · 94 % of flock-days reporting · facts to 17 Dec". When below a
threshold, a badge "Incomplete" with the reason. The example in the directive ("covering 68 % of the registered
population") is **not possible** until Q3's source exists; the Studio must not show it before then.
