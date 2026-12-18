# 27 Forecasting architecture

Portal directive §19–§20. Simple, explained, backtested methods first; nothing presented as certain.

## 1. What exists (Verified)

| Forecast | Where | Method | Backtest |
|---|---|---|---|
| Bird growth (farm) | `lib/farm-engine.mjs`, version `growth-fit-1` | curve fit to the flock's weighings | `lib/forecast-backtest.mjs` (`growth-backtest-1`): replays each flock's weighings, compares with a simple baseline at 1–7, 8–14, 15–21 days; needs ≥ 20 cases; run by `scripts/backtest-growth.mjs` |
| Feed use (farm, Feed buying) | `app/api/procurement` | last 7 days' net feed ÷ 7 × days ahead (`feed-use-7d-1`) | `lib/feed-backtest.mjs`: replays every day, scores only periods with complete records, three methods compared at 7 and 14 days; `scripts/backtest-feed.mjs` |
| Heat stress ahead | `lib/heat-forecast-rules.mjs` | weather forecast + house history | – |

Decision on record (D-20): keep `growth-fit-1` until the real-data backtest has been run on the server. That
backtest has **not** been run yet. The same discipline applies to every portal forecast below.

## 2. Candidate portal forecasts

| Forecast | Data | First method | Comparison methods | Class |
|---|---|---|---|---|
| Feed demand (participating farms, next 3 months) | `feed_kg` history; flocks placed and their ages | sum over active flocks of expected feed by age (farm feed curves) | seasonal naive (same month last year); 3-month moving average | New; needs ≥ 24 months of facts for the seasonal baseline |
| Expected harvest (birds per month) | flock starts, target ages, recent mortality | flocks × survival × expected harvest month | last year's same month | New, label ESTIMATE |
| Chick demand | placement history | seasonal naive | moving average | Dependent on more history |
| Supply shortfall | production vs consumption | – | – | **Dependent on unavailable data** (no consumption or national production source) |
| Prices and cost trends | – | – | – | **Not justified** (20 B3) |

No machine-learning or paid service is proposed (rule 7). Exponential smoothing or regression only if a backtest
shows they beat the seasonal baseline by a margin worth the explanation.

## 3. Backtest rule (same as the farm backtests)

For each candidate: replay history; at each forecast origin, forecast 1–3 months ahead with every method; score on
what was later recorded (mean absolute percentage error and bias); require at least 20 scored cases; publish the
scores on the Methodology panel. A method that does not beat the seasonal naive baseline is not shown.

## 4. Showing a forecast

- Label **FORECAST** on every forecast figure, in words and in exports (SDMX observation status `F`, forecast value;
  to confirm against the current code list before use).
- A range, not a point, when the backtest errors allow one: the 10th–90th percentile of past errors applied to the
  forecast (empirical interval). No range is shown with fewer than 20 scored cases.
- Forecasts obey the same publishing rules: a forecast for a parish with fewer than 5 farms is hidden, and forecasts
  for business partners start after the publication delay ends (they never reveal the current quarter).

## 5. Insights (directive §20)

A short list of observed changes, each a rule over published figures only, with its evidence, period, source and
method; never a policy recommendation:

| Rule | Text pattern | Evidence shown |
|---|---|---|
| Change beyond usual range | "Feed put out in Q3 2026 was 14 % above Q3 2025." | both figures, farms contributing, method |
| Concentration | "Three parishes hold most of the published live birds." | the parish table |
| Reporting fell | "Fewer farms contributed in October than in September (11 vs 14)." | counts |
| Forecast above history | "Expected harvests for March are above any March since 2024 (estimate)." | forecast range and history |

Rules use only published figures, so an insight can never reveal a hidden one. "Above usual" means outside the 10th–90th
percentile of the same measure's own history, with at least 8 periods; otherwise no insight is generated.
