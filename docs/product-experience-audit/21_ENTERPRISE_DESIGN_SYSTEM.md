# 21 Enterprise design system

Portal directive §3, §9, §22. One Flockence vocabulary for farmer, government and business screens, with values tuned
per portal. The farmer-portal clean-up is 09; this document sets the shared foundation.

## 1. Where it starts from (Verified)

- Studio: 75 `--st-*` tokens in `app/studio/studio.css`, scoped to `.studio[data-st-theme]`, three themes (light
  default since PR #208, dark, increase contrast). Inter Variable and IBM Plex Mono, loaded only on Studio pages.
- Farmer app: 293 custom properties over 22 files, 8 themes, 314 `!important` (09 §1).
- Owner's direction (18 Dec): white, premium, with Flockence colour, not black. Brand green `#2E5A12`
  (`--accent-primary` in the farmer app) and harvest gold `#E0A21E` (`--accent-secondary`).

## 2. Shared role vocabulary

Two levels (global values → roles). Components read roles only.

| Role | Purpose | Studio light (today) | Farmer default (Poultry) | Rule |
|---|---|---|---|---|
| `surface-app` | canvas | `#F6F7F4` | theme value | never pure white behind white cards |
| `surface` / `surface-2` / `surface-3` | cards, table heads, hovers | `#FFF` / `#FAFBF8` / `#F1F3EE` | theme | rises get lighter in dark themes |
| `text` / `text-2` / `muted` | headings / body / captions | `#111511` 18.4:1 / `#474D45` 8.7:1 / `#646B61` 5.5:1 | theme | ≥ 4.5:1 on `surface` (measured, §4) |
| `brand` / `brand-hover` / `brand-subtle` / `on-brand` | primary action, active nav, focus | `#2E5A12` / `#23450E` / `#EDF4E6` / `#FFF` (8.1:1) | `#2E5A12` | one strong colour per screen region |
| `accent` | second brand colour | harvest `#8F5D07` for text, `#D99A1A` for fills | `#E0A21E` | gold never carries text on white |
| `success` / `warning` / `danger` / `info` / `neutral` | status, always with a word | 5.4 / 5.6 / 5.8 / 5.7 : 1 | theme | never colour alone |
| `series-1…8` | chart series; each measure keeps its colour everywhere | §4 | – | see 22 §2 |
| `border` / `border-strong` / `control-border` (new) | dividers / strong dividers / field edges | `#E5E8E1` / `#D2D7CC` / – | theme | **field edges ≥ 3:1** (§4 fails today) |
| radius `sm/md/lg` | chips / inputs, buttons / cards | 8 / 10 / 16 px | mixed (54 values) | owner spec 10–14 px for cards: Studio uses 16, propose 14 |
| shadow `card/elevated/dropdown/modal` | depth | two-layer, text-tinted | 80 values | four steps only |
| motion `fast/base` | hovers / drawers | 140–220 ms; reduced motion respected | mixed | 150–250 ms (owner spec) |
| space | 4 px grid | `--st-1…` | mixed | 4/8 px (owner spec) |

Typography (both portals): one sans family for interface (Inter in the Studio; the farmer app keeps Manrope until a
decision), tabular lining numbers for every figure, sizes 12 / 14 / 16 / 20 / 28 / 32. Weight shows importance before
size does.

## 3. Per-portal differences (allowed)

| | Farmer | Government | Business |
|---|---|---|---|
| Density | comfortable (yard, phone, sunlight) | compact tables, comfortable cards | as government |
| Primary width | phone first | desktop first, works to 360 px | desktop first |
| Colour use | status-led | brand-led navigation, data colours in charts | same as government, partner badge |
| Themes | 3 after 09 §2 | light (default), dark, increase contrast | same |
| Targets | 44 px main phone actions | 40–44 px buttons (owner spec) | same |

## 4. Measured contrast of the Studio light theme (Verified, WCAG formula, 18 Dec)

| Token | On white | Needs | Result |
|---|---|---|---|
| text, text-2, muted | 18.4, 8.7, 5.5 | 4.5 | pass |
| success, warning, danger, info | 5.4, 5.6, 5.8, 5.7 | 4.5 (as text) | pass |
| series 1, 4, 6 | 8.1, 5.6, 4.5 | 3.0 (graphics, SC 1.4.11) | pass |
| series 2, 5, 7 | 4.2, 4.4, 4.1 | 3.0 | pass |
| series 8 `#A0937F` | 3.0 (2.8 on canvas) | 3.0 | **borderline** |
| **series 3 gold `#D99A1A`** (feed) | **2.45** | 3.0 | **fail** |
| **border `#E5E8E1`** (input and select edges, `.st-input`, `.st-select`) | **1.24** (border-strong `#D2D7CC` is 1.47) | 3.0, as the edge is the only thing showing the field on a white card | **fail** |

The two failures came in with the PR #208 recolour (this audit's own change). Fix (P2, small): feed series to a
darker gold (about `#B07A0C`, to be measured) with the lighter gold kept for area fills behind a darker line; input
edges to a new `control-border` token at ≥ 3:1 (about `#8C9488`, to be measured), or a filled input background plus the darker edge.

## 5. Not taken

Vuexy's code, CSS, images, icons and exact look (32). The build pack's Oriya colours (purple, magenta). Gradients on
work areas. Illustrations and greeting banners.
