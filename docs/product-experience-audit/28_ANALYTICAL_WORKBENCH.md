# 28 Analytical workbench

Portal directive §21. "Answer new questions without a developer building each dashboard", with no free SQL.

## 1. It mostly exists (Verified)

The Studio's **Data Explorer** and **Dashboard Builder** already are a controlled workbench:

| Directive capability | Studio today | Where |
|---|---|---|
| Select a dataset / metric | 7 approved measures | `MEASURES` |
| Dimensions, grouping | parish or production type, one at a time | `DIMENSIONS`, `groupBy` |
| Filters | parish and production type values | `checkQuery` |
| Compare periods | previous period, same period last year | `comparisonPeriod` |
| Visualisation types | only the charts that fit the query (`chartsFor`) | `lib/studio-rules.mjs` |
| Pivot-style summary | table view of any query (grouped by bucket × group) | `DataTable` |
| Save views | dashboards of up to 24 widgets, 30 per person, shareable within one organisation (layouts only, never data) | `StudioDashboard`, `saveDashboard` |
| Export authorised results | SDMX-style CSV and XLSX of published figures only | `lib/studio-export.mjs` |
| Ask in words | built-in matcher; optional AI turns words into the same checked query and sees no figures | `parseQuestion`, `studioAsk` |
| Approved datasets and metrics; query validation | yes | `checkQuery` |
| Resource limits | 3-year maximum period; rate limit per person | `checkQuery`, `studioAccess` |
| Access control and privacy | scopes re-checked per query; publishing rules on every figure | `allowedScope`, `runQuery` |
| Audit logging | counts per query, not the query (19 G3) | `PartnerAccessLog` |

**Classification:** already implemented, with three required changes and two improvements.

## 2. Required changes

1. Partners' answers come from **protected months** (19 §4, PR #209) instead of the raw rows, to close 19 G1. This narrows the workbench
   on purpose: free date ranges and parish subsets are the attack, and even whole-period queries leak (30 D5).
   Stewards keep the live engine.
2. The query itself in the audit log (25 §5).
3. Viewers limited to shared dashboards (19 G5).

## 3. Improvements (after the required changes)

| Improvement | Value | Cost and risk |
|---|---|---|
| Two dimensions at once (parish × type) | common question | cells get smaller; more hidden. Only with complementary suppression across both directions (rows and columns), tested like T3 |
| Grouped aggregation in SQL (18 §4 A) | speed; lets the 3-year limit stay | small |
| A "methodology" side panel on every widget | trust | small; data exists (`definition`, `caveat`, rules, version) |

## 4. Not proposed

Free SQL, notebooks, row-level downloads, user-defined measures, or joining partner-uploaded data to farm data. Each
would bypass the publishing rules, which is the one thing the workbench exists to guarantee.
