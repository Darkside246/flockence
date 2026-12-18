# 29 Reporting architecture

Portal directive §26.

## 1. Today (Verified)

- `/studio/report`: a printable page built from a dashboard or query, printed by the browser (`reportHref` in
  `components/studio/export-menu.tsx`).
- Exports: tidy CSV and XLSX in SDMX style (`lib/studio-export.mjs`, version `1.0`): codes and labels, ISO periods,
  ISO 3166-2:BB areas, observation and confidentiality status per row, contributing farms, methodology version, scope,
  DEMO flag. Hidden figures are exported with a status and no value. Tested in `tests/studio-export.test.mjs`.
- Official statistics carry their source and licence notice on every chart and export.

## 2. Proposed report types

| Report | Class | Contents | Data available? |
|---|---|---|---|
| Monthly participating-farms production report | New (from existing measures) | live birds, losses and loss rate, feed, slaughter; by parish and type | yes, after G1 |
| Quarterly industry report | New | the above by quarter + feed per bird + comparison with last year | yes |
| Annual statistical report | New | year totals, 3-year trends, methodology appendix | needs ≥ 1 full year of participation |
| Regional production report | New | one parish or region | yes, subject to hiding |
| Feed demand report | New | feed history + forecast (27) | forecast needs 24 months |
| Data quality report | New | 26 §3 dimensions | yes |
| Food security assessment | **Dependent on unavailable data** | needs consumption, imports and national production | official imports only |
| Production cost report, market intelligence | **Not justified now** | prices and costs | 20 B3 |

## 3. Every report contains

1. Title, period, date prepared, methodology version, programme and partner name.
2. A one-paragraph summary written from rules (27 §5), not free text.
3. Key figures with comparison.
4. Charts and the parish map, each with its table in an appendix.
5. Method: definitions from the registry (24), publishing rules, how hidden figures are treated.
6. Data quality line per section (26 §4).
7. Limitations: "participating farms, not national", freshness, known caveats per measure.
8. Confidentiality marking in the header and footer: e.g. "Prepared for [partner] under programme [code]. Not for
   onward publication without Flockence's written agreement."

## 4. Format

Start with the existing print page made to the §3 layout, with print styles (A4, page breaks before sections,
repeated headers). A PDF file generated on the server is **not** needed until a partner asks for scheduled reports:
browser "Save as PDF" gives the same result with no new dependency. If server PDFs are needed later, evaluate a
headless browser already used in CI (Playwright) before any paid service.

## 5. Consistency rule

Reports call the same `studioQuery` as the screens, with the reader's own scope, so a report can never show a figure
the reader could not see on screen.
