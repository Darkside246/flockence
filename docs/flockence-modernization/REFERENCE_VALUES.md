# Reference values in code: where each comes from (KI-06, directive §23)

Status: **the Ross values were checked against the Ross Broiler Management Handbook 2025 on 2026-12-03.** The Cobb and Thomas values are not checked yet. Phase 3c.

Directive §23 asks that every target, ceiling and coefficient name its source and edition, with no invented values. This page lists every such value the code uses today, the source the code cites, and the result of the check. **No value in the code was changed.** A correction is a versioned change (directive §20) and waits for the owner.

**Flockence is for the Caribbean first (owner, 2026-12-03).** Where a handbook gives a hot-climate or open-sided-house figure, that is the figure Flockence should use. Temperate figures, such as the EU 33–42 kg/m² densities, are secondary.

**Source checked:** *Ross Broiler Management Handbook 2025*, Aviagen. Downloaded with the owner's OK from `https://ross-intl.aviagen.com/assets/Tech_Center/Ross_Broiler/Aviagen-ROSS-Broiler-Handbook-EN.pdf` (17.3 MB, PDF 1.7) and read locally. The PDF is not stored in the repository. Page numbers are the handbook's printed page numbers.

| Value in code | Where | Ross 2025 says | Matches? | Tropical note |
|---|---|---|---|---|
| Stocking ceilings 30 / 25 / 18 kg/m² (controlled house / open-sided good / open-sided hottest season) | `lib/pen-layout-rules.mjs` `CEILING`; `lib/house-advisor.ts` `stockingLimitKgM2` (two copies) | "Stocking Density in Hot Climates", p. 98:<br>• controlled environment: max 30 kg/m² at processing;<br>• open-sided with poor control: max 20–25 kg/m²;<br>• hottest times of the year: max 16–18 kg/m²;<br>• open-sided with no control: no live weights above 3 kg. | **Yes.** 25 and 18 are the top of Ross's ranges. | This is the hot-climate table, the right one for the Caribbean. Two gaps: the code has no rule for "no control, above 3 kg", and it uses the upper end of each range. |
| Nipples: 12 birds per nipple below 3 kg, 9 above | `lib/pen-layout-rules.mjs`, `lib/house-advisor.ts` `nippleRange` | Table 5.4, p. 56: < 3 kg 12 birds per nipple; > 3 kg 9 birds per nipple. Brooding: Table 2.3, 10–12 per nipple. | **Yes** | Ross adds that the number depends on flow rate, climate and nipple design. Water needs rise about 6.5 % for each 1 °C above 21 °C, and "in tropical areas" long hot spells double daily water use (p. 56). Hot houses need the full count. |
| Bell drinkers: 90 birds each ("80–100") | `lib/pen-layout-rules.mjs` `BIRDS_PER_BELL` | Table 5.6, p. 58: 8 drinkers (40 cm) per 1,000 birds after brooding, which is **125 birds each**. At placement, 6 per 1,000. | **No, on purpose.** The code gives more drinking space than Ross. | **Owner decision D-16: keep 90** as a Flockence hot-climate margin. The code now cites it that way, with Ross's 125 beside it. The old "80–100, Ross Pocket Guide" citation is removed. |
| Feeder pans: 45–65 birds per pan | `lib/pen-layout-rules.mjs`, `lib/house-advisor.ts` `feederPanRange` (cited as Cobb 2021) | Table 5.8, p. 60: 45–80 birds per pan; use the lower ratio for birds over 3.5 kg. | Inside Ross's range but stricter. The code cites Cobb, which is not checked. | |
| Chain (track) feeder: 2.5–4 cm per bird | `lib/house-advisor.ts` `chainFeederRange` | Table 5.8, p. 60: 2.5 cm per bird, birds feeding on both sides of the track. | Lower bound matches; Ross gives no 4 cm. | |
| Whole-house target °C: 0 d 30, 3 d 28, 6 d 27, 9 d 26, 12 d 25, 15 d 24, 18 d 23, 21 d 22, 24 d 21, 27 d+ 20 (interpolated by **age**, "60–70 % RH") | `lib/farm-engine.mjs` `BROILER_TARGET_C` | Table 2.4, p. 27: the same temperatures (30 → 20 °C) set by **body weight** (44 g to more than 1,530 g), not age. RH is 60–70 % up to 3 days and **50 % after that**. After 27 days the target stays at 20 °C or follows bird behaviour. | **Values yes, basis no.** The code keys the table by age, the way earlier editions did, and states the wrong RH after day 3. | **Not suited to the Caribbean as it stands.** Table 2.5 (p. 29) lowers the target as humidity rises: at 70 % RH, 1,530 g birds want 19.3 °C, and day-old chicks 29.2 °C. Open-sided Caribbean houses at 75–85 % RH and 28–32 °C outdoors can never reach 20 °C. Showing "target about 20 °C" there is not useful advice. See KI-17. |
| Cobb air temperature by age × RH | `lib/reference-library.mjs` `COBB_AGE_TEMP` | Not checked (Cobb guide not read) | — | |
| Cobb grown-bird temperature by stocking density | `lib/reference-library.mjs` `COBB_DENSITY_TEMP` | Not checked | — | |
| Brooder schedule (Thomas 2017) | `lib/reference-library.mjs` `THOMAS_TEMP` | Not one of the directive's sources | — | Keep only if the owner accepts it. |
| Hy-Line Brown targets | none in code | — | — | No layer breed targets are used (§23). |

`lib/reference-library.mjs` says Ross handbooks are "not held". That is now out of date: the 2025 handbook has been read, though it is not stored in the repository. This page is the record of the check.

## Next steps
1. **Owner decisions:** bell drinkers are decided (D-16: keep 90). House-temperature advice for open-sided tropical houses is decided as heat-stress guidance (D-15, PR #155).
2. Make one constant per value, carrying its source, edition, page and table, and point `pen-layout-rules.mjs` and `house-advisor.ts` at it. This is a versioned change (§20) after the decisions above.
3. Add the hot-climate rule for open-sided houses with no environmental control: no target live weight above 3 kg.
4. Check the Cobb values against the Cobb guide (with the owner's OK to download it), and settle the edition: 2020 or 2021.

## Checked for the projection engine (8 December 2026)

The owner gave the OK to download the guides (8 December 2026, for [docs/projection-engine/DESIGN.md](../projection-engine/DESIGN.md)). The PDFs are not stored in the repository. **No value in the code was changed:** the projection engine does not exist in code yet.

| Source | Downloaded from | What was checked |
|---|---|---|
| *Ross 308 AP Broiler: Performance Objectives 2022*, Aviagen | `https://aviagen.com/assets/Tech_Center/Ross_Broiler/RossxRoss308AP-BroilerPerformanceObjectives2022-EN.pdf`, linked from aviagen.com/na Ross 308 AP page | See the first list below the table. |
| *Ross 308 / Ross 308 FF Broiler: Performance Objectives 2022*, Aviagen | `https://aviagen.com/assets/Tech_Center/Ross_Broiler/RossxRoss308-BroilerPerformanceObjectives2022-EN.pdf`, linked from aviagen.com/eu Ross 308 page | The same layout. Day 42: as-hatched 2,998 g, 207 g a day, 4,586 g cumulative, FCR 1.531. Male 3,222 g, 226 g, 4,886 g, 1.517. Female 2,774 g, 189 g, 4,286 g, 1.545. The same footnotes. |
| *Ross Broiler Management Handbook 2025* (read again) | the address above | See the second list below the table. |
| Cobb 500 guide and supplement | cobb-vantress.com | **Not reached:** the site dropped every connection from this machine. Still unchecked (KI-06). |
| CIMH Caribbean Climatology 1991-2020 | rcc.cimh.edu.bb/caribbean-climatology/1991-2020/ | See the third list below the table. |

**Ross 308 AP 2022:**

- Metric tables, day 0 to 56, for as-hatched, male and female: body weight, daily gain, average daily gain, daily intake, cumulative intake and FCR.
- Day 42 female: 2,856 g, 193 g a day, 4,369 g cumulative, FCR 1.530. This matches the owner's brief exactly.
- Day 42 male: 3,316 g, 231 g, 4,980 g, 1.502.
- Day 42 as-hatched: 3,086 g, 212 g, 4,674 g, 1.516.
- Footnotes: body weight is on-farm weight, with feed in the gut. Feed is per living bird. FCR includes the weight at placement and does not account for mortality.
- The booklet itself says that local factors, such as extreme climate or raw-material limits, may mean "average performance may be lower than the figures presented".

**Ross Broiler Management Handbook 2025:**

- **Water** (p. 56): at 21 °C, birds drink enough when water (L) ÷ feed (kg) "remains close to 1.6-1.8". Water usage = water drunk + spillage. **There is no ratio by drinker type in this edition.**
- **Weighing:** at least 100 birds or 1 % of the population, whichever is larger, every week (p. 36 and the weekly weighing steps).

**CIMH Caribbean Climatology 1991-2020:**

- Barbados normals are published only as charts, for the CIMH and GAIA stations: rainfall, mean, maximum and minimum temperature. There is no data file.
- The page says its information may be shared "on the condition that the source is clearly cited".
- Commercial use is not addressed. Access for organisations outside CariCOF goes through CIMH, at rcc@cimh.edu.bb.
- Not used until CIMH confirms.
