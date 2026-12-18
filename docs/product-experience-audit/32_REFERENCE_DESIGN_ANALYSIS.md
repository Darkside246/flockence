# 32 Reference design analysis

Portal directive §2, §5. What was studied, what Flockence takes as a **principle**, and what it does not take.

## 1. Sources studied

| Source | What it is | How it was read |
|---|---|---|
| `vuexy-build-pack.zip` (owner, 33.7 KB) | README, 01–06 and `mockup.html`: a written study of the Vuexy v10.11.1 admin template, **made for Oriya** (another product), with Oriya colours and Oriya page mappings | every file read, 3 and 18 Dec; nothing copied |
| `vuexy_v10.11.1.zip` (owner, 782 MB, 34,133 entries) | the paid template itself | **not extracted** (C: drive nearly full; the pack's own licence summary says its CSS, images and design are under the buyer's Envato licence) |
| Reference images | Oracle drought map, Foursquare catchment map, Lebanon ArcGIS agriculture dashboard, Medux, Crovex helpdesk and CRM, Dastyle widgets / sales / helpdesk / CRM, Annex charts / vector map / data table / calendar / dashboard, Arclon, Nexus AI | viewed in the conversation; earlier Studio study in `docs/AGRIDATA_STUDIO.md` "Reference analysis" |
| Owner's proposed government dashboard and visual specification (18 Dec) | sidebar, KPIs, rows, grid and sizes | applied in 31 |

## 2. Principles taken

| # | Principle | Seen in | Flockence form | Where |
|---|---|---|---|---|
| P1 | Colours are named roles; themes only change values | build pack 02 §1 | `--st-*` roles; shared vocabulary | 21 §2 |
| P2 | Emphasis by weight and opacity of one text colour | build pack 02 | text / text-2 / muted | 21 §2 |
| P3 | Four shadow steps, tinted by the text colour, not black | build pack 02 §5; Medux light | card / elevated / dropdown / modal | 21 §2 |
| P4 | Sidebar + sticky top bar, search as a command palette, collapse to icons, drawer on phones | build pack 03; Medux; Dastyle | Studio shell (248 / 76 px, 68 px bar) | 31 §1 |
| P5 | KPI row of equal tiles: number, small tinted icon box, trend | build pack 04 §3; Dastyle; Arclon | `KpiCard` with measure colour and good/bad by measure | 22 §1 |
| P6 | One wide chart card + side cards beneath | build pack 05 A1; Annex dashboard | trend + map row; feed + insights row | 31 §1 |
| P7 | One shared data table, right-aligned numbers, sticky header | build pack 04 §4; Annex data table | `DataTable` | 22 §4 |
| P8 | Insights panel with short evidence-led statements | Nexus AI | rule-based insights from published figures only | 27 §5 |
| P9 | Status always with text | build pack 02 rules | hidden figures: hatch + words + code | 22 §2 |
| P10 | Security on the server; hiding is not protection | build pack README rule 4 | Studio re-checks scope per query; **G5 shows a gap** where the screens differ from the API | 19 G5 |

## 3. Taken with a deliberate difference

- **Active menu item.** The build pack recommends the calmer soft tint; the Studio uses a full green fill because the
  owner asked for colour in the white theme (18 Dec). Both pass contrast; it is a taste decision the owner can reverse
  with one token.
- **Card radius.** Templates use 6–8 px; the owner's specification says 10–14 px; the Studio uses 16 px. Proposal:
  14 px (21 §2).

## 4. Not taken

| Item | Why |
|---|---|
| Any Vuexy code, CSS, images, icons, fonts or exact look | owner's rule; Envato licence; Flockence components are original |
| Oriya colours (purple `#6541C1`, magenta `#D43396`), Oriya pages and terms (P1–P14 of the pack's Oriya mapping) | directive: do not inherit Oriya functionality or terminology |
| Customizer panel with many layouts and skins | more themes multiply testing (09 §2); not a user need for ministries |
| Greeting banners with illustrations, decorative 3D and radar charts, many-part donuts | carry no data (`docs/AGRIDATA_STUDIO.md`) |
| Point maps, grid heat maps, catchment areas (Oracle, Foursquare, ArcGIS) | would identify farms in Barbados (23 §3) |
| Mislabelled maps (Annex "vector map") | a warning, not a model |
| Fake data APIs and unlabelled demo numbers | rule 9; every demo figure in Flockence is labelled |

## 5. Note on the template archive

The owner later attached the full template (`vuexy_v10.11.1.zip`). It was not unpacked. If the owner wants anything
from it adopted directly, that changes the owner's own rule ("do not copy proprietary template source code…") and
needs a licence check: the pack's study says a product that charges users needs the Envato **Extended** licence, one
per product. The recommendation is to keep building original components (22), which today's Studio already is.
