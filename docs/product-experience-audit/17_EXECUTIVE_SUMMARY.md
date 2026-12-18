# 17 Executive summary

Audit of the whole Flockence application (directive of 17 Dec 2026) and of the Government and Business portals
(portal directive), 17–18 Dec 2026. Baselines: farmer portal `7389e79`, Studio and portal host main `e6f64d2`; live
site `89c718e`. Nothing in the application was changed by the audit.

## The five things that matter most

1. **A privacy defect in the government portal must be fixed before any partner gets access (P0).** Hidden figures
   can be recovered by subtracting two allowed queries: tested three ways on the Studio's own engine with synthetic
   data, and all three disclosed (30 §2). A first idea (whole periods only, one parish or all) was
   tested and also fails (30 D5). The fix is what statistical offices do: partners read a published **release table**
   per programme and quarter, with suppression decided for all cells and totals together (34 Gate 0, about 7 days). Whether any partner can sign in today was not checked; one server query answers it.
2. **The farmer portal does not need features removed; it needs repetition removed.** 64 features, none to delete
   (02). The overview repeats the same six actions three times and the same "check missing" message three times;
   recording a death has seven doors and several forms. One list, one form per fact, many doors (04, 05, 11).
3. **Measured accessibility debt is concrete and fixable:** 55 controls under the 24 px minimum, a harvest page of
   109 controls and 13,479 px on a phone, and (from this audit's own recolour) a feed chart colour and input edges below
   3:1 contrast (13, 21 §4).
4. **The portal's figures are honest but not yet as reliable as they look.** Rates are correctly bird-weighted and
   missing is never zero (verified, 30 §1). But the daily facts behind them are only refreshed when a farm opens
   certain pages, a farm that stops recording counts as having no deaths, and consent silently covers past years
   (19 G2, G4; 24 M1).
5. **Do not build a separate business portal, a warehouse or AI forecasting now.** One Studio with programme types,
   aggregation moved into the database when needed (the engine takes about 4 s for 1,000 farms × 1 year in memory),
   and simple backtested forecasts once two years of data exist (18, 20, 27).

## What is already strong (verified)

Farm isolation in code and database; retry keys and version history on records; missing data named, not guessed;
a governed query API (no SQL from browsers); SDMX-style exports with confidentiality codes; partner identities that
cannot reach farm routes; the portal host ready for `portal.flockence.com`; 797 unit tests passing.

## Decisions for the owner

| # | Decision | Recommendation | Doc |
|---|---|---|---|
| 1 | Approve Gate 0 (portal privacy fix) as the next work | yes, first | 34 §1 |
| 2 | Approve the farmer roadmap steps 1–6 (security, targets, overview, harvest, navigation) | yes | 15 |
| 3 | Engage Barbados counsel on the Data Protection Act roles, consent text and thresholds | yes, before the first agreement | 25 |
| 4 | Consent from the grant date, or include history | grant date by default | 25 D1 |
| 5 | Fewer farmer themes (8 → 3) | yes, with saved choices mapped | 09 §2 |
| 6 | Equipment register: build or drop the unused model | owner's call | 02 F62 |
| 7 | Map regions for when parishes are hidden | choose with the Ministry | 23 §3 |
| 8 | Use anything from the purchased template | no | 32 §5 |

## Limits of this audit

No real users were observed and no task was timed. No signed-in browser checks on flockence.com (no test account).
No server or production database access. Legal points come from public summaries, not the Act or counsel. Every
estimate is marked as one; every "Verified" names its evidence.
