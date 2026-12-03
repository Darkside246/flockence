# Reference values in code: where each comes from (KI-06, directive §23)

Status: **Provenance recorded; values not yet verified against the source documents.** Phase 3c, 2026-12-03.

Directive §23 asks for every target, ceiling and coefficient to name its source and edition, with no invented values. This page lists every such value the code uses today, the source the code cites and whether that source has been checked. Nothing in the code was changed.

**Why unverified:** the Ross Broiler Management Handbook 2025 PDF named in the directive is larger than the 10 MB limit of the page reader used in this session, so it was not read. Verifying needs the PDF read locally, with the owner's OK for the download, or an owner-supplied copy. The Cobb 2020 values in `lib/reference-library.mjs` were entered from that guide earlier; they too are listed for a re-check.

| Value in code | Where | Cited source (as written in code) | Edition named? | Checked? | Note |
|---|---|---|---|---|---|
| Whole-house target °C by age: 0 d 30, 3 d 28, 6 d 27, 9 d 26, 12 d 25, 15 d 24, 18 d 23, 21 d 22, 24 d 21, 27 d+ 20 (60–70 % RH, interpolated) | `lib/farm-engine.mjs` `BROILER_TARGET_C` | "Ross broiler handbook, whole-house target" | No | No | `lib/reference-library.mjs` says Ross handbooks are "not held". These two statements disagree; one must be corrected after the check. |
| Stocking ceilings 30 / 25 / 18 kg/m² (controlled / open-sided good / open-sided hot) | `lib/pen-layout-rules.mjs` `CEILING`; `lib/house-advisor.ts` `stockingLimitKgM2` (same numbers, two copies) | "Ross Broiler Management Handbook" / "Ross Management Handbook 2025" | One copy says 2025 | No | Planning ceilings, not legal limits (directive §18). The two copies should become one constant. |
| Feeder pans: 45–65 birds per pan | `lib/pen-layout-rules.mjs`, `lib/house-advisor.ts` `feederPanRange` | "Cobb Broiler Management Guide" / "Cobb Management Guide 2021" | One copy says 2021 | No | `lib/reference-library.mjs` names Cobb **2020**: which edition is it? |
| Nipples: 9 birds per nipple above 3 kg, else 12 | `lib/pen-layout-rules.mjs`, `lib/house-advisor.ts` `nippleRange` | "Ross Broiler Pocket Guide" / "Ross Pocket Guide 2025" | One copy says 2025 | No | |
| Bell drinkers: 90 birds each (text says 80–100) | `lib/pen-layout-rules.mjs` `BIRDS_PER_BELL` | "Ross Broiler Pocket Guide" | No | No | 90 is the midpoint of the quoted range. |
| Chain feeder 2.5–4 cm per bird | `lib/house-advisor.ts` `chainFeederRange` | none stated (basis "Cobb Management Guide 2021" on the page) | — | No | |
| Cobb air temperature by age × relative humidity (0, 7, 14 d) | `lib/reference-library.mjs` `COBB_AGE_TEMP` | Cobb Broiler Management Guide © 2020 | Yes (2020) | Entered from the guide earlier; re-check | |
| Cobb grown-bird temperature by stocking density (28–42 kg/m²) | `lib/reference-library.mjs` `COBB_DENSITY_TEMP` | Cobb 2020 | Yes | Re-check | |
| Brooder schedule (°F converted to °C) | `lib/reference-library.mjs` `THOMAS_TEMP` | Thomas 2017 | Yes | Re-check | Not one of the directive's named sources; keep only if the owner accepts it. |
| Hy-Line Brown targets | none in code | — | — | — | `NOT_HELD` lists Hy-Line guides: no layer breed targets are used, as required (§23: no invented targets). |

## Next steps
1. With the owner's OK, download the Ross 2025 handbook (and pocket guide) and read the tables locally. Record the page and table for each value, and correct any that differ, as a versioned change (directive §20).
2. Make one constant per value, with a source id and edition. Point `lib/pen-layout-rules.mjs` and `lib/house-advisor.ts` at it, and put the source and edition in each registry entry.
3. Settle the Cobb edition: 2020 or 2021.
