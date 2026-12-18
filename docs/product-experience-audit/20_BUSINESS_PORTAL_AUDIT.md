# 20 Business portal audit

Portal directive §8. Baseline main `e6f64d2`.

## 1. What exists (Verified)

There is **no business portal** as a separate product or screen set. A processor, feed mill or industry body would be
a `PartnerOrganisation` of kind `PROCESSOR` or `INDUSTRY` and would see the same Studio as a ministry, limited to its
own programmes. Nothing in the code treats business partners differently from government partners: same measures,
same rules (5 farms, 60 % dominance, 90-day delay), same screens.

## 2. The risks that are specific to business users

| ID | Pri | Risk | Why it is worse for businesses | Recommendation |
|---|---|---|---|---|
| B1 | P0 | Differencing (19 G1) | A processor buying from a few farms in one parish already knows part of the total; subtracting what it knows from a published figure reveals the rest. Statistical offices call this the "informed respondent" problem. | G1 fix first. Then raise `minFarms` for business programmes (programme rules allow it; floor 3) and require the dominance rule to hold after removing the partner's own suppliers' share, when the partner's suppliers are known. |
| B2 | P1 | Competition | Current production, placements and prices let a buyer or competitor time purchases against farmers. The 90-day delay exists for this reason (`REASON_TEXT.DELAY`). | Keep the delay for business programmes at 90 days or more; never offer prices (B3) or forward placements below parish-quarter level. |
| B3 | P1 | Prices | `SALES_PRICES` is a consent dataset but no Studio measure uses it. | Keep it off until a competition and legal review (Fair Trading Commission questions are for counsel), and the farmers' consent text names businesses as recipients. |
| B4 | P2 | Purpose | Commercial use of farm data is a different purpose from public planning. A farm that consents to a ministry programme has not consented to a processor programme. | Already true: consent is per programme. Keep programme purpose text specific; show farms the partner's kind on the consent screen (verify). |

## 3. Capability classification (directive §8 workspaces)

| Workspace | Class | Data that would be needed | Note |
|---|---|---|---|
| Market overview (participating production by period, parish, type) | Already implemented (same Studio) | – | After B1 |
| Supply intelligence (expected harvests by month) | New, data exists | Flock start dates, target ages, expected harvest dates | Only as parish-quarter totals, past the delay |
| Feed intelligence (feed issued, feed per bird, demand forecast) | Partially implemented / new | `feed_kg`, `feed_per_bird`; forecast in 27 | Feed mills are the most natural first business partner |
| Hatchery intelligence (chick placements, demand) | New, data exists | Placements per flock (`initialChicks`, `startDate`) | Placement measure proposed in 24 §3 |
| Processing intelligence (birds slaughtered, dressed weight, condemnation) | Partially implemented | `slaughtered`, `dressed_kg`; condemnation exists in slaughter records but no measure | Processor's own records are not linked (caveat in `MEASURES`) |
| Commercial analytics (prices, margins) | Not currently justified | `SALES_PRICES`, expenses | B3 |
| Benchmarking a farm against peers | New; for farmers, not businesses | Farm's own figure vs published parish figure | Better as a farmer-portal feature: the farm sees itself against published averages; no partner sees the farm |

## 4. Recommendation

Do **not** build a separate business portal now. Build business access as **programme types** inside the one Studio
(21: shared design; 22: shared components), with stricter default rules and a smaller menu. Start with one partner
type that has clear value and lower risk (a feed mill: feed issued and feed demand, quarterly, past the delay), once
G1 is fixed and the consent text is reviewed. Every other workspace waits for a signed agreement and a named need.
