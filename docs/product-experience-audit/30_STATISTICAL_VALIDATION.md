# 30 Statistical validation

Portal directive §16, §27. Independent checks of the Studio's arithmetic and privacy rules, run on 18 December 2026
against `lib/studio-rules.mjs` (identical on `7389e79` and main `e6f64d2`), with **synthetic** rows only. The scripts
are in `validation/` beside this document. To repeat a check, run it with Node 22 or later, passing the path of a
checkout of the app, for example `node validation/weighting-and-missing.mjs D:/Flockence/flockence-portal`.

## 1. Arithmetic (`validation/weighting-and-missing.mjs`)

| # | Check | Expected (worked by hand) | Engine | Result |
|---|---|---|---|---|
| V1 | Loss rate is total losses ÷ average live birds, not the mean of farm rates (farms of 2,000 and 5 × 500 birds) | 13.78 % (mean of farm rates would be 12.92 %) | 13.78 | **Pass** |
| V2 | Feed per bird leaves days without feed out of both sides | 120.0 g (counting the unfed farm as zero would give 106.7) | 120 | **Pass** |
| V3 | A farm with no feed record is missing, not a zero contribution | 5 contributing farms of 6 | 5 | **Pass** |
| V4 | One farm with 80 % of live birds hides the figure | hidden, DOMINANT_FARM | hidden, DOMINANT_FARM | **Pass** |
| V5 | Live birds is a level: two months of 5 × 1,000 birds is 5,000, not 10,000 | 5,000 | 5,000 | **Pass** |

The Studio's own unit tests (`tests/studio-rules.test.mjs`, part of the 797 passing on main) cover the same rules
from the developer's side; these checks were written separately from the expected values above.

## 2. Disclosure (`validation/differencing-*.mjs`)

| # | Attack | Asked directly | Recovered by subtraction | Result |
|---|---|---|---|---|
| D1 | Parish subset: (Philip + Lucy) − Philip; Lucy has 2 farms | hidden, TOO_FEW_FARMS | 279 = Lucy's true losses | **Fail: disclosed** |
| D2 | Date edge: 1–31 Mar − 1–30 Mar; one farm dominates 31 Mar | hidden, DOMINANT_FARM | 23 = that day's total | **Fail: disclosed** |
| D3 | By-parish table, two hidden parishes of 2 farms each | both hidden | total − shown = 72, from 4 farms | **Fail: below the 5-farm rule** |
| D4 | By-parish table, one hidden parish | Lucy hidden; Philip hidden as COMPLEMENTARY | total − shown = total (nothing extra) | **Pass** (complementary suppression works for one hidden part) |
| D5 | Whole periods only: Q1 − January − February, March dominated by one farm (`validation/differencing-fixed-shapes.mjs`) | March hidden, DOMINANT_FARM | 46 = March's total | **Fail: fixed query shapes alone do not protect** |

These are the evidence for 19 G1. D5 shows that narrowing the questions is not enough; the fix is protected months (19 §4, PR #209), with suppression decided across all cells and totals together. On PR #209
all of D1–D3 and D5 fail, and a brute-force attacker that solves every answer a partner can ask for finds no hidden
figure (it does break the live engine on the same farms). 33 T1–T3 are those tests.

## 3. Speed (`validation/engine-speed.mjs`)

Loss-rate query by parish and month, rows already in memory (database time not included), owner's computer, Node 24:

| Farms × days | Rows | Time | Heap |
|---|---|---|---|
| 100 × 365 | 36,500 | 0.38 s | 14 MB |
| 1,000 × 365 | 365,000 | 3.97 s | 115 MB |
| 10,000 × 30 | 300,000 | 2.88 s | 85 MB |
| 10,000 × 90 | 900,000 | 7.25 s | 239 MB |

These are stress scenarios, not estimates of Barbados farm numbers (directive §25). One flock per farm was assumed;
farms with several flocks multiply the rows. The VPS (2 vCPU, 4 GB) was not used. Conclusion in 18 §4: aggregate in
the database first.

## 4. Freshness trace (code reading, `lib/analytics.ts`)

`FlockDayFact` is rebuilt by `rebuildAnalysisArea`, which reads the farm from the signed-in session
(`currentFarmId()`). Its callers are `farmPerformance` (Performance page, Oriya insights), `lib/flock-cycle.ts`
(flock cycles, warnings, and through them `lib/farm-alerts.ts`) and `/api/farm-performance` (Recalculate). There is no
scheduled rebuild over all farms (19 G4).

## 5. Not validated

- Results through the live API with real consenting farms (no partner or programme exists).
- Export files against an SDMX validator (column set checked by `tests/studio-export.test.mjs` only).
- Chart-to-table reconciliation in the browser (both read one result object in code; no rendered comparison was run).
- Map totals against island totals with hidden parishes (23 §4; needs the reconciliation test).
