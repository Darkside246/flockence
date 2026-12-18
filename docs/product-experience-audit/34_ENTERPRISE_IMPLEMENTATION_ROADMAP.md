# 34 Enterprise implementation roadmap

Portal directive §28–§29. Government and business portal work, in order. **Nothing starts without the owner's
approval**; legal items need counsel. Effort is an **Estimate** in focused days. Each step is its own pull request,
reverted to roll back; none deletes data.

## 1. Gate 0: before any partner sees real figures (P0)

| Step | What | Fixes | Effort | Proof |
|---|---|---|---|---|
| E0.1 | Protected months: each programme month frozen once after the delay, parish × type × month with all totals and quarter and year cells, suppression decided across all of them (additive table) — **built, PR #209** | 19 G1; 30 D1–D5 | done | 33 T1–T3 |
| E0.2 | Every programme answer (partners and stewards) from protected months; stewards' all-farms dry run keeps the live engine — **built, PR #209** | 19 §4 | done | 33 T2 |
| E0.3 | Store the checked query in `PartnerAccessLog` (additive nullable column) — **built, PR #209** | 19 G3 | done | DB test |
| E0.4 | Foreign scope → 403, logged (PR #210). Viewer limit dropped by owner decision, 18 Dec | 19 G5; 33 T8 | 0.5 | 33 T8 |

The Studio only opens when `AGRIDATA_ENABLED` is on. Whether it is on in production, and whether any partner account
or programme exists there, was **not checked** (no server access in this audit). If any partner can sign in today,
Gate 0 is urgent; otherwise it must land before the first partner account is created. One command on the server
answers this: a count of `PartnerAccount`, `PartnerMember` and active `SharingProgramme` rows.

## 2. Gate 1: before the first agreement is signed

| Step | What | Depends on | Effort |
|---|---|---|---|
| E1.1 | Counsel review: roles, D1–D7 (25 §3), consent text, agreement template | owner | – |
| E1.2 | Consent from grant date by default (or explicit opt-in for history) | E1.1 decision D1 | 1 |
| E1.3 | Nightly fact rebuild for all farms, "facts as of" per farm | – | 1.5 |
| E1.4 | Reporting flag per fact day; loss rate from reporting days | 24 M1 | 1.5 + methodology version bump |
| E1.5 | Threshold risk assessment on real data (25 §4), recorded | server access | 1 |
| E1.6 | Daily query budget per partner person; export carries partner name and date | 25 §5 | 1 |

## 3. Gate 2: portal quality

| Step | What | Effort |
|---|---|---|
| E2.1 | Grouped aggregation in SQL (18 §4 A); measure on the VPS before and after | 2 |
| E2.2 | Contrast fixes: feed series line, input edges (21 §4) | 0.5 |
| E2.3 | Menu per 31 §2 (Production, Geography, Feed, Data quality; Health placeholder) | 2 |
| E2.4 | Quality line under figures (26 §4) | 1.5 |
| E2.5 | Studio measures added to the formula registry, CI check (24 §4) | 1 |
| E2.6 | Report layout for the three first report types, print styles (29) | 2 |
| E2.7 | Region map level (owner and Ministry choose regions) | 1.5 |

## 4. Gate 3: new intelligence (each needs its data first)

| Step | What | Waits for |
|---|---|---|
| E3.1 | Placements and expected harvest measures (24 §3) | Gate 1 |
| E3.2 | Rule-based insights (27 §5) | 8 periods of published history per measure |
| E3.3 | Feed demand forecast with backtest (27 §2–§3) | 24 months of facts |
| E3.4 | First business programme type (feed mill), stricter rules (20 §4) | signed agreement; counsel on competition |
| E3.5 | Two-dimension breakdowns (28 §3) | T3 extended to rows and columns |
| – | Health, food security, economics, prices | data sources and agreements that do not exist today (19 §2, 20 B3) |

## 5. Owner decisions needed

1. Approve Gate 0 as the next piece of work (recommended before anything else in 15 or here).
2. Engage counsel for E1.1 (paid; rule 7 says this is the owner's call).
3. Region grouping for maps (with the Ministry).
4. Whether the active menu item stays full green or becomes a soft tint (32 §3).
5. Whether anything from the purchased template should be adopted (32 §5); recommendation: no.

## 6. Not proposed

A separate business portal, a data warehouse, a read replica, AI forecasting, free SQL, finer-than-parish geography,
or any paid service.
