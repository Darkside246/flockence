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

## 6. Metronic 9.5 and Vuexy 10.11 for the farmer app (18 December, premium directive)

The owner attached `Metronic v9.5.0.rar` (430 MB) and `vuexy_v10.11.1.zip` (782 MB) again with the Master Product
Transformation directive. Neither was unpacked. From Metronic only the HTML starter kit (29 MB, one member) was taken
out to a scratch folder, and only its CSS token and layout files were read. From Vuexy only the licence text and one
colour file were streamed. **Nothing from either is in Flockence or in the mockups**: no code, CSS, icons, fonts,
images or layouts were copied. The mockups use Flockence's own markup and hand-drawn icons.

**Verified from the files**

| | Metronic 9.5 (Tailwind 4 + KTUI) | Vuexy 10.11 (MUI) |
|---|---|---|
| Colour model | Role tokens: background, foreground, card, primary, secondary, muted, accent, destructive, border, input, ring | Palette per role (main, light, dark) plus 5 opacity steps per role |
| Primary | blue-500; neutrals zinc | `#7367F0` violet; secondary `#808390` |
| Radius | one base `--radius: .5rem`, others derived (+4, −2, −4 px) | per component |
| Layout | sidebar 280 px (80 collapsed), header 70 px (60 on small screens) | — (not read) |
| Dark mode | a full `.dark` copy of every token | light and dark schemes |
| Licence | Keenthemes: one end product; a SaaS product that charges users needs the Extended licence | Envato: PHP and integrated HTML GPL; CSS, images and design under the Envato licence bought |

**What Flockence takes, as principles only**

1. **Role tokens, not colour names.** Pages ask for `primary`, `border`, `muted text`, never `#245C45`. Already the
   direction of the uncommitted button-token slice (`--btn-*` on `--ds-*`); the mockups use the same idea.
2. **One radius, derived.** Metronic's single `--radius` with derived steps answers the measured problem in 09 (many
   radii across 15 files). Flockence: 8 px controls, 10 px cards, 12 px dialogs.
3. **Borders before shadows.** Both templates rely on 1 px borders with very light card shadows; the directive's
   shadow scale (`0 2px 6px rgba(25,37,31,.04)` and up) matches. Used in Direction C.
4. **Sidebar and header sizes.** Metronic's 280/70 px is roomy for a desk. The directive's 232/64 px fits a farm
   office laptop better and was used.
5. **Status soft surfaces** (Vuexy's 8–16% opacity backgrounds) for alerts, always with words: used as the
   directive's success/warning/critical/info surfaces.

**Not taken**

- Blue or violet primaries: the brand is forest green.
- A dark copy of every token: the owner ruled out dark software (18 December).
- 32–36 px controls as the default (Vuexy pack): farm phones need 44 px; desk tables may use 34 px small buttons.
- Admin-template density (many small cards, badges on every row, gradient headers): the directive forbids the
  generic AI-dashboard look, and doc 04 shows Flockence already suffers from too many competing panels.

**Contrast of the directive's proposed tokens** (WCAG ratio, computed 18 December):

| Pair | Ratio | Use |
|---|---|---|
| Primary `#245C45` on white | 7.80 | buttons, links: passes AAA |
| Primary on background `#F7F8F6` | 7.32 | passes AAA |
| Text-2 `#626F68` on white / on background | 5.26 / 4.94 | secondary text: passes AA |
| Accent `#829A89` on white | 3.03 | **fails for text**: decoration, large icons, chart fills only |
| Border `#E1E6E2` on white | 1.26 | **fails as an input outline** (3:1 needed): inputs use `#7A8A80` (3.64) |
| Warning text `#9A5B00` on `#FFF5E2` | 5.02 | passes AA (the mockup uses `#8A5300`, darker) |
| Critical text `#B42318` on `#FCECEC` | 5.74 | passes AA |
| Success text `#1F6B3A` on `#EAF4ED` | 5.79 | passes AA |
| Info text `#1F5F99` on `#EDF3FA` | 5.96 | passes AA |

So the directive's tokens are adopted with two changes: the accent is never text, and form fields get a darker
outline than the card border.
