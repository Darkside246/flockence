# 09 Flockence design system (farmer portal)

The shared foundation across farmer, government and business portals is in 21. This document covers the farmer
portal's current state and the clean-up it needs.

## 1. Today (Verified by `grep` on `7389e79`)

| Measure | Farmer app (`app/*.css`, 22 files) | Studio (`app/studio/studio.css`) |
|---|---|---|
| Lines of CSS | 4,488 | 532 |
| Custom properties | 293 (134 in `theme-system.css`) | 75 `--st-*` tokens |
| Distinct hex colours | 301 (540 uses) | 57 |
| `!important` | 314 | 20 |
| Border radius values | 54 | tokenised (16 / 10 / 8) |
| Box shadows | 80 | two-layer tokens per theme |
| Font sizes | 69 | brief's scale (28 / 16 / 32 / 14 / 12) |
| Themes | 8 (poultry, crystal, aero, heritage, workhorse, sol, terra, field) | dark, light, high contrast |
| Inline `style={{…}}` | 265 in 53 files | "few, tokens only" (`docs/AGRIDATA_STUDIO.md`) |
| Shared components | `components/ds` used by 12 files | `components/studio/*` used throughout |

The Studio is the better-built system: one token set, scoped, small. The farmer app grew by layers (refinement
stylesheets overriding earlier ones), which is why phase 13 found a button forced by `!important` three files away.

## 2. Direction

1. **One token vocabulary** for both, with portal-specific values (21 §2). Farmer app tokens are renamed to the same
   roles the Studio uses (surface, surface-raised, text, text-muted, border, accent, success, warning, danger, info,
   series 1–8), with aliases kept so nothing breaks while files move.
2. **Fewer themes.** Eight themes multiply every visual test by eight. Proposal: keep Poultry (default), one dark,
   one high-contrast; move the other five to "classic looks" frozen at their current appearance, or retire them with
   the owner's approval and an automatic switch to the nearest kept theme. Owner decision (17, decision 5).
3. **Remove `!important` chains** by deleting the refinement layers once their rules are folded into the component
   styles. Target under 30.
4. **Shared components first:** form field, select with no truncation, card, page header, data table, empty / error
   / loading states, chip, stat card. `components/ds` already has most; pages adopt them as they are touched.
5. **Target sizes:** 24 px minimum everywhere (fixes the 55 controls in 03 §1), 44 px for primary actions on phones.

## 3. Rules kept from AGENTS.md

Button rows always have a gap; inline, uniform, symmetrical; check phone and computer widths; a floating button never
covers content.

## 4. Glossary (screen words)

| Use | Not | Why |
|---|---|---|
| Flock | Batch | The navigation and farmers say flock. Database names stay. |
| Deaths (count), Losses (deaths + culls + missing) | Mortality on buttons | "Mortality %" stays for the rate. |
| Harvest (broilers), Slaughter only in the slaughter record | mixed | |
| Sales less costs | Economic profit | Plain words; definition on hover. |
| Record gaps | Farm data | What the page shows. |
| House | Pen (for the building) | Pen stays for a division inside a house. |
