# 22 Analytical component library

Portal directive §10–§13, §15. What the Studio already has (`components/studio/*`, main `e6f64d2`), what each must
guarantee, and what is missing.

## 1. Inventory (Verified)

| Component | File | Status | Guarantees today | Gaps |
|---|---|---|---|---|
| `KpiCard` | `widget.tsx` | Implemented | value with unit, change vs comparison, tinted icon, sparkline; good/bad colour by measure, neutral when neither (PR #208) | no coverage line on the card itself (in card footer only) |
| `TimeChart` (line, area, bar, stacked) | `charts.tsx` | Implemented | keyboard walk of periods; dashed comparison; hatched hidden figures; text summary | forecast band (27) not supported |
| `BarHChart`, `DonutChart` (≤ 6 parts, never rates), `HeatmapChart` | `charts.tsx` | Implemented | chart choice limited by `chartsFor` | – |
| `ParishMap` | `charts.tsx` | Implemented | real parish outlines (geoBoundaries, CC BY 2.5, credited); tiles are buttons; hidden parishes hatched | legend for class breaks; see 23 |
| `DataTable` | `charts.tsx` | Implemented | numbers right-aligned, tabular figures, sortable | no column chooser, no sticky first column on phones |
| `Sparkline` | `charts.tsx` | Implemented | – | – |
| `ExportMenu` | `export-menu.tsx` | Implemented | SDMX-style tidy CSV and XLSX with confidentiality codes, never a hidden value | no PDF (29) |
| `DashboardGrid`, `WidgetView`; `ChartWidget` | `dashboard-view.tsx`; `widget.tsx` | Implemented | 12 columns, spans 3/4/6/8/12, keyboard move | – |
| `ScopeNote`, `DemoBanner` | `page-parts.tsx` | Implemented | demo data always labelled | – |
| `StudioPageState`; `Empty` | `page-state.tsx`; `charts.tsx` | Implemented | loading skeleton matches size; error and empty states | – |
| Filter bar | Explorer page code | Partial | measure, period, breakdown, parish and type filters | **changed for 19 G1** (PR #209): partners filter released tables (§3) |
| Insight card | – | New | – | 27 §5 |
| Data quality badge | – | New | – | 26 §4 |
| Forecast band | – | New | – | 27 §4 |

## 2. Rules every analytical component keeps

1. **One colour per measure everywhere** (`SERIES_OF` in `widget.tsx`): live birds s1, feed per bird s2, feed s3,
   slaughtered s4, losses s5, loss rate s6, dressed weight s7. Chart series meet 3:1 (21 §4: feed gold fails today).
2. **Good or bad is a property of the measure**, not of the arrow (`GOOD_WHEN`). Measures with no good direction are
   neutral. Every change says the comparison period in words.
3. **Hidden is never zero and never a colour alone**: hatch + reason text + SDMX code in exports.
4. **Every figure carries its label**: PARTICIPANTS, OFFICIAL, DEMO, FORECAST (new), ESTIMATE (new). Directive §16's
   observed / reported / validated / estimated / imputed / forecast / external classes map to these labels plus the
   measure's `level` (FACT or CALCULATED).
5. **Charts and tables reconcile**: the table view of a chart is built from the same result object; a test compares
   them (30 §2).
6. **Every chart has a text summary and a table**; no chart is the only way to read a number.
7. **No component computes statistics.** Components draw what `runQuery` returns; all arithmetic lives in the rules
   module, where it is tested.

## 3. Filters (directive §11–§12), after the G1 fix

For partners, filters choose cells of the programme's **protected months** (19 §4): what they see, never a new
computation. The
shapes below are what a release contains.

| Filter | Allowed values | Why |
|---|---|---|
| Period | whole months, quarters or years, ending at or before the last publishable month | no day-level differencing |
| Parish | all, or exactly one (or a fixed published region set, 23 §3) | no subset differencing |
| Production type | all, broiler or layer | same |
| Breakdown | none, parish, type (one at a time) | small cells |
| Compare | previous period, same period last year | fixed shapes |

Cross-filtering (clicking a parish on the map filters the page) keeps these shapes: one parish or all.

## 4. Tables (directive §15)

Keep: sortable, right-aligned numbers, sticky header on desktop. Add: column chooser for wide tables, totals row
that shows "hidden" instead of a number when any part is hidden and the total would reveal it, and a "rows: n of m"
line. Virtualisation only past 500 rows (not reached today: largest is 11 parishes × 36 months).
