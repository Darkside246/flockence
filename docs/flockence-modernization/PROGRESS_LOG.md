# Progress log

Newest entry first. Statuses: Not started · In progress · Implemented, pending verification · Verified · Blocked · Approval required. No percentages; claims point at evidence.

> **Combined log.** Each phase branch added its own entry to this file, so no single branch held the whole record. This version gathers every entry from the 38 open modernization PRs (#136–#173) and the §49c branch into one place, newest first. Each entry's text is unchanged, with one added line naming its branch and PR. None of these PRs is merged or deployed; the integration branch `integration/modernization-2026-12-04` combines them for review.
---

**Date and time:** 2026-12-04 (Phase 14)
**Phase:** 14 Final delivery and deployment readiness (directive §61, §58, §79)
**Task:** Rollback instructions, readiness assessment, outstanding issues, and evidence for every §79 deliverable
**Status:** Done before deployment; the live checks follow an approved deploy
**What was changed (documents only):**
- `ROLLBACK.md` is rewritten for #174.
  - No schema, SQL or dependency change, so a rollback is an application switch: automatic on a failed start, otherwise the release script's undo line.
  - It explains how the old release reads every record the new one writes (D-17, D-18, retry keys, `LAYER_PLANNING_V1`).
  - Restoring the pre-release dump is not a rollback step.
- `DEPLOYMENT_READINESS.md` (new): the verdict, what was verified (CI run 47433501457: 944 tests, 943 pass, 0 fail, 1 skipped by design), what changes on the server, the owner's deploy steps, risks, the live checklist gathered from every "still to check" entry, and what is not covered.
- `DELIVERY_REPORT.md` (new): each §79 deliverable with its status and evidence. Partial: formula references (Cobb and Hy-Line), forecast validation (real data), accessibility (screen reader, headings) and lint (none configured).
- `CHANGED_FILES_2026-12-04.md` (new): 311 files against `main` (199 added, 112 changed, none removed); none under `prisma/` or `ops/`.
- `INSTITUTIONAL_READINESS.md` gains the future government-dashboard architecture (§58: ownership, consent, provenance, aggregation and suppression, reporting periods, privacy, authorisation) and data definitions for every §58 measure, with source, formula id and readiness. One gap: farms have no stored parish or area.
- `MASTER_PLAN.md`: phase 14 status.
- **Test fix (found by CI on this commit):**
  - Four database tests that save through the routes took "today" as the UTC date. After 8 pm in Barbados that is tomorrow on the farm, so the routes refused it as a future date. CI run 47461655274 at 01:30 UTC failed §66 this way.
  - Those tests are `egg-lifecycle`, `duplicate-submission`, `harvest-processing` and `offline-security-concurrency`. They now use the farm's calendar date (`calendarDateInTimeZone`), as the routes do.
  - `analytics` and `flock-cycle` keep the UTC date: the analysis area (`lib/flock-day-rules.mjs`) builds its days by UTC, so they must match it.
  - Whether flock-days should follow the farm's calendar is recorded as KI-19.
  - Already in the tests before this work; no app code changes.
**Not changed:** no application code.
**Verified:** `npm test` and `npx tsc --noEmit` locally after the change (see TEST_RESULTS.md); CI on push.
**Approval required:** merging #174 and deploying (DEPLOYMENT_READINESS.md §3).

---

**Date and time:** 2026-12-04 (session 6, phase 13)
**Phase:** 13 Full regression and visual quality review (directive §76–77)
**Task:** Compare the branch with `main`: routes, contracts, permissions, acceptance scenarios, build; before-and-after screenshots of every main page at three widths; fix what the review finds
**Status:** Done for what can be checked before deployment; in PR #174. The review on https://flockence.com with real records needs the owner's merge and deploy approval. Full record: REGRESSION_2026-12-04.md.
**What was checked:**
- Routes: none removed (209 on `main`, 218 on the branch), no method changed, no permission or farm-scope check dropped; the 9 new routes check the user and the farm.
- §62–75: every scenario has a test; CI ran them all, 940 tests, no failures; type check and production build pass. The project has no linter (noted, not added).
- Screenshots: the existing CI visual review now runs on `modernization/*` PRs: `main` and the branch built against a disposable seeded database, 33 pages plus sign-in, menu and search at 1440, 820 and 390 px, about 100 screenshots each side. It now waits for data, opens the overview's groups, records every problem (overflow, recorded totals, theme photo, anything a floating button covers) and fails the "after" job if any were found.
**What was fixed (15 findings, table in REGRESSION_2026-12-04.md):**
- The floating Record activity button covered content on about 50 screens. It is now part of the navigation: under Search in the sidebar, and **Record** in the middle of the phone's bottom bar. No floating button is left.
- Flocks table widened the page on a tablet (a hidden column heading escaped the scroll box). Trace printed "null" for unrecorded details (from `main`). Data quality counted 15 days as the last 14 and missed the first day's checks (from `main`).
- Layout, per the owner's rule: Finances cards two by two with matching heights; buttons beside fields line up with the box (Receive stock, Save location, Record temperature); the supplier picker lines up with its neighbour; empty form wrappers leave no gap; the bar's Record icon matches the others.
- `/api/day-records` now sends `Cache-Control: private, no-store`.
**Verified:** `npm test` 669/669; CI run 47429995716: before and after screenshot jobs pass with no problems and no overflow, 940 tests pass. Confirming run for the last fixes in TEST_RESULTS.md.
**Not covered yet:** the live site; roles other than owner in pictures; 320 and 1920 px; every page pair by eye (about ten looked at; the automatic checks cover all).
**Approval required:** merging and deploying PR #174.

---

**Date and time:** 2026-12-04 (session 6, phase 12c)
**Phase:** 12 Forecasting and exceptions, third slice (directive §31)
**Task:** Data-quality review: find more kinds of bad or missing records, say what each throws off, show the records behind it and where to put it right
**Status:** Built; in PR #174, awaiting CI and review. Not checked on screen yet.
**Survey:** Farm data > Data quality (`/api/data-quality`, `lib/farm-data.ts` `dataQuality()`) already checked flocks that do not balance, head counts against records, birds by house, missing daily checks, feed counts with no reason and feeds never counted. It did not look for double entries, implausible weighings, missing egg collections, feed store below zero, quiet thermometers or transfers never received, and did not say what an issue affects. Extended that tab rather than adding a page.
**What was changed:**
- `lib/data-quality-rules.mjs` (pure, `data-quality-2`) with `.d.mts`: the limits in one place (`DQ_LIMITS`), what each area affects (`DQ_IMPACT`), and the rules: `duplicateGroups` (same flock, day, kind and amount saved again within 10 minutes), `implausibleWeights` (broiler average above 6 kg, "may be grams" from 100; a drop of over 20% within 14 days), `weighingGap` (past day 7 and never weighed, or not weighed for 10 days; unknown age is not guessed), `missingDays`, `staleSensors` (no reading for 24 hours, among thermometers seen in the last 30 days), `openTransfers` (sent, still pending after 3 days), `sortIssues` (fix before check, then by area), `withImpact`.
- `dataQuality()` adds: feed store below zero (fix, from the feed ledger), possible double entries in losses, feed put out, weighings and feed bought (last 60 days), broiler weighings that look wrong or are overdue, laying flocks' days with no egg collection in the last 14 (fix above 3 days), quiet thermometers, transfers not received. Each issue carries the records that raised it and what it affects; the result carries `version` and `limits`. Read-only: nothing is changed; corrections stay in the existing workflows, where a cancelled record keeps its snapshot, reason and who cancelled it.
- Page: each issue shows its area, the records, "Affects: …", and an Open link named for the issue; "How these checks work" lists the limits, says they flag what is worth a look (not veterinary or legal thresholds) and gives the version.
**Not changed:** any record, permission or endpoint other than the added fields; the existing checks.
**Verified:** `tests/data-quality-rules.test.mjs` (9 tests); `npm test` 660/660. `npx tsc --noEmit`: the page is clean; the errors left in `lib/farm-data.ts` are the borrowed Prisma client not knowing `farmTransfer`, `provenance` and `sharingConsent` (KI-09; the existing code hits the same); the transfer fields were checked against `prisma/schema.prisma`.
**Next:** run both backtests on the server once this branch is there; owner picks the forecast methods (D-20). Then phase 13 regression and visual review.
**Approval required:** merging PR #174.

---

**Date and time:** 2026-12-04 (session 6, phase 12b)
**Phase:** 12 Forecasting and exceptions, second slice (directive §26)
**Task:** Backtest the feed forecast behind Feed buying; state how it was made; say when unrecorded days pull it down
**Status:** Built; in PR #174, awaiting CI and review. Method choice follows D-20: decided on the farms' real records.
**Survey:** `feedCoverage` (days of feed left) is registered but not shown anywhere. The feed forecast farmers see is Feed buying on the overview (`/api/procurement`): each active flock's last 7 days of feed put out less taken back, ÷ 7 (a day with no record counts as 0), × days to harvest (broilers) or the supplier lead time (layers), plus a two-day safety stock, against the feed ledger's store figure.
**What was changed:**
- `lib/feed-backtest.mjs` (pure, `feed-backtest-1`): replays each flock's feed records; from every day it forecasts the feed for the next 7 and 14 days with today's method, "recorded days only" (the same 7 days averaged over days that have a record) and "use trend" (a straight line through the recorded days of the last 14, carried forward). Only stretches where every day ahead was recorded are scored. Reports average error, average bias (below zero = says too little feed), how often it was short by over 10%, by broiler/layer and 7/14 days, and separately after weeks with unrecorded days.
- `scripts/backtest-feed.mjs`: read-only, for the server: the same on real feed records, per farm and together, figures only.
- `/api/procurement` returns `method` (version `feed-use-7d-1`, inputs, assumptions, limitations) and each flock's `daysRecorded` of the last 7. The Feed buying card labels projected need and reorder as forecasts, says by name which flocks lack feed records this week ("those days count as no feed, so the need shown is too low"), and has "How this forecast was made". **The figures themselves are unchanged.**
**Backtest result (synthetic, seeded):** 20 broiler flocks (800–1,200 birds, (12 + 4.6 × age) g a bird a day) and 6 layer flocks (500–800 hens, 115 g a day).
- Every day recorded: broilers, today's method said 28.3% too little for the next 7 days and 40.5% too little for 14, short by over 10% in 99.5–100% of cases; use trend 3.2% and 3.3% error, no bias. Layers: today's method 2.1% / 1.8% (best); use trend 3.4% / 4.1%.
- 15% of days unrecorded: layers, today's method 12.8% too little (short by over 10% in 64.7% of cases); recorded days only 0.1%. Broilers: today 34.7% / 46.6% too little; use trend 3.5% / 4.4%.
**What this means:** on this evidence Feed buying would tell a broiler farm to buy too little feed nearly every time, worse with a long time to harvest. Following D-20 the method is not switched until `node scripts/backtest-feed.mjs` has run on the farms' records. A likely outcome to put to the owner then: use trend for broilers, recorded days only for layers.
**Not changed:** feed on hand, projected need, safety stock or reorder figures; any record, permission or endpoint beyond the added fields.
**Verified:** `tests/feed-backtest.test.mjs` (8 tests, including both synthetic backtests); `npm test` 651/651. `npx tsc --noEmit`: no errors in changed files (KI-09).
**Next in phase 12:** run both backtests on the server once this branch is there; then the data-quality presentation (§31).
**Approval required:** merging PR #174; any change of forecast method.

---

**Date and time:** 2026-12-04 (session 6, phase 12a)
**Phase:** 12 Forecasting and exceptions, first slice (directive §26)
**Task:** Backtest the growth forecast against a simple baseline; state how every forecast was made
**Status:** Built; in PR #174, awaiting CI and review. **Owner decision pending** on the method shown (below).
**Survey:** two forecasts exist and are labelled FORECAST: feed days left (`feedCoverage`, store ÷ recent daily use) and the broiler weight forecast (`growthForecast`: a straight line through all weighings with 3–4 weighing days, a quadratic with 5 or more, with a 95% prediction range), shown on a flock's numbers. Neither had been backtested, and the weight forecast did not state its method version, inputs, sufficiency, assumptions or limits.
**What was changed:**
- `lib/forecast-backtest.mjs` (pure, `growth-backtest-1`): replays each flock's weighings; from every point with 3+ weighing days it forecasts each later weighing up to 21 days ahead three ways: the fitted forecast shown today, the baseline "last weight + daily gain between the last two weighing days", and a candidate "gain trend" (last weight + the daily gain at the last weighing, from how the gain changed over the last three weighing days). Reports average error (kg and %), error by 1–7, 8–14 and 15–21 days ahead, how often the 95% range held the recorded weight, and a verdict; fewer than 20 comparisons says "not enough history".
- `scripts/backtest-growth.mjs`: read-only, for the server: the same backtest on real live weighings, each farm on its own and all together, printing error figures only (no names).
- `growthForecast` now returns `method` (version `growth-fit-1`, inputs, sufficiency, assumptions, limitations); the insights endpoint adds `generatedAt`. A flock's numbers show the forecast with a "Forecast" label and "Not a recorded weight", and "How this forecast was made" (made, forecast for, from which weighings, method, data, range, assumptions, limits).
**Backtest result (synthetic, seeded; gate evidence until real data is run):** Gompertz broiler growth (about 3 kg at day 42), 30 flocks, 10 birds per weighing.
- Weighed weekly (days 7–42), 180 comparisons: fitted forecast 0.565 kg average error (23.4%); baseline 0.342 kg (14.0%); gain trend 0.242 kg (9.7%). **The forecast shown today is 65% worse than the baseline**; gain trend is 29% better than the baseline. The fitted forecast's 95% range held the weight 92.8% of the time.
- Weighed twice a week, 1,170 comparisons: fitted 0.278 kg (18.1%), baseline 0.325 kg (19.0%), gain trend 0.305 kg (17.0%): the fitted curve is 14% better than the baseline, but its 95% range held the weight only 61.4% of the time (too narrow).
**Owner decided (D-20), 2026-12-04: wait for real data.** The current method stays until the server backtest has run. Earlier note: per §26 a method that does not beat the baseline should not be shown as the better estimate. Options: (a) switch the shown forecast to gain trend now on this synthetic evidence; (b) first run `node scripts/backtest-growth.mjs` on the server and decide on the farms' own weighings; (c) keep it as it is. Until then the forecast states the straight-line limitation in "How this forecast was made".
**Not changed:** the forecast's numbers, any record, endpoint or permission. Forecasts never create records.
**Verified:** `tests/forecast-backtest.test.mjs` (9 tests, including both synthetic backtests); `npm test` 643/643. `npx tsc --noEmit`: no errors in changed files (KI-09).
**Next in phase 12:** the decision above; a backtest of feed days left; then the data-quality presentation (§31).
**Approval required:** merging PR #174; the forecast method.

---

**Date and time:** 2026-12-04 (session 6, §56a)
**Phase:** Accessibility (§56), first slice
**Task:** WCAG 2.2 AA from the source: contrast, focus, labels, headings, tabs, status messages, focus not obscured
**Status:** Built; in PR #174, awaiting CI and review
**Survey (source):**
- Already sound: contrast for text, muted text, button text, danger text and field borders in all eight themes (checked by a script and by `tests/theme-contrast.test.mjs`); a visible focus ring on every interactive element; global reduced motion; all 553 fields named (`tests/accessibility.test.mjs`); icon-only buttons named; alt text; skip link; native dialogs (focus held, Escape closes); drag has an alternative (Studio's builder has Move buttons; the farm map has latitude and longitude fields).
- Gaps: eight save or error messages appeared without a live region, so a screen reader stayed silent after Save (4.1.3); none of the ten tab lists answered to arrow keys; on a phone the sticky title bar, bottom bar and Record button could hide the focused field (2.4.11); 14 pages go from the page title (h1) straight to section headings at h3.
**What was changed:**
- The eight messages carry `role="status"` (or `role="alert"` for load errors): Flocks, Inventory, Health (new case, tests, treatments), Farm Vision, layer planning, manure, processing and tasks.
- `lib/tab-keys.mjs`: Left/Right (wrapping), Home and End move to and choose a tab, skipping disabled ones; on all ten tab lists.
- Phones: `scroll-padding-top` and `scroll-padding-bottom` keep the focused item clear of the 52px title bar, the bottom bar and, where shown, the Record button.
**Decided, not changed:** heading levels. h3 is the app's section level on about 45 components and 14 pages; a skipped level is advisory under WCAG, not an AA failure. Making them h2 changes their size (h2 22px, h3 18px) and theme rules written for h3, so it needs a visual pass: do it with the width-by-width check after a deploy.
**Not changed:** no record, endpoint, permission or wording beyond the attributes above.
**Verified:** `tests/screen-reader.test.mjs` (6 tests); `npm test` 634/634. `npx tsc --noEmit`: no errors in changed files (KI-09).
**Not verified:** with a real screen reader (VoiceOver, TalkBack, NVDA) on flockence.com after a deploy.
**Approval required:** merging PR #174.

---

**Date and time:** 2026-12-04 (session 6, §55a)
**Phase:** Responsive and mobile-first behaviour (§55), first slice
**Task:** Phones in a poultry house: gloved touch, quick entry, keyboard, sideways scroll, offline
**Status:** Built; in PR #174, awaiting CI and review
**Survey (source):** the 44px touch rule covered normal controls but not the small ones (`--control-h-sm`, 32px: row actions, title-bar actions, flock actions); fields were 14px, so iOS zooms the page on every tap into a field; the viewport let the keyboard cover dialogs; the layer pages had two "tables" built from div grids (one 880px wide) that screen readers could not read as tables; canvas and iframe were not width-contained; no page said the phone was offline except the daily check's own badge. Already sound: wide two-column layouts (Flocks, Layers, Inventory, Farm Vision) fold to one column; dialogs cap at 100dvh and scroll; the floating Record button sits above the bottom bar with room left under the content.
**What was changed:**
- Touch screens (`pointer: coarse`): `--control-h-sm` becomes 44px too.
- Phones and touch screens: fields 16px, so typing does not zoom.
- `viewport.interactiveWidget: "resizes-content"`: the keyboard shrinks the page, so a dialog's Save button stays reachable (Android Chrome; iOS already scrolls the dialog).
- Layers and Layer performance: "Laying rate by day" and "Layer flocks compared" are real `ds-table`s with scoped headers and right-aligned figures, scrolling inside their own region; dates as "3 Dec 2026". The old grid styles are removed.
- `canvas` and `iframe` contained to the width; paragraphs, list items, labels and small text wrap long identifiers (table cells keep their scroll instead).
- `OfflineNotice` (every page, from the root layout): "No connection." plus what still works (the daily check queues on the phone; other records need a connection). A plain band at the top that scrolls with the page, announced as a status, gone when the connection returns.
**Not changed:** no record, endpoint, permission or camera/upload behaviour.
**Verified:** `tests/responsive.test.mjs` (6 tests); `npm test` 628/628. `npx tsc --noEmit`: no new errors in changed files (the `@fontsource-variable/manrope` import error in `app/layout.tsx` is the borrowed install, KI-09).
**Not verified (needs a browser on flockence.com after a deploy):** every page at 320, 375, 390, 768, 1024, 1280, 1440 and 1920 px, portrait and landscape, for sideways scroll; dialogs with the keyboard open on Android and iOS; camera live view and photo upload on a phone. This slice was checked from the source only.
**Next:** §56 screen readers and keyboard; then the width-by-width pass on the live site after a deploy.
**Approval required:** merging PR #174.

---

**Date and time:** 2026-12-04 (session 6, §53b)
**Phase:** Professional tables (§53), second slice
**Task:** Sorting where supported; rarely used row actions in one consistent menu
**Status:** Built; in PR #174, awaiting CI and review
**Survey:** no farm table sorted. Three tables carried a row of buttons: Flocks (Edit, Close, Delete), Suppliers (Edit, Make inactive) and the platform's data programmes (Preview, Dry run, Open/Close). Of the long record lists, Flocks, Inventory stock, Batch profitability and Suppliers load the farm's whole list; Recent expenses is the latest 100 only (`take: 100`).
**What was changed:**
- `lib/table-sort.mjs` (pure): numbers numerically, words naturally ("Pen 2" before "Pen 10"), dates by time; a value that is not known always sorts last, never as 0; ties keep the server's order. Words start A to Z, figures and dates largest or newest first (FCR and use-by lowest/soonest first); pressing again reverses.
- `components/ds`: `useTableSort` and `SortHeader` (the whole header label is a button, an arrow shows the direction, `aria-sort` on the sorted column); `DataTable` columns can take `sortValue`. `RowMenu`: a "More" button (named "More actions for <row>" for screen readers) opening a short list fixed to the screen, so a sideways-scrolling table never cuts it off; Escape or a click elsewhere closes it and focus returns to More; destructive items in red.
- Sorting on Flocks (flock, live birds, age, harvest, target weight), Inventory stock (product, quantity, weight, lot, use-by, cost), Batch profitability (all nine columns) and Suppliers (name, kind). Rows show in the server's order until a header is pressed.
- Flocks: Edit flock stays visible; Close flock and Delete flock (which still asks for the typed confirmation) move under More. Suppliers: Edit stays; Make inactive/active moves under More.
**Left as they are:** Recent expenses (the latest 100 only: sorting would mislead, so it stays newest first; the full history is under Transaction history); the platform programmes row (Open/Close changes what is shared with a partner, so it stays visible beside Preview); the platform farm table (a server page for one administrator); small summary tables. On a phone the Flocks list shows as cards without headers, so it keeps the server's order there.
**Not changed:** no record, endpoint, permission or confirmation step.
**Verified:** `tests/table-sort.test.mjs` (8 tests); `npm test` 622/622. `npx tsc --noEmit`: no errors in changed files (KI-09).
**Still to check:** on flockence.com after a deploy: sort headers on Flocks, Inventory, Reports and Suppliers at computer width; the More menu opening near the bottom of a page, at phone width, and with a keyboard.
**Next:** FormField as forms are touched; §55–§56 phone widths and screen readers.
**Approval required:** merging PR #174.

---

**Date and time:** 2026-12-04 (session 6, §53a)
**Phase:** Professional tables (§53), first slice
**Task:** One table design language: one table style, scoped headers, aligned numbers, consistent dates
**Status:** Built; in PR #174, awaiting CI and review
**Survey:** 44 tables. Most were already on the shared table (`ds-table` in a scrolling `ds-table-wrap`, scoped headers). Gaps: five tables still on the older `data-table` style (the overview's "Recorded figures in detail", Suppliers, both tables in a flock's numbers, Farm Vision's flock table, which also had headers without scope); number columns left-aligned in those; and dates in tables shown in the browser's default format (for example 12/3/2026 on one page and 3 Dec 2026 on the next).
**What was changed:**
- Those five tables use the shared table, with numbers right-aligned and every header scoped; Farm Vision's flock names are row headers.
- Dates in tables come from `lib/ds-format.mjs`: a calendar date as "3 Dec 2026" (`formatDate`: hatch date, expected harvest, expense date, use-by date, planning targets) and a moment as "3 Dec 2026, 14:05" in the farm's own time (`formatDateTime`, new: device and sensor readings, feed counts, journey departure and arrival). A missing date shows "—" (Not known).
**Left as they are:** Studio's own `st-table` (the research catalogue's published-statistics design); the sensor layout grid (a grid of settings inputs, not records); mixed-text columns (transport "Birds", device "Reading").
**Not changed:** no record, value, sort order, export or permission.
**Verified:** `tests/tables.test.mjs` (5 tests: one style, scoped headers across every farm table, shared date formats, number alignment); `npm test` 614/614. `npx tsc --noEmit`: no errors in changed files (KI-09).
**Still to check:** on flockence.com after a deploy, the converted tables at phone width (horizontal scroll) and dates on Flocks, Finances, Inventory and Devices.
**Next in §53:** sorting and row-action menus where tables have many actions; then §55–§56 phone widths and screen readers.
**Approval required:** merging PR #174.

---

**Date and time:** 2026-12-04 (session 6, §52b)
**Phase:** Professional forms (§52), second slice
**Task:** Units next to number fields ("Place units next to numerical controls")
**Status:** Built; in PR #174, awaiting CI and review
**Survey:** every number field in a label was checked for a unit in its label text. 26 had none. Twelve fields, plus the egg grades, were ambiguous and now show a unit:
- birds: Farm operations, mortality "Number" and transport "Dead on arrival"; slaughter "Dead on arrival" and "Refused alive by the processor"; health case "Deaths so far".
- eggs: Egg production "Cracked / broken", "Kept for the house", "Set for hatching" and each egg grade.
- m or ft (following the pen's chosen unit): Farm setup pen "Length" and "Width".
- °: Settings "Latitude" and "Longitude".
Left as they are: housing equipment counts (feeder pans, nipples, fans: the label is the unit); Inventory, manure and feed-used quantities (a unit field sits beside them); sale and household quantities for products (the unit depends on the product); quick-log and settings fields whose labels come from data.
**What was changed:** `Unit` in `components/ds` (the same `ds-field-control` / `ds-field-unit` look as FormField's unit) wraps the box; `app/styles/base.css` keeps a field with a unit on the same row as its neighbours (owner's layout rule).
**Not changed:** no value, name, validation or saved record.
**Verified:** `tests/form-units.test.mjs` (2 tests); `npm test` 609/609. `npx tsc --noEmit`: no errors in changed files (KI-09).
**Still to check:** on flockence.com after a deploy, at phone and computer widths: the egg round, the transport form and Farm setup's pens, with fields in line.
**Next in §52:** the shared FormField on forms as they are touched; then §53 tables.
**Approval required:** merging PR #174.

---

**Date and time:** 2026-12-04 (session 6, §52a)
**Phase:** Professional forms (§52), first slice
**Task:** No duplicate submissions ("Do not trigger duplicate submission")
**Status:** Built; in PR #174, awaiting CI and review
**Survey:** 53 files hold forms. 12 of them, with 22 forms that save records, had nothing stopping a second submit while the first was saving: Finances (feed purchase, expense, sale, household use), Inventory (stock, storage place, temperature), Farm operations (weight, mortality, transport), Feed settings (3), Flocks (new flock, mortality), Health (case, test, treatment), the daily flock check, manure, processing and tasks. A double tap, a second Enter or a slow connection could save the same sale or death twice. Feed purchases and mortality on Farm operations send a new submissionId on every submit, so the server cannot tell the two apart.
**What was changed:**
- `lib/submit-once.mjs` (tested): a gate that runs one submission at a time. A submit while one is in flight is ignored, and its native submit is prevented so the page does not reload. A failed save frees the form.
- `components/use-submit-once.ts`: `useSubmitOnce()` gives `once(handler)` and `busy`.
- The 22 forms submit through it. Their submit buttons are disabled while saving and read "Saving…" (the storage-place and processing buttons keep their own labels and are disabled).
**Not changed:** no route, record, field, validation or permission; the server's own checks and submissionIds stay. Values, errors and focus behave as before.
**Verified:** `tests/submit-once.test.mjs` (3 tests); `npm test` 607/607. `npx tsc --noEmit`: no errors in changed files (KI-09).
**Still to check:** on flockence.com after a deploy, a double tap on Record sale and Record mortality saves one record.
**Next in §52:** units next to numeric fields where the label has none (Farm operations: Number, Crates; Egg production: Cracked / broken, Kept for the house; Pack eggs: Number of cartons), and the shared FormField on forms as they are touched.
**Approval required:** merging PR #174.

---

**Date and time:** 2026-12-04 (session 6, §50e)
**Phase:** Standardized page layouts (§50), fifth slice
**Task:** Consistent loading, empty and error states on the pages that had none
**Status:** Built; in PR #174, awaiting CI and review
**Why:** Flocks, Inventory, Health, Planning and Reports showed their empty message ("No active flocks", "No inventory recorded", "No data recorded") while still loading, and also when loading failed. Health and Reports read an error answer as if it were the list, so a signed-out or failed request showed 0 open cases or "No data". A failed load looked like an empty farm.
**Survey first:** the body order under the header (key figures, filters, records, supporting detail) already holds on the workspace pages; the `stats` rows found lower down on Finances, Egg production, Pack eggs and Performance are form previews and results, not page key figures. So this slice is the states.
**What was changed:**
- `lib/page-load.mjs` (tested): `loadList(url, what)` fetches one list and throws with the server's own message when the request fails or the answer is not a list; `loadStatus` gives loading, ready or failed.
- `LoadState` in `components/page-states.tsx`: a busy skeleton while loading (announced to screen readers), an alert with Try again when the load failed, nothing once ready.
- Flocks, Inventory, Health (overview, treatments and tests tabs), Planning (broiler plans) and Reports use them; the empty message shows only once the records have arrived. On Flocks and Inventory, a refresh after saving that fails keeps the list on screen with a message.
**Not changed:** no route, record, form or permission. Health's New problem form stays usable while the records load.
**Verified:** `tests/page-load.test.mjs` (5 tests); `npm test` 604/604. `npx tsc --noEmit`: no errors in changed files (KI-09).
**Still to check:** on flockence.com after a deploy, each page loading, and with the connection off (Try again).
**Next:** §52–§53 forms and tables onto the shared parts.
**Approval required:** merging PR #174.

---

**Date and time:** 2026-12-04 (session 6, §50d)
**Phase:** Standardized page layouts (§50), fourth slice
**Task:** One header structure on the remaining workspace pages
**Status:** Built; in PR #174, awaiting CI and review
**What was changed:**
- Every workspace page's header is now the same: title, one-line description, then the page's actions. Decorative badges and kickers are gone from Account, Cameras, Farm data, Housing, Movements, Operations, Team, Farm Vision and the two health record pages. On Account the person's role moved into the description line ("email · Owner"), so it is still shown.
- New header actions in `lib/page-actions.mjs`, each leading to a section or tab already on its page (tested): Flocks: Start a new flock, Record mortality (were hand-made buttons, same targets); Egg production: Record eggs; Farm operations: Record the daily check; Movements: Send birds or feed, Count the feed; Cameras: Set up a camera.
- Header links to other views that the menu already lists were removed: Egg production (Manage flocks, View egg inventory), Pack eggs (Daily egg round, Egg inventory), Performance (Daily round, Reports). Layer performance keeps its links back to the egg pages, as decided earlier.
- `tests/page-actions.test.mjs`: 26 workspace pages checked for the header structure (a title, a description, no badge or kicker); pages with registered actions show them only through `PageActions`.
**Not changed:** no form, record, route or permission; the sections still decide who may save.
**Verified:** `npm test` 599/599. `npx tsc --noEmit`: no errors in changed files (KI-09).
**Still to check:** the headers on flockence.com after a deploy, on a phone and a computer.
**Next in §50:** the body order under the header (key figures, filters, records, supporting detail) on the pages that still differ.
**Approval required:** merging PR #174.

---

**Date and time:** 2026-12-04 (session 6, laying page per flock)
**Phase:** Layers and planning (§44) with charts (§54)
**Task:** A full laying page, one per layer flock (owner: "One per flock")
**Status:** Built; in PR #174, awaiting CI and review
**What was changed:**
- `/layers/<flock>`: the flock's age (marked when estimated from the age when bought), stage, house and breed; four key figures (live hens with losses in 12 weeks, laying rate in the latest recorded week against the flock's own best week, eggs and saleable eggs, feed per dozen saleable eggs); the plan's notices (drop from best, no recent collection, past end of lay, time to order); a 12-week laying-rate chart with the best week marked and a table view (rate, eggs, saleable, feed, feed per dozen, losses); the plan (stage by age, planned end of lay, order chicks by, order pullets by, eggs since placed and per hen housed, last collection). Actions: Record eggs, Pack eggs, All layer flocks.
- `lib/laying-flock.mjs` (pure, tested): week-by-week rows. A week with no collection is "not recorded", never 0; feed per dozen only when feed and saleable eggs are both recorded (feed put out ÷ dozens of saleable eggs, as Layer performance); losses with no record count as none recorded.
- `GET /api/layers/[id]`: read-only, signed in, this farm's layer flocks only (404 otherwise); live hens from the flock ledger (shown as "Not known" with a reason when the records do not add up); the same plan and planning ages as Planning.
- Flock names on Planning's layer plans and on Layer performance's flock comparison link to the flock's page.
**Not changed:** no schema, data or existing route.
**Verified:** `tests/laying-flock.test.mjs` (7 tests); `npm test` 597/597. `npx tsc --noEmit`: no errors in changed files (KI-09).
**Still to check:** a layer flock's page on flockence.com after a deploy, on a phone and a computer, against Planning and Layer performance for the same flock.
**Approval required:** merging PR #174.

---

**Date and time:** 2026-12-04 (session 6, overview trend lines)
**Phase:** Overview (§40) and charts (§54)
**Task:** A small 12-week trend line under each overview key figure that has a history (owner agreed)
**Status:** Built; in PR #174 (the one combined PR the owner asked for), awaiting CI and review
**What was changed:**
- `lib/overview-trends.mjs` (pure, tested): per week for the last 12 weeks:
  - live birds at the week's end, from each flock's own ledger count (`ledgerLive`, the same calculation as the dashboard), for all flocks, broilers and layers; a flock not yet placed counts 0;
  - eggs collected per week;
  - feed in store at the week's end, by the dashboard's rule (bought − put out + taken back, up to that day);
  - recorded losses per week.
- Gaps, not invented values: a week where any flock's records do not add up is a gap in the live-bird line (a partial total would look like a drop); a week with no egg collection is a gap; no feed records at all means no line, not 0 kg. Losses: a week with no record is 0, labelled "recorded losses".
- `GET /api/overview/trends`: read-only, farm-scoped, one query per table (not per flock or week). The overview loads it after the main figures and only when the key figures are shown.
- `Sparkline` in `components/charts.tsx`: no axes, stretched to the card, latest week as a dot, gaps break the line; fewer than two recorded weeks draw nothing. Screen readers hear the first and latest recorded weeks and the change ("Last 12 recorded weeks: 1,200 eggs a week in the week to 20 Nov, 1,450 in the week to 4 Dec (up 250).").
- Economic profit has no trend line (no weekly history that would be honest without the finance overview's period rules).
**Not changed:** no schema, data, existing route or key figure value.
**Verified:** `tests/overview-trends.test.mjs` (7 tests); `npm test` 590/590. `npx tsc --noEmit`: no errors in changed files (borrowed install, KI-09).
**Still to check:** the overview on flockence.com after a deploy, on a phone and a computer: the lines against Performance's charts for the same weeks.
**Approval required:** merging PR #174.

---

**Date and time:** 2026-12-04 (session 5, §54a)
**Phase:** Charts (§54), owner-approved design
**Task:** A Numbers / Charts switch on Performance, with our own chart parts
**Status:** Built; awaiting CI and review
**What was changed:**
- `components/charts.tsx`: LineChart, ColumnChart, Legend, ChartCard. Hand-drawn SVG (no library, D-06; nothing from Vuexy/Metronic, D-04). 2px lines, columns ≤ 24px with a 4px rounded top, solid hairline grid, one y-axis, a legend for two or more series, labels only on the latest value and marked points, a crosshair/hover readout listing every series (also with the arrow keys), "Show as a table" under every chart, forecasts as a separate dashed series. Series colours `--chart-1`/`--chart-2` validated as a pair with the data-visualisation palette validator (lightness, chroma, colour-blind separation, normal-vision floor, contrast): `#3d7a26`/`#2f6fc0` on light themes, `#5aa83c`/`#5b93e0` on dark themes.
- `lib/performance-charts.mjs` (pure, tested) and `GET /api/performance/charts` (read-only): last 12 weeks of laying rate (with the best week), eggs collected and saleable, recorded losses, feed used (a week without a feed record is "not recorded"); each active broiler flock's weights by age with the projection to target weight (dashed, "Forecast"); sales and costs for the last 6 months by the Finances overview rules. Layer and broiler charts only for farms that keep them (`lib/farm-production-data.ts`, now shared with the sign-in check).
- Performance: Numbers / Charts switch under the menu, remembered per person; Numbers is the page as before. With an odd number of charts the last spans the full row.
**Verified:** `tests/performance-charts.test.mjs` (6 tests); `npm test` 583/583; `next build` succeeds; screenshots for the mixed and the layer-only demo farms, computer and phone.

---

**Date and time:** 2026-12-04 (session 5, layout rule)
**Phase:** Standardized layouts (§50) — owner standing rule
**Task:** "Keep things inline, uniform and symmetrical, always"
**Status:** Built; awaiting CI and review
**What was changed:** `AGENTS.md` records the rule. `app/styles/base.css`: in `.grid2` and `.ds-form-grid`, every cell spans three rows and each field label is a subgrid (label text, box, hint), so a wrapped label such as "Age when bought (weeks)" or a hint under one field no longer pushes its box below its neighbour's; checkbox and radio labels are left alone. `app/styles/quick-log.css`: pages keep room at the bottom for the floating Record activity button, which covered "Start flock" at 1440 × 900.
**Verified:** a browser check of 19 pages with forms at 1440 and 900 px found no misaligned field row and no label with more parts than its rows; nothing sits under the floating button at the bottom of the new-flock form; `tests/layout-alignment.test.mjs` (3 tests); `npm test` passes.

---

**Date and time:** 2026-12-04 (session 5, flock age when bought older)
**Phase:** Flocks (§42) and layer planning (owner's request)
**Task:** A flock's age when its birds were bought older than day-old (started pullets, point of lay)
**Status:** Built; awaiting CI and review
**Why:** With only a purchase date, the age counted from the purchase day as if every flock were day-old chicks, so 13-week pullets bought today showed 0 weeks and every layer date was months off. Farm setup kept its "approximate age" only as text in the placement notes.
**What was changed:**
- `lib/flock-age.mjs` (tested): a real hatch date wins ("HATCH_DATE", a record). Otherwise the date bought and the age then (0–150 weeks) give an estimated hatch date, stored as the hatch date with `lifecycleDateSource = "PURCHASE_AGE_ESTIMATE"` (the column is text: no schema change). Without an age the purchase date is used as before. An age without a date bought, or a non-whole age, is refused with a reason.
- `POST`/`PUT /api/batches` and Farm setup (`lib/farm-setup-flocks.ts`, placement date + approximate age) use it. `lib/lifecycle.ts` labels the source "PURCHASE_AGE_ESTIMATE"; layer planning shows "estimated from the age when bought".
- New flock form: "How did these birds arrive?": hatched here or day-old with a known hatch date (hatch date), or bought older (date bought + age when bought, with 0 / about 13 / 18–20 explained). The purchase date moved out of "Advanced". Edit dialog: "Age when bought, weeks"; an estimated flock opens showing its date bought and age (not the estimated hatch date), so saving keeps it an estimate.
**Verified:** `tests/flock-age.test.mjs` (5 tests); `npm test` 574/574; every CI database test passes; `next build` succeeds. In the browser, a layer flock bought on 15 Nov 2026 at 19 weeks is stored with hatch date 5 Jul 2026 (estimate) and Planning shows "21 weeks old · estimated from the age when bought".
**Seen, not changed:** at 1440 × 900 the floating "Record activity" button can sit over the "Start flock" button at the bottom of the new-flock form. For the phone and layout checks (§55).

---

**Date and time:** 2026-12-04 (session 5, layer planning and cameras menu)
**Phase:** Planning (§47) for layer farms; Farm monitoring (§48) navigation (owner decisions)
**Task:** A layer planning view on Planning; Farm Vision in the monitoring menu instead of a second tab row on Cameras
**Status:** Built; awaiting CI and review
**Why:** Planning only covered broilers (42-day age target, weight target, harvest), and its API returns broiler flocks only, so a layer-only farm saw "No batches recorded yet" although it had a flock. Owner: layers stay about two years, broilers every six weeks.
**What was changed:**
- `lib/layer-planning.mjs` (pure, tested): age from the hatch date ("recorded") or from the age typed at Farm setup (placement notes, "estimated"), else not known; expected stage by age (chick, growing pullet, coming into lay, peak lay, laying, past planned end of lay) beside the recorded stage; weekly hen-day % for 12 weeks from egg collections through the registered `henDayProduction` (a week without a collection is "not recorded", never 0); best week and a flag at 10 points below it; flags for missing collections, replacement order time and past end of lay; planned end of lay, "order replacement chicks by" (end of lay − point of lay − lead time) and "ready-to-lay pullets by" (end of lay − lead time), labelled Forecast.
- Planning ages are the farm's own settings (`LAYER_PLANNING_V1`): end of lay 100 weeks (owner: about two years), point of lay 18 weeks, 4 weeks to get chicks; owner or supervisor can change them (40–160, 14–26 and 0–26 weeks). They are not a breed standard (none is held, KI-17), and the rate is compared with the flock's own best week only.
- `GET/PUT /api/planning/layers`: read for anyone on the farm; save for OWNER and MANAGER. Reads planned and active layer flocks and their last 12 weeks of collections; changes no flock or record.
- `/planning`: Layer flocks for farms with layers; the existing broiler sections for farms with broilers (headed "Broiler flocks" when a farm has both).
- Cameras: "Farm Vision" added to the monitoring menu; the page's own tab row (Live, Pictures, Recordings, Vision) removed, each view headed by its menu name, and the menu marks Live streams when no view is named. Header badge removed.
**Verified:** `tests/layer-planning.test.mjs` (8 tests), monitoring test; `npm test` 569/569; `next build` succeeds; layer demo farm: 65 weeks, rate 89.5% → 74.7% flagged, end of lay 2 Aug 2027, chicks by 1 Mar 2027, pullets by 5 Jul 2027.

---

**Date and time:** 2026-12-04 (session 5, §39a)
**Phase:** Context-aware farm experience (§39), owner's request
**Task:** Each farm sees its own operation type; cameras with the house conditions; new owners choose at sign-up
**Status:** Built; awaiting CI and review
**Rule (`lib/farm-production.mjs`, tested):** the Farm setup choice (Broilers, Layers, Both) plus any kind that has a planned or active flock now, so a running flock is never hidden. Finished flocks do not count. A farm that has chosen nothing (or "Other poultry") and has no flocks sees both until it chooses. `/api/auth/me` returns it as `production` (one extra settings read and one small flock query, with the existing sign-in check).
**Applied:**
- Menu: Egg production, Pack eggs and Layer performance only for farms with layers (`lib/nav-config.mjs` `when: "layers"`). Intelligence menu: Broiler performance only with broilers, Layer performance only with layers.
- Overview: Record eggs and Pack eggs only with layers (four quick actions get a 2 × 2 / one-row-of-four grid); production panels only for the kinds kept, one panel full width; the Production hint follows the kind; the broiler lifecycle tracks only for farms with broilers (the API is broilers only). Layer figures are not fetched for a farm without layers.
- Performance: no Broilers/Layers switch for a one-kind farm; it opens on that kind.
- Overview grouping (owner): "House conditions and cameras", open to start: house readings, then cameras and sensors, then outside weather, so conditions and pictures are seen at one glance.
- Sign-up: a new farm owner who signs up with a setup code now goes to Farm setup (free sign-up already did), whose first question is what the farm raises. Team members join a farm that has already chosen.
**Not changed:** no record, route or permission; pages stay reachable by address. Livestock other than poultry is not supported by Flockence yet, so there is nothing to hide for it; the rule extends to it when a type is added.
**Verified:** `tests/farm-production.test.mjs` (6 tests), updated overview and quick-action tests; `npm test` 560/560; `next build` succeeds. A layer-only demo farm (`farm-layers`) shows one layer panel and no broiler tracks; the mixed demo farm is unchanged.
**Open:** Planning's lifecycle is broiler-oriented; for a layer-only farm it may need its own layer view (to decide).

---

**Date and time:** 2026-12-04 (session 5, §50c)
**Phase:** Standardized page layouts (§50), third slice
**Task:** Header actions instead of decorative badges; one navigation per page
**Status:** Built; awaiting CI and review
**What was changed:**
- `lib/page-actions.mjs` + `components/page-actions.tsx`: a header action is something to do (Record a sale, Add an expense, Report a health problem, Export records, Look up a lot), never a view the workspace menu already lists. Finances, Health, Reports and Trace show them where a badge ("BBD · OPERATIONS", "HEALTH", "ACTUAL DATA", "FARMER TRACE") was; Inventory and Planning lose their badges and have no header action (their work is views, which the menu covers). Every action is tested to lead to a section or tab that exists on its page.
- Health and Farm data showed the workspace menu and an older tab bar with the same choices (from #166 and #170, as on Layer performance). The menus already open those tabs by hash, so the repeated tab bars are removed; Farm data's panels keep an accessible name (`role="region"`).
- Checked and kept: Performance's Broilers/Layers switch (a view switch, not a repeat), Farm operations' tabs (the broiler menu is a finer level inside three of them). Cameras keeps its tabs for now: they include Vision, which the monitoring menu does not.
**Verified:** `tests/page-actions.test.mjs` (3 tests), updated health and intelligence tests; `npm test` 554/554; `next build` succeeds; screenshots of Health, Finances and Inventory headers. "Report a health problem" opens the New problem tab.

---

**Date and time:** 2026-12-04 (session 5, §50b)
**Phase:** Standardized page layouts (§50), second slice: sections that open and close (owner's request)
**Task:** Accordion sections on the overview, without hiding what needs attention
**Status:** Built; awaiting CI and review
**Rules (decided with the owner's request in mind):**
- Never collapsible: the banner, key figures and "Needs attention" (alerts, action queue, today's round). Hiding these is how a mortality alert gets missed.
- Production and Active flocks: collapsible, open to start. The five Farm details groups (house and weather, feed and money, farm work, cameras and sensors, records): collapsible, closed to start, each with a one-line hint so its contents are known while closed.
- Each person's choice is remembered on their device (`flockence.overview.open.<user>.<section>` in localStorage); private-mode storage failures are ignored.
- A closed section renders nothing, so cameras and charts load only when opened (PERFORMANCE_PRINCIPLES: heavy parts only when needed).
- WAI-ARIA disclosure: the heading holds a button with `aria-expanded`/`aria-controls`; 44 px target; visible focus; no motion under reduced-motion. "Open all" / "Close all".
**What was changed:** `components/collapsible-section.tsx` (new); `lib/overview-layout.mjs` gains `collapse` and group hints; `app/page.tsx` wraps the collapsible tiers and groups; styles in `app/styles/dashboard.css`.
**Measured:** demo farm, 1440 px: overview 4,992 px → 3,223 px tall with the groups closed. Opening a group and reloading keeps it open.
**Verified:** `tests/collapsible-sections.test.mjs` (3 tests); `npm test` 549/549; `npx tsc --noEmit` clean; `next build` succeeds.
**Next:** remove the repeated inner titles under Production and Active flocks; give the workspace pages the §50 header structure.

---

**Date and time:** 2026-12-04 (session 5, §50a)
**Phase:** Standardized page layouts (§50), first slice
**Task:** The overview stops growing with the farm's history
**Status:** Built; awaiting CI and review
**What was changed:** `components/flock-timeline.tsx` showed a lifecycle track for every broiler flock the API returns, finished ones included, although its own comment says "one per active flock". Active and planned flocks keep their tracks; slaughtered and closed flocks are folded into one "Finished flocks (n)" row that opens to list them, with a link to the Flocks page. The lifecycle API is unchanged (other cards use every flock).
**Measured:** demo farm (2 active, 8 finished broiler flocks), 1440 px wide: overview 5,898 px → 4,992 px tall.
**Verified:** `tests/overview-length.test.mjs` (2 tests); `npm test` 546/546; `next build` succeeds.

---

**Date and time:** 2026-12-04 (session 5, Layer performance menus)
**Phase:** Integration follow-up (owner decision)
**Task:** One sub-navigation on Layer performance
**Status:** Built; awaiting CI and review
**What was changed:** `app/layers/performance/page.tsx` shows only the Intelligence & reports sub-navigation, the workspace the main menu puts it in. The egg pages' menu (§43, #164) still lists it as "Production indicators", and its header's "Daily egg round" button leads back to the egg pages. The two menus came from #164 and #170, built on separate stacks; both were right alone and only met in the integration branch.
**Verified:** `tests/layer-operations.test.mjs` updated; `npm test` 544/544; `npx tsc --noEmit` clean.

---

**Date and time:** 2026-12-04 (session 5, §49d)
**Phase:** Settings and remaining pages (§49), last slice
**Task:** Studio not-found and error states, the design-system page as a live reference, Settings links as buttons
**Status:** Built; awaiting CI and review. With this, every route found in the §49 discovery is on the design system.
**What was changed:**
- AgriData Studio: `app/studio/not-found.tsx`, `app/studio/error.tsx` and `components/studio/page-state.tsx`, in the Studio's own design system and inside its shell. No technical detail is shown; Try again and Back to the overview. An unknown topic page uses the same state. The access screen's inline styles became classes, and its card no longer collapses to one word per line (it had no width).
- `/design-system`: rebuilt from the shared parts (`components/ds` and `ds-*`): page header and buttons, key figures, tabs, table with "Not known", status chips, form fields with unit, hint and error, empty, error and loading states, colour roles drawn from the live theme, and the real theme list. Example figures are labelled; nothing reads or writes farm records. The old five-theme matrix (hard-coded colours, out of date) and its styles are removed. Linked from Settings › Appearance, with the way back.
- Settings: "Farm data exports", "Houses and pens" and "Export farm records" were `className="action"` (a large tile style) and drew as empty boxes; they are buttons now.
- `tests/accessibility.test.mjs`: a control directly inside `FormField` counts as labelled (FormField renders `<label htmlFor>` for its one child).
- A required field's asterisk stays on the label's line.
**Not changed:** Studio access (the gate's 401/403 rule), Studio data, Settings permissions.
**Verified:** `tests/remaining-pages.test.mjs` (3 tests); `npm test` 544/544; `npx tsc --noEmit` clean; `next build` succeeds; screenshots.
**Approval required:** merging.

---

**Date and time:** 2026-12-04 (session 5, §51b)
**Phase:** Sign-in and sign-up (§35), owner feedback on §51a
**Task:** Phone layout with the photo on top, Sign in with Oriya placed and styled, sign-up on the same layout, photo and words in one file
**Status:** Built; awaiting CI and review
**What was changed:**
- Phones (under 860 px): the photo fills the top of the screen; the logo, the page's welcome and subtitle are centred on it, with the photo's caption at its foot. The form is a rounded sheet at the bottom. The page's h1 stays in the form (visually hidden there) for screen readers. Sign-in pages no longer keep the 64 px of room the app leaves for its bottom bar.
- `lib/auth-photo.ts`: the photo list, headline, text and caption, in one place, to be changed later (owner).
- Sign in with Oriya: same rule as before (shown only when the server is linked to Oriya), now an "or" divider and a full-width button right under Sign in.
- Sign-up chooser (`/signup` with free sign-up on) uses `Shell` instead of its own card. Show/Hide on every password field: sign-up, free sign-up, password reset and team invitation (`PasswordField`, controlled or by name for FormData forms).
**Not changed:** sign-in, sign-up, captcha, two-factor, Oriya and reset flows and APIs; password limits (8–128 characters, required).
**Verified:** `npm test` 541/541; `npx tsc --noEmit` clean; `next build` succeeds; screenshots of sign-in, sign-up, free sign-up, password reset and partner pages at 1440 and 390 px.
**Approval required:** merging.

---

**Date and time:** 2026-12-04 (session 5, §51a)
**Phase:** Shell and sign-in (§35, §51), on the integration branch
**Task:** Even quick-action buttons on the overview; split-screen sign-in on every auth page
**Status:** Built; awaiting CI and review (branch on `integration/modernization-2026-12-04`)
**What was changed:**
- Overview quick actions (owner's request, 4 Dec): one grid of equal columns, 2 on a phone, 3 when the banner is 500 px or wider, 6 at 940 px or wider. The columns follow the banner's width (a container query), so the sidebar and photo strip are allowed for. Six actions divide evenly at each size. A longer label ("Record mortality") wraps inside its button; buttons in a row are the same height.
- `components/auth-form.tsx` `Shell`, used by sign-in, sign-up, password reset, team invitation and partner pages: full-height split screen. Left 54 %, the owner's `hen-dusk.jpg` if present, else the licensed `hen-chicks.jpg` (CREDITS.md), under a dark-green overlay, with the brand mark and "One farm. One connected intelligence." Right 46 %, the form on warm white (the theme's background in other themes), 420 px wide. Under 860 px the photo is a 132 px band with the brand, and the fields come first.
- `PasswordField`: Show/Hide toggle (`aria-pressed`, labelled) on the sign-in password. Same input name, type and autocomplete, so password managers still work.
- Sign in is a full-width button.
**Not changed:** sign-in, captcha, two-factor, Oriya sign-in, the cookie check (`confirmSignedIn`) and every API. No new account options. The crystal theme keeps its own card.
**Verified:** `tests/split-auth-and-hero-actions.test.mjs` (3 tests); `npm test` 540/540; `npx tsc --noEmit` clean; `next build` succeeds; screenshots at 1440, 900 and 390 px.
**Still to check:** on flockence.com after a deploy, sign in on a phone and a computer, with a password manager.
**Approval required:** merging.

---

**Date and time:** 2026-12-04 (session 5, integration)
**Phase:** All open modernization work combined for review
**Task:** Combine the 38 open PRs (#136–#173) and the §49c branch into one branch
**Status:** Built and tested locally; awaiting CI and the owner's review
**What was changed:**
- `integration/modernization-2026-12-04`, from `main` (#135): the 18 stack tips merged in order, which brings in all 38 PRs and §49c.
- Code conflicts, resolved by hand:
  - `lib/farm-engine.d.mts`, `tests/farm-engine.test.mjs`: 2b's `feedOnHand` and 4a's `feederStock` both kept.
  - `app/page.tsx`: 8a's overview structure, with 2b's feed-on-hand card (unknown stock shows "Not known" and the reason) applied to its procurement block.
  - `app/reports/page.tsx`: §47a's sub-navigation and anchors together with 2a-2's "survivors not known" wording.
  - `app/layers/performance/page.tsx`: both sub-navigations kept (Production's egg pages from 10a, Intelligence & reports from §47a); see below.
  - `app/styles/components.css`, `.github/workflows/ci.yml`: every side's additions kept.
- Docs: table rows merged by id (the fixed or closed version wins), log entries kept once each. The progress log is #163's combined file plus the eleven later entries, each with its branch and PR.
- `tests/inventory-operations.test.mjs`: the Movements rule is now checked against `lib/nav-config.mjs` (where Phase 6a moved the main menu's rule) by behaviour, not by matching the old line in `components/nav.tsx`. Same rule: owners and supervisors with AgriData on.
**Not changed:** no schema (no branch touches `prisma/`), no access rule, no stored value. Nothing merged to `main` or deployed.
**Verified:** `npm test` 537/537; `npx tsc --noEmit` clean; `next build` succeeds; every CI database test (23 files) passes against PostgreSQL 16, both as the owner and through the restricted RLS roles (the CI gateway job's SQL files and tests); `tests/feed-catalogue.db.mjs` (not in CI) passes. Not run: the camera gateway HTTP checks, which need the camera services.
**Decision for the owner:** Layer performance now shows two sub-navigations (Production and Intelligence & reports), because §43 and §47 both list it. Keep both, or choose one.
**Approval required:** reviewing and merging the combined branch.

---

**Date and time:** 2026-12-04 (session 5, §49c)
**Phase:** Settings and remaining pages (§49), third slice
**Task:** First-run farm setup wizard on the design system, with the way back to Settings
**Status:** Built; awaiting CI and review (branch stacked on §49b)
**What was changed:**
- `app/farm-setup/page.tsx`: the wizard is a `ds-card`. The numbered step list sits in the card head (current step in the accent colour, finished steps ticked off), fields are `ds-field` in `ds-form-grid`, and Back / Save and continue later / Continue are in the card foot. The review step is a `ds-data` list.
- Header like the other administration pages (`topbar`), and `SettingsBackLink` ("Settings › Farm profile") in place of the bare "Back to Settings" link. `/farm-setup` added to `SETTINGS_PAGES`.
- Loading shows skeleton lines with `aria-busy`. A failed load uses `ds-error` for the owner and `ds-empty` for anyone else, and keeps Try again.
- `app/farm-setup/setup.css` uses only `--ds-*` tokens. The decorative housing photo banner is gone; `.theme-photo-housing` in `app/theme-photography.css` is now unused and left for the theme owner to remove.
**Not changed:** no step, field, limit (30 pens, 30 flocks), validation message, save mode or API. `/api/farm-setup` still admits OWNER and MANAGER only.
**Verified:** `tests/farm-setup-page.test.mjs` (4 tests); `npm test` 428/428; `npx tsc --noEmit` clean; `next build` succeeds. A full `npm ci` worked in this session, so KI-09 did not apply. Screenshots of a production build with an invented demo farm (sign-in, dashboard, workspaces, Settings, farm setup; computer and phone) were taken for the owner.
**Seen while taking screenshots, not changed:** on Settings › Account & security, "Farm data exports" (`className="action"`) is drawn as a full-width empty box. The dashboard scrolls about twelve screens on a computer, mostly the flock cycle list.
**Still to check:** on flockence.com after a deploy: farm setup as the owner (all five steps, save and continue later), and as a manager and a farm hand.
**Remaining §49 scope:** AgriData Studio (`/studio/*`, its own scoped design system; Studio-styled not-found/error pages and the gate's inline styles are the gaps found so far) and the internal `/design-system` page.
**Approval required:** merging the PR.
**Where it lives:** branch `modernization/s49c-farm-setup`, no PR yet

---

**Date and time:** 2026-12-04 (session 4, §49b)
**Phase:** Settings and remaining pages (§49), second slice
**Task:** Sign-in, sign-up and partner pages on one layout with announced messages; platform console on the design system; discovery of the remaining routes
**Status:** Built; awaiting CI and review (PR stacked on #172)
**What was changed:**
- `components/auth-form.tsx`: the shared `Message` now marks errors `role="alert"` and confirmations `role="status"`, so screen readers announce them on sign-in, sign-up, password reset and the partner pages.
- Free sign-up and team invitation pages used a hand-copied version of the auth layout (the team page without the Flockence brand); both now use the shared `Shell`. The team page's password rule uses the same style as the others.
- Platform console: the farms table uses the design system's table (`ds-table`, column and row headers with scope, numbers right-aligned) and empty state; server configuration is laid out as a two-column list.
**Not changed:** no captcha, password rule, sign-in flow, token handling or access rule. The platform console still returns not-found to anyone who is not a platform administrator.
**Discovered, not changed:** the free sign-up page reads the captcha site key straight from `RECAPTCHA_SITE_KEY`, while the other sign-in pages use `accountCaptchaSiteKey()`. They may differ on purpose; left for a decision.
**Route discovery (§49 "full repository discovery"):** every page under `app/` was listed (53). After §43–§49b, the ones not yet brought into a workspace or restyled are:
- AgriData Studio (`/studio` and 11 sub-pages): a separate shell for partner organisations, no farm navigation. Needs its own pass.
- `/farm-setup`: the first-run wizard with its own step styles.
- `/design-system`: internal reference page.
- `/house` and `/pens`: redirects to `/housing`, nothing to style.
**Verified:** `tests/auth-and-admin-pages.test.mjs` (4 tests); `npm test` 424/424. `npx tsc --noEmit`: no errors in changed files (borrowed install, KI-09).
**Still to check:** on flockence.com after a deploy: sign in with a wrong password (the message is read out by a screen reader), the free sign-up and team invitation pages, and the platform console as a platform administrator.
**Approval required:** merging the PR.
**Where it lives:** branch `modernization/s49b-auth-and-admin-pages`, PR #173

---

**Date and time:** 2026-12-04 (session 4, §49a)
**Phase:** Settings and remaining pages (§49), first slice. Named by directive section.
**Task:** Group the Settings sections into panels, lead the administration pages back to Settings, and give not-found, error and restricted-access pages the same design
**Status:** Built; awaiting CI and review (PR stacked on #171)
**What was changed:**
- `lib/settings-workspace.mjs` (tested): the nine Settings sections, grouped into **You** (account & security, appearance, storage & sync), **Farm** (farm profile, farm operations, team & permissions) and **Connections** (devices & plan, camera connections, email). The access rule moved here unchanged: owners see every section, everyone else sees account, appearance, team and storage. Saving stays owner-only on the page.
- Settings menu shows the panels with headings on wide screens; on a phone it stays one scrolling row.
- /account, /team and /settings/plan show "Settings › <section>" back to the Settings section they belong with.
- `app/not-found.tsx` and `app/error.tsx` (there were none): a plain page in the design system with the way back; the error page offers "Try again", shows no technical detail (only Next.js's reference digest) and says that anything already saved is not undone.
- `components/page-states.tsx`: `RestrictedAccess`, used on Farm data for people who are not owners or supervisors (same rule, clearer message). Markup matches the design system's empty state so it lines up with EmptyState/ErrorState from #158 when that lands.
- `tests/email-templates.test.mjs` now checks the owner-only email rule in its new place.
**Not changed:** no control removed, no permission or security policy changed, no API, schema or data. /movements' restricted message is left for later because #167 changes that page.
**Remaining §49 scope:** the other administration routes (farm setup, platform console, partners), the sign-in pages (login, signup, password reset), and the remaining detail and auxiliary routes, which still need a discovery pass before they are restyled.
**Verified:** `tests/settings-workspace.test.mjs` (5 tests); `npm test` 420/420. `npx tsc --noEmit`: no errors in changed files (borrowed install, KI-09).
**Still to check:** Settings as an owner and as a farm hand on flockence.com after a deploy, on a phone and a computer; an unknown address shows the not-found page.
**Approval required:** merging the PR.
**Where it lives:** branch `modernization/s49a-settings-workspace`, PR #172

---

**Date and time:** 2026-12-04 (session 4, §48a)
**Phase:** Farm monitoring workspace (§48). Named by directive section.
**Task:** Group Cameras and Devices as the §48 views, with real connection states and measurement times
**Status:** Built; awaiting CI and review (PR stacked on #170)
**What was changed:**
- `lib/monitoring-operations.mjs` (pure, tested): the §48 views (cameras, live streams, still images, recordings, smart devices, sensors, gateways, environmental readings), each pointing at the section or tab that shows it; the camera tab a link opens; a gateway's connection state from when it last reported ("waiting", "reporting", or "stale" after five minutes, the rule /devices already used); readings split into sensors and smart devices.
- One sub-navigation on /cameras and /devices.
- /cameras: `#live`, `#stills`, `#recordings` and `#vision` open that tab; `?tab=` links (the daily Vision email) still work. `#setup` opens Camera setup. A status line says whether the camera service is running, whether Blink is connected (or waiting for its sign-in code), how many cameras are listed, and when that was checked.
- /devices split into **Cameras**, **Gateways** (each with its state badge, last report time and device count), **Sensors** (temperature, humidity, door, leak) and **Smart devices** (switches, power), each reading with its gateway and the time it was reported, and **Environmental readings**.
- **Environmental readings** (new, read-only): `GET /api/environment-readings` gives the latest reading from each room thermometer linked in Settings (SwitchBot and similar), with its time. Farm-scoped, two small queries (latest time per sensor, then those rows), last 7 days. These readings were stored but not shown anywhere.
**Not changed:** no schema, data, camera provider, connection setting, streaming behaviour or device operation. Nothing switches a device; the only write on /devices is still linking a gateway. No stream address, credential or account detail is shown; the readings endpoint returns sensor name, time, temperature and humidity only.
**Verified:** `tests/monitoring-operations.test.mjs` (7 tests); `tests/environment-readings.db.mjs` (2 tests, real database, in CI only: latest per thermometer, farm scoping, the 7-day window); `npm test` 415/415. `npx tsc --noEmit`: no errors in changed files (borrowed install, KI-09).
**Still to check:** Cameras and Devices on flockence.com after a deploy: the status line and gateway states against what the farm's cameras and Home Assistant show, and the thermometer readings against the SwitchBot app.
**Approval required:** merging the PR.
**Where it lives:** branch `modernization/s48a-monitoring-workspace`, PR #171

---

**Date and time:** 2026-12-04 (session 4, §47a)
**Phase:** Intelligence & reports workspace (§47). Named by directive section, like §45a and §46a.
**Task:** Group the analysis pages as the §47 operations, and mark forecasts apart from recorded figures
**Status:** Built; awaiting CI and review (PR stacked on #169)
**What was changed:**
- `lib/intelligence-operations.mjs`: the §47 operations (broiler performance, layer performance, planning, forecasts, traceability, reports, exports, data quality, authorised farm data, data sharing), each pointing at the section that already does it. Data quality and farm data are listed only for owners and supervisors (OWNER, MANAGER), as the Farm data page already decides; data sharing also needs the agridata setting. The pages and APIs still enforce access; hiding a link changes nothing there.
- One sub-navigation on all six pages named in §47: /performance, /layers/performance, /planning, /trace, /reports, /farm-data. Reports now carries this one instead of the §46 nav; Finances still links to its profitability table.
- /performance: `#broilers` and `#layers` open the matching production view, and the production selector keeps the hash in step. /farm-data follows the hash when it changes, so the links switch tabs on the same page.
- /planning: a short **Actual and forecast** note, and the two projected columns (age target date, weight target date) are marked "Forecast". Day, week and observed gain stay as recorded.
- Anchors: `#lifecycle`, `#forecasts` and `#rules` on Planning, `#lookup` on Trace, `#exports` on Reports, `#production` on Performance.
**Not changed:** no schema, API, data, calculation or export. Production selectors, the 90-day reporting window, trace-code lookup and trace CSV, all five Reports exports and the farm-data role rule are as before (tests check they are still there). No new export format or external submission.
**Verified:** `tests/intelligence-operations.test.mjs` (6 tests) and the updated `tests/business-operations.test.mjs`: 12/12; `npm test` 408/408. `npx tsc --noEmit`: no errors in changed files (borrowed install, KI-09).
**Still to check:** the six pages on flockence.com after a deploy, as an owner and as a worker (worker should not see the farm-data links), and on a phone.
**Approval required:** merging the PR.
**Where it lives:** branch `modernization/s47a-intelligence-workspace`, PR #170

---

**Date and time:** 2026-12-04 (session 4, §46b)
**Phase:** Business & finances workspace (§46), financial overview
**Task:** A financial overview for a period from all the farm's records, without double counting or fabricated profit
**Status:** Built; awaiting CI and review (PR stacked on #168)
**What was changed:**
- `lib/finance-overview.mjs` (pure, tested): periods (this month, last month, last 30 days, this year) as whole farm calendar days, and `summariseFinance` with the §46 money rules:
  - revenue is completed sales only; open WhatsApp/AURA orders are shown apart and cancelled orders left out;
  - sales split into live birds and products from the sale items; any part not itemised is shown, not guessed;
  - costs, each from its own records and added once: feed bought (bags × cost per bag), chicks placed (birds × chick price), bedding bought, expenses (actual only, not estimates), slaughter charges, transport cash;
  - household use is never revenue and stays out of the result;
  - a missing chick, feed or bedding price, or a sale with no items, is listed and the result is labelled "incomplete".
- `lib/finance-overview-data.ts` and `GET /api/finance-overview?period=`: every record in the period, farm-scoped, no row cap, only the fields needed. Read-only, any signed-in farm member (as the existing finance lists).
- Finances: a **Financial overview** section at the top with a period picker. It is a cash view; the economic result per flock (feed used, stock value, allocations) stays on Reports, so the two are not mixed (§46).
- Fix to §46a's transaction history: open orders are listed as "Open order" with no money in, and cancelled orders are left out (they were shown as sales).
**Discovered:** the dashboard's sales total counts every ACTUAL sale including open and cancelled orders, while the flock cycle leaves cancelled ones out. Not changed here; recorded for a decision (candidate known issue).
**Not changed:** no schema, data or transactions; no existing route changed.
**Verified:** `tests/finance-overview.test.mjs` (7 tests); `tests/finance-overview.db.mjs` (2 tests, real database, in CI only: farm scoping, period edges, every rule end to end); `npm test` 402/402. The first CI run failed: feed and bedding purchases keep a plain farmId with no relation to Farm, so deleting the test farm left them behind and CI's second pass over the same database counted them twice. The test now clears them by hand. (Also means a deleted farm's feed and bedding purchases stay in the database; not changed here.) `npx tsc --noEmit`: no errors in changed files (borrowed install, KI-09).
**Still to check:** Finances on flockence.com after a deploy: the overview for this month against what the farm knows it sold and spent.
**Approval required:** merging the PR.
**Where it lives:** branch `modernization/s46b-financial-overview`, PR #169

---

**Date and time:** 2026-12-04 (session 4, §46a)
**Phase:** Business & finances workspace (§46). Named by directive section, like §45a.
**Task:** Group the Finances sections as the §46 operations, and add one transaction history
**Status:** Built; awaiting CI and review (PR stacked on #148)
**What was changed:**
- `lib/business-operations.mjs`: the §46 operations (feed purchases, expenses, sales, household use, orders, transaction history, profitability), each pointing at the section that already does it. Profitability is the existing Batch profitability report on Reports.
- One sub-navigation on Finances and Reports.
- Finances: a new read-only **Transaction history**: feed purchases and expenses (money out), sales (money in, with what was paid), and household use (estimated value, marked "Not revenue"). Live bird sales, product sales and mixed sales are labelled apart. A feed purchase's cost is bags × cost per bag, as on the dashboard.
- The list endpoints are capped (feed 50, expenses 100, sales 100). When one came back full, older rows from the others are dropped and the history says how far back it is complete, so there is no silent gap.
**Not changed:** no schema, API, data or transactions; all forms, WhatsApp/AURA orders and Reports work as before. Nothing is totalled (§46: no profitability from incomplete records); the financial overview with totals needs a server-side, uncapped summary and is the next slice.
**Verified:** `tests/business-operations.test.mjs` (6 tests, including that the caps match the routes); `npm test` 395/395. `npx tsc --noEmit`: no errors in changed files; the rest come from the borrowed local install (KI-09). CI runs the full typecheck and build.
**Still to check:** Finances and Reports on flockence.com after a deploy, on a phone.
**Approval required:** merging the PR.
**Where it lives:** branch `modernization/s46a-business-workspace`, PR #168

---

**Date and time:** 2026-12-04 (session 4, §45a)
**Phase:** Inventory & supplies workspace (§45). Named by directive section: the session's 10a/10b/11a slices drifted from MASTER_PLAN's phase numbers (Production and Health are both phase 9 there, and phase 12 is forecasting).
**Task:** Group the existing inventory, supplier and movement pages as the §45 operations, and show current stock by product
**Status:** Built; awaiting CI and review (PR stacked on #166)
**What was changed:**
- `lib/inventory-operations.mjs`: the §45 operations (current stock, stock by product, storage & temperature, suppliers, feed store & counts, transfers). The Movements links appear only for owners and supervisors with movements switched on, the same rule as the main menu.
- One sub-navigation on Inventory, Suppliers and Movements. Movements now follows hash changes, so its links switch tabs without reloading.
- Inventory: a new read-only **Stock by product** section: available quantity per product and unit, reserved quantity, condemned lots (never counted as available), recorded weight with unweighed lots counted, the next use-by date, and lots already past their use-by (listed first).
**Not changed:** no schema, API, data or transactions. Current stock, receipts, storage locations, temperature checks, suppliers and movements work as before. No cost total is worked out: the records do not say whether a lot's cost basis is per lot or per unit, so it stays per lot in Current stock (§45: do not invent values).
**Verified:** `tests/inventory-operations.test.mjs` (5 tests); `npm test` 432/432. `npx tsc --noEmit`: no errors in changed files; the rest come from the borrowed local install (KI-09). CI runs the full typecheck and build.
**Still to check:** Inventory, Suppliers and Movements on flockence.com after a deploy, on a phone.
**Approval required:** merging the PR.
**Where it lives:** branch `modernization/s45a-inventory-workspace`, PR #167

---

**Date and time:** 2026-12-04 (session 4, Phase 11a)
**Phase:** 11 (Health & biosecurity workspace, §44)
**Task:** Group the existing health and Farm Vision pages as the §44 operations, and add withdrawal checks per flock
**Status:** Built; awaiting CI and review (PR stacked on #160)
**What was changed:**
- `lib/health-operations.mjs`: the seven §44 operations (health overview & cases, new health problem, treatments, tests, withdrawal checks, Farm Vision, vision reports), each pointing at the page or tab that already does it; `withdrawalChecks` groups the day's withdrawal blockers by flock.
- `components/health/health-operations.tsx`: one sub-navigation on Health, the treatment and test forms, Farm Vision and Vision reports. On Health, a link now switches tabs without reloading.
- Health overview: a new read-only **Withdrawal checks** section listing flocks held for food safety today, each treatment and the day it clears. A treatment with no clearance date shows "held until reviewed", first.
- `lib/withdrawal.ts`: the withdrawal rule is now one function (`withdrawalWhere`) used for one flock (unchanged behaviour for harvest and egg routes) and for the whole farm (`getFarmWithdrawalBlockers`). `/api/health/treatments?withdrawal=current` returns the farm's blockers for today; the plain GET is unchanged.
- "Clears on" is the first day the rule stops blocking (a clearance later than midnight clears the next day); tested against `isCollectionDateWithinWithdrawal`.
**Not changed:** no schema or data; the case board already separates open/monitoring, resolved and closed (§44), so it is untouched. No Farm Vision model provider, prompt or automatic record behaviour changed.
**Verified:** `tests/health-operations.test.mjs` (6 tests); `npm test` 427/427. `npx tsc --noEmit`: no errors in changed files; the rest come from the borrowed local install (older Prisma client, missing packages; KI-09). CI runs the full typecheck and build.
**Still to check:** Health and Farm Vision on flockence.com after a deploy, on a phone; a flock under withdrawal shows in Withdrawal checks with the right clear date.
**Approval required:** merging the PR.
**Where it lives:** branch `modernization/11a-health-workspace`, PR #166

---

**Date and time:** 2026-12-04 (session 4, Phase 10b)
**Phase:** 10 (Production workspace, §43), broiler operations
**Task:** Name the existing broiler work in the §43 groups on Farm operations, and add each flock's harvest history
**Status:** Built; awaiting CI and review (PR stacked on #164)
**What was changed:**
- `lib/broiler-operations.mjs`: the seven §43 broiler operations (growth, harvesting & slaughter records, processing & outputs, food safety, production history, by-products, transport), each pointing at the Farm operations tab and section that already does it; `broilerHarvestHistory` totals each flock's harvests from the slaughter records.
- Farm operations: a broiler sub-navigation on the Harvest and processing, By-products and Transport tabs. A link to a section (for example `#harvest-history` or `#records-growth`) opens its tab and scrolls to it; plain tab links work as before.
- Harvest and processing: a new read-only **Harvests by flock** table: birds sent, slaughtered, condemned, dead on arrival and rejected, with recorded live and dressed weights. A harvest without a weight is counted as "not recorded", never estimated, and a harvest whose birds do not add up is flagged.
**Not changed:** no schema, API, data or transactions; the slaughter, processing, food-safety, by-product and transport forms are unchanged. No new formula: counts and recorded weights only.
**Verified:** `tests/broiler-operations.test.mjs` (5 tests); `npm test` 403/403. `npx tsc --noEmit` shows no errors in the changed files; the rest come from the borrowed local install (its Prisma client is from an older schema, and three packages are missing; KI-09). CI runs the full typecheck and build.
**Still to check:** Farm operations on flockence.com after a deploy, on a phone.
**Approval required:** merging the PR.
**Where it lives:** branch `modernization/10b-production-broiler-ops`, PR #165

---

**Date and time:** 2026-12-03 (session 4, Phase 10a)
**Phase:** 10 (Production workspace, §43), layer operations
**Task:** Group the existing egg pages as the §43 layer operations, and show loose and packed egg stock
**Status:** Built; awaiting CI and review (PR stacked on #156)
**What was changed:**
- `lib/layer-operations.mjs`: the five §43 layer operations (egg collection & grading, egg packing, loose & packed stock, collection history, production indicators), each pointing at the page that already does it; `eggStockSummary` totals loose eggs by grade and packed cartons by grade and carton size.
- `components/layer-ops-nav.tsx`: one sub-navigation on Egg production, Pack eggs and Layer performance, with the current page marked.
- Pack eggs: a new **Loose and packed stock** section. Loose eggs are graded lots not yet packed; packed stock is carton lots still on hand.
- `/api/egg-packs` GET also returns `packedLots`: every carton lot on hand for the farm, not only the 100 most recent pack runs. Read-only and farm-scoped like the rest of the route.
- Egg production: the form's sub-headings now read **Egg collection** and **Egg grading**, and "Recent egg collections" is **Collection history**, with anchors the sub-navigation links to.
**Not changed:** no schema, data or transactions; collecting, grading and packing work exactly as before. Broiler operations (§43's other half) are the next slice.
**Verified:** `tests/layer-operations.test.mjs` (5 tests); `npm test` 398/398. `npx tsc --noEmit` shows no errors in the changed files; the only errors are packages missing from the borrowed local install (leaflet, @anthropic-ai/sdk, a font), as in KI-09. CI runs the full typecheck and build.
**Still to check:** the three egg pages on flockence.com after a deploy, on a phone.
**Approval required:** merging the PR.
**Where it lives:** branch `modernization/10a-production-layer-ops`, PR #164

---

**Date and time:** 2026-12-03 (session 3, Phase 9c)
**Phase:** 9 (Flocks & housing, §42)
**Task:** Active and past flock lists, a flock detail view, and pen equipment grouped
**Status:** Built; awaiting CI and review (PR stacked on #161)
**What was changed:**
- Flocks: **Active** and **Past** lists (tabs with counts) replace the "include completed flocks" tick box. Past flocks keep all their history.
- `components/flock-detail.tsx`: click a flock's name for its details.
  - Shown: live birds, birds placed, reserved birds and where it is (from the flock records); breed, strain, sex, hatchery, lot, placement quality, dates and chick price; the harvest plan, or the layer stage.
  - A missing value shows "Not recorded"; unknown live birds show the reason, never 0.
  - It is read-only. Its buttons hand over to the existing edit dialog, the mortality form (with the flock filled in) and the flock records.
- Houses & pens: pen setup is grouped as House and size, Feeders, Drinkers, Ventilation, Heating (brooding only), and Water storage. Every field is kept.
**Not changed:** no data, routes or schema. Deleting still needs the typed confirmation, and close and edit rules are unchanged.
**Verified:** `tests/flocks-housing-views.test.mjs` (4 tests); `npm test` 400/400; `npx tsc --noEmit` clean.
**Still to check:** Flocks and Houses & pens on flockence.com after a deploy, on a phone.
**Approval required:** merging the PR.
**Where it lives:** branch `modernization/9c-flocks-housing-views`, PR #162 (log entry added in b82dd71)

---

**Date and time:** 2026-12-03 (session 3, Phase 9b)
**Phase:** 9 (Flocks & housing, §42)
**Task:** Occupancy from the flock records; the capacity check stops asking for the bird count
**Status:** Built; awaiting CI and review (PR stacked on #149)
**What was changed:**
- `/api/batches` also returns each flock's birds by house, from the same flock ledger as its live birds (`birdBalance` → `houses`). It is null when the records do not add up.
- `lib/occupancy.mjs` groups those per house or pen. This is not a second population balance:
  - closed flocks are left out and empty pens stay listed;
  - houses named on flocks but not saved as pens are shown, then birds not assigned to a house;
  - a flock whose records do not add up is "not counted", never 0;
  - a head count that differs from the events is explained.
- Houses & pens has a new **Occupancy** table: birds in each house now, and which flocks they belong to.
- The **capacity check** for a saved pen now takes its live birds from the flock records. "Birds to plan for" is a separate, optional planning number, so a measurement and a plan are not mixed (§43). Quick check still takes a typed number.
- Each flock in the flock list shows where it is: its house, or the split across houses after a move.
**Not changed:** no schema, no new transactions, no change to the pens or how moves are recorded.
**Verified:** `tests/occupancy.test.mjs` (7 tests). These include a real move checked against the farm engine, the houses adding up to the flock, and records that do not add up. `npm test` 396/396; `npx tsc --noEmit` clean.
**Still to check:** Houses & pens and Flocks on flockence.com after a deploy.
**Approval required:** merging the PR.
**Where it lives:** branch `modernization/9b-housing-occupancy`, PR #161 (log entry added in ad075aa)

---

**Date and time:** 2026-12-03 (session 3, Phase 9a)
**Phase:** 9 (Daily operations, §41)
**Task:** Group the daily flock check into the §41 sections
**Status:** Built; awaiting CI and review (PR stacked on #154)
**What was changed:**
- `components/daily-flock-check-form.tsx`: the one long form is now seven labelled sections and a save row: Flock and date, Mortality, Feed and water, Weight, Environment, Welfare observations, Notes, then Submission.
- Flock and date shows the flock's house from the flock record, next to the calculated live birds and the "already recorded today" notice. Nothing is typed twice.
- The save row says that a blank field is saved as not recorded, never as 0.
- `app/farm-records.css`: section and save-row styles; full-width save button on phones.
**Not changed:** every field, handler, payload, the offline queue and sync, the route, cancellation and the records it writes.
**Verified:** `tests/daily-check-sections.test.mjs` (4 tests: section order, every field kept, known context, offline wording); `npm test` 421/421; `npx tsc --noEmit` clean.
**Still to check:** the Operations → Daily check tab on flockence.com after a deploy, on a phone.
**Next in Phase 9:** Flocks & housing (§42), Production (§43), Health & biosecurity (§44).
**Approval required:** merging the PR.
**Where it lives:** branch `modernization/9a-daily-check-sections`, PR #160 (log entry added in 7e7ed8f)

---

**Date and time:** 2026-12-03 (session 3, Phase 8a)
**Phase:** 8
**Task:** Farm overview in the §40 order (directive §40, Phase 8)
**Status:** Built; awaiting CI and review (PR stacked on #149)
**What was changed:**
- `lib/overview-layout.mjs` sets the §40 order: the heading and quick actions, then the key figures, then **Needs attention** (alerts, action queue, today on your farm, daily round), **Production** (broilers and layers apart), **Active flocks** (flock lifecycle), and **Farm details** in groups: house and weather, feed and money, farm work, cameras and sensors, records at a glance.
- Every section the owner can show or hide is still on the page; a test checks this. Owner dashboard choices are unchanged.
- Key figures are 4–6 cards chosen by what the farm keeps. Layer cards appear only with layer flocks.
  - New: **eggs collected today** (from today's egg collections) and **feed in store** (from the feed ledger, `feedStore`).
  - A figure that is not known shows "—", never 0. Flocks whose records do not add up are named as not counted.
  - The composite "Operations score" and "Active flocks" are no longer headline cards. The score moves to "Recorded figures in detail"; the flock counts sit under the live-bird cards.
- Each tier has an `h2` heading, and each card links to the page behind it.
**Not changed:** no schema, routes or formulas. Withdrawal-hold and welfare warnings are untouched.
**Verified:** `tests/overview-layout.test.mjs` (7 tests); `npm test` 396/396; `npx tsc --noEmit` clean.
**Still to check:** the overview on flockence.com after a deploy, on a phone and on a desktop (the §40 completion gate).
**Merge note:** #143 changes `feedStore` to add the feed still in the houses. After both merge, the card can show the farm total (`farmTotalKg`).
**Approval required:** merging the PR.
**Where it lives:** branch `modernization/8a-farm-overview`, PR #159 (log entry added in 115b9df)

---

**Date and time:** 2026-12-03 (session 3, Phase 5c)
**Phase:** 5c
**Task:** Shared page parts: page header, empty and error states, form field, data table, drawer (directive §51–§53)
**Status:** Built; awaiting CI and review (PR stacked on #136)
**What was changed:**
- `components/ds/index.tsx` adds `PageHeader`, `EmptyState`, `ErrorState`, `FormField`, `DataTable` and `Drawer`. They are built on the existing `ds-*` classes and the existing `ui-dialog`.
- `lib/ds-format.mjs` adds `formatNumber`, `formatDate` and `isNotKnown`. A missing value shows "—", read as "Not known", never 0.
- CSS adds only what was missing: `.sr-only`, the unit beside a field, the table caption and totals row, keyboard focus on the scroll region, and the drawer.
- Pilot: the Farm data page now uses `DataTable` for its three tables, and the shared empty and error states.
- `COMPONENTS.md` lists the parts, their rules, and what is still to do.
**Not changed:** no data or routes. The other pages move over one at a time in later slices.
**Verified:** `tests/ds-components.test.mjs` (6 tests); `npm test` 395/395; `npx tsc --noEmit` clean.
**Still to check:** the Farm data page on flockence.com after a deploy.
**Approval required:** merging the PR.
**Where it lives:** branch `modernization/5c-shared-components`, PR #158 (log entry added in 9ac664c)

---

**Date and time:** 2026-12-03 (session 3, Phase 3b, eggs per hen housed)
**Phase:** 3b
**Task:** Owner decision on hen-housed output (KI-14)
**Status:** Done; awaiting CI and review (same PR)
**Decision:** D-19: show eggs per hen housed.
**What was changed:**
- `eggsPerHenHoused` added to `lib/layer-metrics.mjs`.
- The layer performance route returns it beside the old `cumulativeHenHousedProduction` (v1, unchanged).
- The page column is now "Eggs / hen housed", showing for example "250.0 eggs" instead of "25,000.0%".
- New registry entry `layer.eggs_per_hen_housed`.
**Verified:** `tests/layer-metrics.test.mjs` (2 new tests).
**Where it lives:** branch `modernization/3b-layer-density`, PR #150 (log entry added in 086d08f)

---

**Date and time:** 2026-12-03 (session 3, Phase 4g)
**Phase:** 4g
**Task:** The daily flock check adds feed and never overwrites it (owner decision D-18, KI-16)
**Status:** Built; awaiting CI and review (PR stacked on #136)
**What was changed:**
- `/api/daily-flock-check` now creates its own feed record under the key `daily-feed:<submissionId>`, or the offline sync id. Before, it updated whichever record matched the flock, date and feed type.
- A resend of the same check finds its record and adds nothing.
- An offline entry no longer conflicts with other feed that day, only with a daily check already saved for that date.
**Not changed:** the check's own row (one per flock and day), losses, water, weights and the form.
**Verified:** `tests/daily-check-feed.db.mjs` runs in CI. It covers: 30 kg recorded in the morning plus 20 kg at the check makes two records and 50 kg, with the morning record unchanged; a resend still leaves two records; a second check the same day makes three records and 60 kg.
**Approval required:** merging the PR.
**Where it lives:** branch `modernization/4g-daily-check-feed-adds`, PR #157 (log entry added in 2e7ec87)

---

**Date and time:** 2026-12-03 (session 3, Phase 4f)
**Phase:** 4f
**Task:** Live hens on egg collections read-only from the flock records (owner decision D-17, KI-15)
**Status:** Built; awaiting CI and review (PR stacked on #136)
**What was changed:**
- `lib/egg-live-hens.mjs` turns the flock ledger into the hens on a date. When the records do not add up, it gives a "not known" message saying what to fix.
- `POST /api/egg-collections` ignores any typed hen count and stores the ledger figure, which it reads again under the flock lock. It answers 409 when the records do not add up.
- Replays of offline entries still match their receipt. The fingerprint leaves out live hens, and receipts made before this change are still recognised.
- The Layers form shows the figure as text, explains how to correct it (a loss or bird count on the Flocks page), and notes when an earlier saved collection used a different number.
**Not changed:** past collections keep their stored hens until saved again. No schema change.
**Verified:** `tests/egg-live-hens.test.mjs` (4). `tests/egg-live-hens.db.mjs` runs in CI: the stored hens are 480 when the form sent 9999, a later loss changes them on re-save, and broken records are refused.
**Approval required:** merging the PR.
**Where it lives:** branch `modernization/4f-egg-live-hens`, PR #156 (log entry added in c993642)

---

**Date and time:** 2026-12-03 (session 3, Phase 3c, bell drinkers)
**Phase:** 3c
**Task:** Owner decision on bell drinkers (KI-06)
**Status:** Done; awaiting CI and review (same PR)
**Decision:** D-16. Keep 90 birds per bell drinker as a Flockence hot-climate margin. Ross 2025 Table 5.6 gives about 125.
**What was changed:** `lib/pen-layout-rules.mjs` now cites the figure that way: `BASIS.bells` names D-16 and Ross's figure, and the "80–100, Ross Pocket Guide" citation, which is not in Ross 2025, is removed. The value and the advice are unchanged.
**Verified:** `tests/pen-layout-rules.test.mjs` 7/7 (1 new).
**Where it lives:** branch `modernization/3c-reference-provenance`, PR #151 (log entry added in 31c0f10)

---

**Date and time:** 2026-12-03 (session 3, Phase 3d)
**Phase:** 3d
**Task:** Heat-stress guidance for open-sided houses (owner decision D-15, KI-17)
**Status:** Built; awaiting CI and review (PR stacked on #136)
**What was changed:**
- `lib/heat-stress.mjs` (pure) gives the guidance level and the reasons for it:
  - act: panting or wing-spreading recorded, or stocking above the hot-climate maximum;
  - watch: the house at or above the farm's 32 °C heat line, or birds over 3 kg in a hot open-sided house;
  - otherwise: no signs, or "check the birds" when nothing was recorded today.
- It also gives the extra water needed (6.5 % for each °C above 21 °C) and actions, each with its Ross 2025 page.
- `lib/flock-insights.ts` finds the flock's house type from the pen with the placement house's name. When none is recorded, the house counts as open-sided, the Flockence default. After day 12 it returns `heatGuidance` and no target.
- The flock page shows the panel. The level is in the heading text, not only the colour.
- `lib/pen-layout-rules.mjs` exports its stocking maxima, so there is one source for them.
**Not changed:** controlled houses and the brooding days keep the Ross target; no stored data; no schema.
**Verified:** `tests/heat-stress.test.mjs` (8 tests); `npm test` 397/397; `npx tsc --noEmit` clean.
**Still to check:** the panel on flockence.com after a deploy.
**Approval required:** merging the PR.
**Where it lives:** branch `modernization/3d-heat-stress`, PR #155 (log entry added in b5d484f)

---

**Date and time:** 2026-12-03 (session 3, Phase 3c, continued)
**Phase:** 3c
**Task:** Check the coded Ross values against the Ross Broiler Management Handbook 2025
**Status:** Checked; owner decisions needed
**What was done:** with the owner's OK, the handbook PDF was downloaded from Aviagen (17.3 MB) and read locally. It is not stored in the repository. Every Ross value in code was compared, with the page and table recorded in REFERENCE_VALUES.md.
**Result:**
- Stocking ceilings 30/25/18 kg/m² match the hot-climate table (p. 98).
- Nipples 12/9 per nipple match Table 5.4.
- Bell drinkers: the code uses 90 birds each; Ross says 125 (Table 5.6).
- Feeder pans 45–65 fall inside Ross's 45–80 (Table 5.8).
- The temperature table values match Ross Table 2.4, but Ross keys them by body weight and 50 % RH after day 3; the code keys them by age at 60–70 % RH.
**Owner direction (2026-12-03):** Flockence is for the Caribbean first. Hot-climate figures take priority. This raised KI-17: a 20 °C house target cannot be reached in open-sided tropical houses.
**Not changed:** no value in the code. Corrections are versioned changes (§20) after the owner's decisions.
**Approval required:** KI-06 (bell drinker figure) and KI-17 (temperature advice for open-sided tropical houses).
**Where it lives:** branch `modernization/3c-reference-provenance`, PR #151 (log entry added in 39635d4)

---

**Date and time:** 2026-12-03 (session 3, Phase 7b)
**Phase:** 7b
**Task:** Field-by-field form audit and duplicate-entry report (§13, KI-10)
**Status:** Built; awaiting CI and review (PR stacked on #147)
**What was discovered:** a loss can be recorded from five places, and feed from four. All of them write the same records through the same checks, but each has its own retry key, so the same loss recorded in the morning and again at the daily check counts twice. The daily check replaces an existing feed record for the flock, date and feed type instead of adding to it (KI-16). Egg collections keep a typed "live hens" that the route does not check (KI-15).
**What was changed:**
- `docs/flockence-modernization/FORM_AUDIT.md`: every recording form, field by field, with its §13 class and where it is filled from. It includes the duplicate-entry report.
- `lib/day-records.mjs` and `GET /api/day-records` (read-only, this farm only) report what is already recorded for a flock on a day.
- `components/day-records-notice.tsx` shows that on Record activity, the daily flock check and Feed used. It is information only and never fills a field.
**Not changed:** no write route, no stored value, and no form field behaviour. KI-15 and KI-16 wait for the owner.
**Verified:** `tests/day-records.test.mjs` (6) locally. `tests/day-records.db.mjs` covers counts per day, another farm getting 404, bad input getting 400, and no session getting 401; it runs in CI.
**Approval required:** merging the PR; decisions on KI-15 and KI-16.
**Where it lives:** branch `modernization/7b-form-audit`, PR #154 (log entry added in eaa74db)

---

**Date and time:** 2026-12-03 (session 3, Phase 5b)
**Phase:** 5b
**Task:** Forest sidebar for the Flockence Field theme (directive §51–§52)
**Status:** Built; awaiting CI and review (PR stacked on #141)
**What was changed:** in `app/theme-system.css`, the Field palette gains `--sidebar-*` tokens (rail #153D2D, light text, lighter hover and current-page rows, a gold current-page bar, a light focus ring and a light red for Sign out). Inside `.nav` and `.mobile-drawer`, and only under `data-theme="field"`, the colour tokens (`--text-*`, `--bg-surface*`, `--border-*`, `--ds-*`) are remapped to them, so every link, group label, search button, border and the Sign out button follow the dark rail without changing their own rules. The theme picker preview shows the forest rail.
**Not changed:** the default theme (Poultry Farm) and the other six themes; the official logo and its mark; any data. Shared components (page header, data table, form field, drawer, empty state, §53–§54) are a separate slice (5c).
**Verified:** `tests/theme-contrast.test.mjs` checks every sidebar text colour against the rail, its hover row and its search field (4.5:1), white on the current-page row (4.5:1), the gold bar and focus ring (3:1), and that no other theme defines or receives sidebar colours. `npm test` 392/392 locally.
**Still to check:** a look on flockence.com after a deploy (desktop rail and the mobile menu), which needs the owner to merge and deploy.
**Approval required:** merging the PR.
**Where it lives:** branch `modernization/5b-forest-sidebar`, PR #153 (log entry added in e631122)

---

**Date and time:** 2026-12-03 (session 3)
**Phase:** 4e (acceptance §70, §72, §73, §75)
**Task:** The remaining mandatory acceptance scenarios that can run without a browser
**Status:** Implemented, pending verification (CI)
**What was changed:**
- `tests/offline-security-concurrency.db.mjs` (in CI):
  - §70: an offline loss syncs once, a replay is answered with the saved entry, the flock ledger drops once, changed details are refused (409), and a forged device or foreign origin is refused (403).
  - §72: through the routes themselves, another farm's owner gets 404 on farm A's flock ledger, loss correction, feed and loss entries, and sees none of A's expenses. A worker cannot add expenses or correct losses, a read-only member cannot record, and no session gets 401.
  - §75: two losses at the same moment cannot take a 10-bird flock below zero; two sales at the same moment cannot oversell the last 5 in stock.
- `tests/feature-parity.test.mjs` (§73, unit): every page and API route in ROUTE_MAPPING.md still has its file; /house and /pens redirect to /housing; each workspace row says where its routes went.
**Not covered here:** §70's "shown as pending" is the browser's offline queue (client side) and needs the browser check on flockence.com after deployment.
**Tests performed:** `npm test` locally; DB tests in CI.
**Approval required:** Yes, for merging this PR (stacked on #146).
**Where it lives:** branch `modernization/4e-offline-security-parity`, PR #152 (log entry added in b3dfde5)

---

**Date and time:** 2026-12-03 (session 3)
**Phase:** 3c (reference provenance, KI-06)
**Task:** Check the editions of breed and husbandry targets in code
**Status:** Blocked (partly): provenance recorded; verification needs the Ross 2025 handbook, which is over the 10 MB page-reader limit. Downloading it needs the owner's OK.
**What was discovered:** 10 coded reference values. Ceilings and ratios exist in two copies (`lib/pen-layout-rules.mjs`, `lib/house-advisor.ts`) with different citation wording. The Cobb edition is named as both 2020 and 2021. The code cites a Ross handbook while `lib/reference-library.mjs` says Ross handbooks are not held. No layer breed targets are used (correct under §23).
**What was changed:** docs only: new REFERENCE_VALUES.md; KI-06 updated.
**Approval required:** Yes, to download the Ross handbook PDF for the check; and for merging this PR.
**Where it lives:** branch `modernization/3c-reference-provenance`, PR #151 (log entry added in dd3d3ec)

---

**Date and time:** 2026-12-03 (session 3)
**Phase:** 3b (layer period figures, stocking density, EPEF and cost check)
**Task:** KI-05, and one stocking-density calculation
**Status:** Implemented, pending verification (CI)
**What was discovered:**
- Stocking density was calculated in three places: the pen advice (lib/pen-layout-rules.mjs), the housing page (lib/house-advisor.ts, which gave 0 when unknown) and Farm Vision's context (lib/vision-context.ts).
- EPEF (`lib/economics-rules.mjs epef`) matches directive §22: livability as a percentage × kg ÷ (days × FCR) × 100. Verified, no change.
- Cost per kg is already a tested pure function. Cost per saleable egg exists only as feed cost per dozen; a full allocated cost per egg is not implemented (left for Phase 12 economics).
- The hen-housed figure is eggs per 100 hens, not per hen (KI-14, owner decision).
**What was changed:**
- `lib/layer-metrics.mjs` (`henHousedPer100`, `eggMassPerHenDay`, `perDozenSaleable`) and `lib/housing-metrics.mjs` (`stockingDensity`, null never 0), each with a `.d.mts`.
- The layer performance route, the pen advice, the housing page and Farm Vision call them.
- The registry replaces the inline `layer.period_performance` with three entries, and `housing.stocking_density` now points at its module.
- `tests/layer-metrics.test.mjs`.
**Existing functionality preserved:** the same numbers on every page. The housing page still shows "—" when density is unknown.
**Tests performed:** `npm test` 394 / 394, `tsc --noEmit` clean locally.
**Approval required:** Yes, for merging this PR (stacked on #140); KI-14 needs an owner decision.
**Where it lives:** branch `modernization/3b-layer-density`, PR #150 (log entry added in a742f7a)

---

**Date and time:** 2026-12-03 (session 3)
**Phase:** 2a-2 (live birds everywhere through the ledger)
**Task:** Close KI-01: the last five places that worked out live birds from the latest bird count row
**Status:** Implemented, pending verification (CI)
**What was discovered:** `/api/mortality` refused a correct loss on a flock that had birds added after placement: it checked against the birds first placed and against a possibly stale projection row. `/api/weights` had the same projection problem. Reports, the performance summary and Farm Vision showed 0 live birds when a flock's records did not add up.
**What was changed:**
- `lib/flock-ledger.ts`: `ledgerLive`, which returns the ledger's live birds from rows already loaded, or null.
- `/api/mortality` POST: checks the loss against the ledger on the entry date. It no longer uses the initial-count-only check; the after-save ledger check still refuses anything that would leave a later day below zero.
- `/api/weights` POST: the live-weight check uses the ledger on that date.
- `batchSummary` (reports), `lib/poultry-performance.ts` and `lib/vision-context.ts` use `ledgerLive`. Unknown shows as "not known (check the flock's records)", is left out of totals, and is named in `liveBirdsUnavailable`.
- Formula registry: the live-population duplicate is removed. DATA_SOURCE_MAP and KNOWN_ISSUES are updated, and KI-01 is closed.
- New `tests/live-birds-everywhere.db.mjs`, added to CI.
**Existing functionality preserved:** same routes, same validation messages; the old snapshot helpers stay in `lib/poultry-metrics.mjs` for their own tests and are no longer called by the app.
**Tests performed:** `npm test` 389 / 389, `tsc --noEmit` clean locally; DB test in CI.
**Approval required:** Yes, for merging this PR (stacked on #138).
**Where it lives:** branch `modernization/2a2-ledger-everywhere`, PR #149 (log entry added in c5a96a1)

---

**Date and time:** 2026-12-03 (session 2)
**Phase:** 2c (retry keys)
**Task:** Close KI-12: expenses entered online could be saved twice
**Status:** Implemented, pending verification (CI)
**What was discovered:** weights were already retry-safe without a key: `POST /api/weights` updates the one record per flock, date, scope and live/dressed instead of adding a second. Online expenses were the only common entry with no protection.
**What was changed:** `POST /api/expenses` accepts `submissionId` on the online path (id `expense:<key>`, advisory lock; the same key returns the saved expense with 200, different details give 409; no key behaves as before). `app/finances/page.tsx` sends one key per expense being filled in and makes a new one after a successful save. `tests/duplicate-submission.db.mjs` gains an online-expense test and a weight test.
**Existing functionality preserved:** offline expense sync unchanged; requests without a key unchanged.
**Tests performed:** `npm test` 389 / 389, `tsc --noEmit` clean locally; DB tests in CI.
**Approval required:** Yes, for merging this PR (stacked on #146).
**Where it lives:** branch `modernization/2c-retry-keys`, PR #148 (log entry added in da086aa)

---

**Date and time:** 2026-12-03 (session 2)
**Phase:** 7a (Record activity)
**Task:** Directive §38 — one Record activity entry point for every farm activity
**Status:** Implemented, pending verification (CI; not yet seen on https://flockence.com because nothing is deployed)
**What was discovered:** every §38 activity already has one route and one page form. A feed-usage entry is "feed put out" (it leaves the store); leftovers and spills belong to the daily check. Online expenses had no retry key (KI-12, fixed in #148; the panel now sends one). Weights are safe without one: one record per flock, date and measurement (KI-13 withdrawn). Egg collections are one per flock per day by a unique key.
**What was changed:**
- `lib/record-activity.mjs` (+ `.d.mts`): the one list of 19 activities in five groups, who may record each (the route's own role check), and pure previews `lossPreview` and `feedPreview`.
- `components/record-activity.tsx`: the shell's "Record activity" button (replaces the Quick log button). Losses, weights, feed put out, eggs collected and expenses are recorded in the panel; it fills today's date and the only matching flock, shows the house, live birds from the flock ledger and feed in the store, and what saving will do (live birds after a loss, store after feed). Everything else opens the page and tab that already records it. "Say or type it" is Quick log.
- `components/quick-log.tsx`: the note reader is now a panel inside Record activity; its card and save code are shared, so both ways save through the same route with a retry key made once per form.
- `GET /api/quick-log`: the active flocks, feeds and role for the panel (read-only).
- `app/health/page.tsx`: opens the New problem, Treatments or Tests tab from the address (`#new`, `#treatments`, `#tests`).
- `tests/record-activity.test.mjs` (9 tests).
**Existing functionality preserved:** every page form is unchanged; Quick log works as before from the panel's second tab.
**Duplicate entry eliminated:** no second form or route for any activity; known context is filled in, not typed.
**Mathematical or data-integrity impact:** previews use the flock and feed ledgers and the chosen feed's bag weight; unknown values show nothing rather than a guess.
**Tests performed:** `npm test` 411 / 411; `tsc --noEmit` clean (local, Node 22).
**Outstanding issues:** visual check on the live site after deployment; inline forms for the remaining activities (Phase 7b) after the field audit (KI-10).
**Approval required:** Yes, for merging this PR (stacked on #137).
**Where it lives:** branch `modernization/7a-record-activity`, PR #147 (log entry added in 355c407)

---

**Date and time:** 2026-12-03 (session 2)
**Phase:** 4d (acceptance tests)
**Task:** Directive §68 duplicate submission and §69 historical correction, against a real database
**Status:** Implemented, pending verification (CI)
**What was discovered:** retry protection already exists on every route the test covers: losses and feed use (`submissionId`), sales (`externalId`), offline expenses (`offline` id, app origin only). Corrections of losses (`PATCH /api/mortality`) already need an owner or manager, a reason, set `correctedAt` and write an audit entry with the before and after figures. Online expenses entered without an offline id have no retry key (noted in KNOWN_ISSUES as KI-12).
**What was changed:** `tests/duplicate-submission.db.mjs` (§68) and `tests/historical-correction.db.mjs` (§69), both calling the app's route handlers with a real session; both added to the CI "Farm isolation and transaction checks" steps. No application code changed.
**Files affected:** the two tests, `.github/workflows/ci.yml`, this log, TEST_RESULTS, KNOWN_ISSUES.
**Existing functionality preserved:** yes; tests only.
**Duplicate entry eliminated:** none (verification).
**Mathematical or data-integrity impact:** proves one effect per retried loss, feed entry, sale and offline expense, and that a past correction moves today's and the earlier period's live birds together while the original stays in the audit trail.
**Tests performed:** syntax check locally; DB tests run in CI only.
**Approval required:** Yes, for merging this PR.
**Where it lives:** branch `modernization/4d-duplicates-corrections`, PR #146 (log entry added in bd19d1d)

---

**Date and time:** 2026-12-03 (session 1, Phase 4c)
**Phase:** 4c
**Task:** Directive §67 harvest and processing as an acceptance test
**Status:** Built; runs in CI against a disposable database (not runnable locally)
**What was changed:** `tests/harvest-processing.db.mjs` calls the real slaughter route as a signed-in owner: 500 placed, 200 sent (198 slaughtered, 2 condemned), stocked in a chiller, sent twice with the same submission id. Checks: live birds 300 by the flock ledger; one slaughter, one stock lot of 198 birds / 360 kg, one processing output, one production movement; lot, output, slaughter and flock linked. No application code changed.
**Approval required:** merging the PR.
**Where it lives:** branch `modernization/4c-harvest-processing`, PR #145 (log entry added in 7422103)

---

**Date and time:** 2026-12-03 (session 1, Phase 4b)
**Phase:** 4b
**Task:** Directive §66 egg lifecycle as an acceptance test
**Status:** Built; the test runs in CI against a disposable database (cannot run locally: no database here)
**What was changed:** `tests/egg-lifecycle.db.mjs` calls the real egg collection, egg packing and sales routes as a signed-in owner: 950 collected with 30 rejected → 920 saleable; pack 900 → 20 loose + 900 packed; sell 300 packed (sent twice with the same external id) → 600 packed + 20 loose = 620; one sale, revenue counted once, one stock movement out. Added to CI. No application code changed: the data map already showed one stock ledger; this proves it.
**Approval required:** merging the PR.
**Where it lives:** branch `modernization/4b-egg-lifecycle`, PR #144 (log entry added in 3c94e70)

---

**Date and time:** 2026-12-03 (session 1, Phase 4a)
**Phase:** 4a
**Task:** KI-03: house-level feed stock (owner decision D-14, "count until eaten")
**Status:** Built; awaiting CI and review (PR stacked on #136)
**What was changed:** new pure `feederStock` (`lib/farm-engine.mjs`, registry `feed.house_stock`); `feedStore` now also returns each active flock's feed in the feeders, `inHousesKg` and `farmTotalKg`; the Feed and water card lists feed in the feeders per flock and the farm total; the farm briefing mentions it. No schema change: house stock comes from the existing put-out, leftover, spilt and taken-back records.
**Verified:** `npm test` 390/390 locally (new unit test walks §63); new DB test `tests/feed-house-stock.db.mjs` runs §63 through `feedStore` in CI.
**Not changed:** the store figure and the low-feed warning (what can still be put out); procurement keeps using the store until #139 merges, then it can switch to the farm total in a follow-up.
**Approval required:** merging the PR.
**Where it lives:** branch `modernization/4a-house-feed-stock`, PR #143 (log entry added in a5b2401)

---

**Date and time:** 2026-12-03 (session 1, Phase 6a)
**Phase:** 6a
**Task:** One navigation configuration for nine workspaces + Settings & administration
**Status:** Built; awaiting CI and review (PR stacked on #136)
**What was changed:** `lib/nav-config.mjs` holds the workspaces, the bottom bar and the visibility rules (Team for owners and supervisors; Movements also needs the AgriData switch). `components/nav.tsx` (sidebar, drawer, bottom bar, search) reads it and no longer has its own lists. Grouping recorded as D-13. All 22 earlier destinations are kept; no page moved, so no redirects.
**Verified:** `npm test` 392/392, including new `tests/nav-config.test.mjs` (order, no duplicates, a page exists for every link, role rules) and the updated design-system test.
**Not changed:** no page, route, role rule or server check.
**Approval required:** merging the PR.
**Where it lives:** branch `modernization/6a-nav-config`, PR #142 (log entry added in 21dbca8)

---

**Date and time:** 2026-12-03 (session 1, Phase 5a)
**Phase:** 5a
**Task:** Flockence Field as an opt-in theme
**Status:** Built; awaiting CI and review (PR stacked on #136)
**What was changed:** new theme `field` in `lib/theme-registry.ts` (free, not premium) with the directive's tokens in `app/theme-system.css`; listed on the design-system page and in the visual theme test. Every text, accent, status and border pair meets the same WCAG AA thresholds as the other seven themes (`tests/theme-contrast.test.mjs`). The default theme stays Poultry Farm, and the official logo is unchanged. Anyone can pick it under Settings, Appearance.
**Not changed:** no default, no logo, no data. The forest sidebar (#153D2D) from the directive is not applied yet: a dark sidebar needs its own nav text colours and a visual check on flockence.com, so it is planned as a separate slice (5b).
**Verified:** `npm test` 390/390 locally.
**Approval required:** merging the PR. Making Field the default theme is a brand decision for the owner.
**Where it lives:** branch `modernization/5a-field-theme`, PR #141 (log entry added in 3ed58df)

---

**Date and time:** 2026-12-03 (session 1, Phase 3a)
**Phase:** 3a
**Task:** KI-04: one hen-day % and one FCR implementation
**Status:** Built; awaiting CI and review (PR stacked on #136)
**What was discovered:** both pairs used the same ratio; they differed only in rounding (registry functions round, the older helpers did not) and in input checks.
**What was changed:** `henDayProduction` and `feedConversion` (`lib/farm-engine.mjs`) also return their unrounded value (`exactPercent`, `exactFcr`); `calculateHenDayProduction` and `calculateIntervalFcr` (`lib/poultry-metrics.mjs`) keep their names and input checks but call the registry functions. Every caller (layers page, layer performance, dashboard batch summary, performance) shows the same number as before, rounded once for display. Registry duplicates cleared.
**Verified:** `npm test` 390/390, including an equivalence test.
**Not changed:** no schema, no data, no figure on screen.
**Approval required:** merging the PR.
**Where it lives:** branch `modernization/3a-one-henday-fcr`, PR #140 (log entry added in 193b20a)

---

**Date and time:** 2026-12-03 (session 1, Phase 2b)
**Phase:** 2b
**Task:** KI-02: procurement feed on hand from the feed ledger
**Status:** Built; awaiting CI and review (PR stacked on #136)
**What was discovered:** the audit's KI-02 wording was partly wrong. Returns were already subtracted. The real gaps were a second store sum, a clamp to 0 that hid records that did not add up (and then suggested a reorder from "0 kg"), and a 7-day usage rate that ignored feed taken back.
**What was changed:** `/api/procurement` reads `feedStore`; new pure `feedOnHand` in `lib/farm-engine.mjs` (registered as `feed.on_hand_for_buying`, unit-tested); on-hand and the reorder suggestion are null with a reason when the store is below zero; dashboard Procurement card shows "Not known" and the reason, badge CHECK; usage rate is net of returns.
**Verified:** `npm test` 390/390 locally.
**Not changed:** no schema, no data.
**Approval required:** merging the PR.
**Where it lives:** branch `modernization/2b-procurement-feed`, PR #139 (log entry added in 382f464)

---

**Date and time:** 2026-12-03 (session 1, Phase 2a)
**Phase:** 2a
**Task:** KI-01, first slice: dashboard and flock list live birds from the flock ledger
**Status:** Built; awaiting CI and review (PR stacked on #136)
**What was discovered:** the dashboard started from the latest `BirdCount` row, including "Calculated after" projections, and clamped negatives to 0, so it could differ from the flock page.
**What was changed:** `lib/flock-ledger.ts ledgerBalance()` is now the one calculation behind `loadFlockLedger`; `lib/operations.ts dashboardData` loads the rows in bulk (one query per table) and calls it per active flock. A flock whose records do not add up is left out of the total and named in `liveBirdsUnavailable` (shown in the dashboard's detail table) instead of being counted as zero. `/api/batches` uses the same function; a flock that does not add up returns `liveBirdCount: null` with `liveBirdCountError`, and the Flocks page shows "Check records" with the reason instead of a guessed count (previously it fell back to placed minus deaths). The layer page's hen fallback now prefers the ledger count. Closing a broiler flock now checks it is empty by the flock ledger (it used to ignore bird movements). New DB test `tests/dashboard-ledger.db.mjs`, added to CI.
**Not changed:** no schema, no data. Other KI-01 call sites stay for later slices.
**Approval required:** merging the PR.
**Where it lives:** branch `modernization/2a-dashboard-ledger`, PR #138 (log entry added in 33f14da)

---

**Date and time:** 2026-12-03 (session 1, Quick log)
**Phase:** 4 (daily operations), first slice
**Task:** Quick log: AI-assisted voice and text logging (owner request after reading Potri's description)
**Status:** Built, tests pass; awaiting review on its own PR (stacked on #136)
**What was discovered:** every record a note can describe already has an authoritative route (mortality, egg collections, feed usage, weights, expenses). Egg collections and expenses have no `submissionId`; the card is disabled after a successful save to prevent a second post.
**What was changed:** `lib/quick-log-rules.mjs` (free rules reader, 13 tests); `lib/quick-log-ai.ts` (optional AI reader behind `QUICK_LOG_AI=on`, strict schema, ids checked against this farm); `app/api/quick-log` (proposal only, never writes, AI rate limited per person); `components/quick-log.tsx` (floating Quick log button in the navigation, browser speech recognition, editable proposal cards that save through the existing routes); `app/styles/quick-log.css` (theme tokens only).
**Not changed:** no schema, no new service, no new key. The AI reader reuses the Farm Vision model provider and is off by default.
**Verified:** `npm test` 402/402 locally. Not yet verified on flockence.com (not deployed).
**Approval required:** merging the PR; and switching `QUICK_LOG_AI=on` on the server (a paid model call per note, §27).
**Where it lives:** branch `feature/quick-log-voice`, PR #137 (log entry added in 07fed69)

---

**Date and time:** 2026-12-03 (session 1, end)
**Phase:** 0, 1, start of 3
**Task:** Save the directive, create tracking docs, repository-wide audit, data-source audit, first safe slice (formula registry)
**Status:** Implemented, pending verification (CI)
**What was discovered:**
- 53 pages, 156 API route files, 73 Prisma models; every API route has a session, role, signature or token guard except the 10 public sign-in/reset/invite/partner hand-off endpoints, which use link tokens.
- Bird counts already run through one ledger for most writers (Nov 2026 work), but the dashboard total, the batch list, the mortality and weights routes, performance and vision context still read live birds through the older snapshot path (KI-01).
- Procurement works out feed on hand separately and ignores returns (KI-02). House-level feed stock is not modelled, so directive §63 cannot be met yet (KI-03).
- Hen-day % and interval FCR each have two implementations (KI-04); layer period indicators and stocking density are inline (KI-05).
- Reference packages: both template archives have unverified provenance; used for principles only (D-04).
**What was changed:** docs under `docs/flockence-modernization/` (DIRECTIVE, MASTER_PLAN, PROGRESS_LOG, FEATURE_PARITY, ROUTE_MAPPING, DATA_SOURCE_MAP, FORMULA_REGISTRY, DECISIONS, TEST_RESULTS, KNOWN_ISSUES, ROLLBACK, INSTITUTIONAL_READINESS, REFERENCE_NOTES); `lib/formula-registry.mjs` (+ `.d.mts`) with 22 entries; `lib/flock-math.mjs` (+ `.d.mts`) with `livabilityPercent` and `weightUniformity`; `lib/flock-cycle.ts` uses `livabilityPercent`; `tests/formula-registry.test.mjs`.
**Files affected:** listed above.
**Existing functionality preserved:** no route, schema, stored value or screen changed. Livability is the same value for every possible ledger input.
**Duplicate entry eliminated:** none yet (audit only).
**Mathematical or data-integrity impact:** one inline livability copy replaced by the registered function; new CV/uniformity function (not yet shown anywhere); weight band checked in whole grams to avoid an edge-of-band rounding error found by the new test.
**Tests performed:** `npm test` locally.
**Tests passed:** 389 / 389 (including 10 new).
**Tests failed:** none. Typecheck and build not run locally (KI-09); CI runs them.
**Outstanding issues:** KI-01 to KI-11; baseline screenshots blocked on a test farm (KI-08).
**Next action:** Phase 2a (dashboard live birds through the ledger, DB test), then 2b, 3a, 5a, 6a as in MASTER_PLAN.
**Approval required:** Yes, for merging this PR (D-01). No other approval needed for the next slices.
**Where it lives:** branch `modernization/phase-0-foundation`, PR #136 (log entry added in e14692e)

---

**Date and time:** 2026-12-03 (session 1, start)
**Phase:** 0
**Task:** Start of the Flockence 2.0 programme
**Status:** In progress
**What was discovered:** directive received (80 sections); saved as DIRECTIVE.md with the vendor demo sign-in details omitted.
**What was changed:** branch `modernization/phase-0-foundation` from `main` 2815de5 in a separate worktree.
**Approval required:** No.
**Where it lives:** branch `modernization/phase-0-foundation`, PR #136 (log entry added in e14692e)

## Regenerating the generated sections

ROUTE_MAPPING tables come from `scripts/modernization/route-inventory.mjs` then `route-tables.mjs` (read-only). FORMULA_REGISTRY.md is a dump of `lib/formula-registry.mjs`. Rerun them after route or registry changes rather than editing the tables by hand.
