# 13 Performance and accessibility

Directive §16 and §18. Baseline `7389e79` for the farmer portal; `e6f64d2` (main, 18 Dec) for the Studio. Every number
below says how it was measured. Nothing here was run against a real farm's data.

## 1. Measurements taken (Verified)

| # | What | How | Result |
|---|---|---|---|
| M1 | Live sign-in page, signed out | `curl` from the owner's computer to `https://flockence.com/login`, 18 Dec, release `89c718e`; three repeats | HTML 11.9 KB; time to first byte 0.49–0.54 s |
| M2 | Script and style files on that page | `curl` of each `/_next/static/**` file the HTML names | 13 files (11 JS, 2 CSS); **838 KB uncompressed, 234 KB compressed** |
| M3 | Page weight and controls, every sidebar page | CI theme review harness, field `ux` (03 §1) | 816 controls in 31 views; **55 under 24 px**; 0 without an accessible name |
| M4 | Longest pages on a phone (390 px) | same harness | Harvest view 13,479 px; overview 8,434 px with every group open |
| M5 | Studio query engine speed | `runQuery` from `lib/studio-rules.mjs` on synthetic rows, Node 24, owner's computer (script kept outside the repo; method in 30 §3) | 36,500 rows 0.38 s · 365,000 rows 3.97 s · 900,000 rows 7.25 s, heap 239 MB |
| M6 | Unit tests on main | CI run 50268905999 (`e6f64d2`) | 797 pass, 0 fail; database isolation checks 41 pass, 1 skipped |

**Not measured (blocked):** Core Web Vitals in a real browser on a phone over a farm connection (no field data is
collected and no Lighthouse run was possible without a signed-in test farm on flockence.com, KI-08); database query
times on the VPS; signed-in page weights. These need the owner's test account (16 §5).

## 2. Performance findings

| ID | Priority | Finding | Evidence | Recommendation |
|---|---|---|---|---|
| PF1 | P1 | **The Studio loads every farm-day row into the app's memory for each query**, then adds them up in JavaScript. At about 10 µs a row (M5), one parish-by-month query over one year for 1,000 farms takes about 4 s of processor time before any database time, on a computer faster than the 2-vCPU VPS. Today's data is small, so it is not felt yet. | `lib/studio.ts` `loadRows` (`flockDayFact.findMany` for the whole period); M5 | Add the sums in PostgreSQL first: one `GROUP BY farm, bucket, parish, production` returning per-farm bucket totals (the rules still need per-farm values for the dominance check, never single days). Expected rows per query: farms × buckets instead of farms × flocks × days. See 18 §4. |
| PF2 | P2 | A comparison query loads the rows twice (current and previous period). | `studioQuery` | Same fix as PF1. |
| PF3 | P2 | Dashboards run one request per widget; a 12-widget dashboard is 12 queries, each with its own row load. Widgets below the fold wait until they near the screen (good). | `components/studio/use-studio-query.ts` | After PF1, keep per-widget requests (simple and cacheable per user); add a short per-user, per-query result cache keyed by scope, user and query (12 §3 rule). |
| PF4 | P2 | Overview on a phone is 8,434 px tall with all groups open. | M4 | The dashboard changes in 11 (estimate about 5,000 px). |
| PF5 | P2 | Sign-in page ships 234 KB compressed of scripts and styles for a form with two fields. | M2 | Check after a build analysis what the sign-in page pulls in; it should not need the farm app's shell. Measure again after. |
| PF6 | P3 | Long tables (flock records, finances) render every row. | `recent-records.tsx`, finances lists | Pagination already exists in some lists; apply the same limit and "show more" everywhere. Not needed for today's farm sizes. |
| PF7 | P2 | Offline: only the daily check and the offline records page queue entries; other forms lose what was typed when the signal drops, and queued records stay on the device after sign-out (12 S6). | `public/offline.*`, daily check queue | Drafts per user and farm for the longer forms (harvest, flock start, purchase), cleared on sign-out; nothing is sent twice (retry keys exist). |
| PF8 | Info | Charts are hand-drawn SVG and loaded on demand in the Studio; no chart library is shipped. | `components/studio/charts.tsx` | Keep. Do not add a chart library for looks. |

## 3. Accessibility findings (WCAG 2.2 AA)

| ID | Priority | Finding | Evidence | Recommendation |
|---|---|---|---|---|
| A1 | P1 | **55 controls under the 24 px minimum target** (SC 2.5.8), 24 of them on the harvest view and 10 on farm setup. | M3 | 24 px floor everywhere, 44 px for main phone actions (09 §2). |
| A2 | P2 | Long single pages (M4) make keyboard and screen-reader users move through 80+ fields to reach the save button on the harvest view. | 03 §1 | Show the next step after a save (07 W6). |
| A3 | P2 | Eight farmer themes: contrast is only checked visually in CI screenshots, not computed. | `tests/theme-visual.mjs` | Add a contrast check of each theme's text and status tokens (pure function over the CSS variables). |
| A4 | P2 | Studio delta arrows were red for "up" even when up is good news. **Fixed** on PR #208 (good/bad by measure; neutral where neither). | `components/studio/widget.tsx` | Keep the rule in 22 §2. |
| A5 | Info | No controls without accessible names in any captured view; charts have text summaries and table views; hidden figures use a hatch pattern plus words. | M3; `docs/AGRIDATA_STUDIO.md` | Keep. |
| A6 | Not checked | Screen-reader pass with NVDA or VoiceOver; zoom to 200 % and 400 % reflow on the signed-in pages; forced colours. | – | In 16 §2 as acceptance checks. |

## 4. Rules for every later change

1. No change ships without the M3 harness numbers for the pages it touches, before and after.
2. No chart, map or table library for looks; any new dependency needs a size and a reason.
3. Caches are keyed by farm, user and scope; nothing under `/api` is shared between people.
4. Analytical queries must never slow the farmer portal: the Studio's heavy work moves into grouped database queries
   (PF1) and, if needed later, a nightly summary table (18 §4), not a second database.
