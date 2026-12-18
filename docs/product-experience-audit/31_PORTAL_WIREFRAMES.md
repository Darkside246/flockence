# 31 Portal wireframes

Portal directive §9, §29 phase 8. Layouts for approval. The visual prototype is
`mockups/government-portal.html` (white theme in Flockence green and gold, commit `b165408`); **every number in it is
invented and labelled as such**. The real Studio was restyled to match on PR #208 (merged, `e6f64d2`; not yet
released).

## 1. Shell (government and business)

```
┌───────────┬──────────────────────────────────────────────────────────────────────────────┐
│ ▣ Flockence│ Search measures, pages…                       [Period ▾] [Light/Dark] (JD) │ 64 px top bar
│ AgriData   ├──────────────────────────────────────────────────────────────────────────────┤
│            │ Overview                                     PARTICIPATING FARMS · Q3 2026   │ page title row
│ ● Overview │ [Programme ▾] [Quarter ▾] [Parish: All ▾] [Type: All ▾]        [Export ▾]    │ filter bar (22 §3 shapes)
│ Production │ ┌──────────┐┌──────────┐┌──────────┐┌──────────┐                            │
│ Geography  │ │Live birds││Loss rate ││Feed put  ││Reporting │  KPI row: value, change    │
│ Health ·   │ │  ▲ 3.1 % ││  ▼ 0.4 pt││out ▲ 2 % ││12 farms  │  in words, sparkline,      │
│ Feed       │ └──────────┘└──────────┘└──────────┘└──────────┘  quality line (26 §4)       │
│ Data       │ ┌─────────────────────────────────┐┌──────────────────────────┐             │
│ Explorer   │ │ Trend, 8 quarters, comparison    ││ Parish map (hatched =    │             │
│ Reports    │ │ dashed; FORECAST band when 27    ││ hidden or no data)       │             │
│ Data       │ │ allows                           ││                          │             │
│ quality    │ └─────────────────────────────────┘└──────────────────────────┘             │
│ ─────────  │ ┌─────────────────────────────────┐┌──────────────────────────┐             │
│ Settings   │ │ Feed demand: history + estimate  ││ Insights (27 §5): each    │             │
│ Help       │ │ (only after 24 months, 27 §2)    ││ with evidence and period │             │
│            │ └─────────────────────────────────┘└──────────────────────────┘             │
│ 248 px     │ ┌──────────────────────────────────────────────────────────────┐            │
│            │ │ Parish table: sortable, right-aligned, hidden cells in words  │            │
│            │ └──────────────────────────────────────────────────────────────┘            │
└───────────┴──────────────────────────────────────────────────────────────────────────────┘
```

Sidebar items marked `·` (Health) show "No data yet: needs an agreed data source" rather than an empty page, until 19 §2
says otherwise. Food Security and Economics are **not** in the menu until their data exists (19 G10); listing empty
pages would promise what Flockence cannot deliver.

## 2. Mapping the owner's proposed menu to what can be built

| Proposed (owner) | Build now? | Content |
|---|---|---|
| Overview | yes | as above |
| Production | yes | live birds, losses, loss rate, slaughter, dressed weight (today's topic pages, merged) |
| Geography | yes | parish map and table; regions when parishes are mostly hidden (23 §3) |
| Health | placeholder | needs Veterinary Services data or a consented health dataset |
| Food Security | not yet | needs consumption and national production |
| Economics | not yet | 20 B3 |
| Data Explorer | yes | after 22 §3 |
| Reports | yes | 29 §2 first three types |
| Data Quality | yes | 26 §3 |
| Settings | yes | partner people, programmes (stewards), appearance |

Feed and Inputs stays as its own item (today's topic page) because feed is the strongest dataset.

## 3. Phone (360–390 px)

Top bar with menu button; filters collapse into one "Filters (2)" button opening a sheet; KPI cards two per row;
charts full width with the table view one tap away; the map becomes the parish table by default with "Show map".

## 4. Visual specification (owner's, applied)

12-column grid, 20 px gap; 4/8 px spacing; cards radius 14 px (Studio uses 16 today: propose 14); buttons 40–44 px;
sidebar 248 px (owner range 220–260); tabular numerals; 150–250 ms transitions, none with reduced motion. White
surfaces on a pale green-grey canvas; green active navigation; gold only for fills and the feed series (with the
darker line from 21 §4).

## 5. States to prototype before build

Empty programme (no consenting farms yet), all parishes hidden, delay not yet passed, failed request, demo scope
banner, viewer (read-only) vs analyst, and phone.
