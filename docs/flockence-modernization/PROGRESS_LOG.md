# Progress log

Newest entry first. Statuses: Not started · In progress · Implemented, pending verification · Verified · Blocked · Approval required. No percentages; claims point at evidence.

> **Combined log.** On 2026-12-03 each phase branch added its own entry to this file, so no single branch held the whole day. This version gathers every entry from all 27 open modernization PRs into one place, newest first, ordered by the commit that added each entry. Entries are unchanged except for the added **Where it lives** line. Statuses are as each entry was written; none of these PRs is merged yet.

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

**Date and time:** 2026-12-03 (session 3, Phase 3c, bell drinkers)
**Phase:** 3c
**Task:** Owner decision on bell drinkers (KI-06)
**Status:** Done; awaiting CI and review (same PR)
**Decision:** D-16. Keep 90 birds per bell drinker as a Flockence hot-climate margin. Ross 2025 Table 5.6 gives about 125.
**What was changed:** `lib/pen-layout-rules.mjs` now cites the figure that way: `BASIS.bells` names D-16 and Ross's figure, and the "80–100, Ross Pocket Guide" citation, which is not in Ross 2025, is removed. The value and the advice are unchanged.
**Verified:** `tests/pen-layout-rules.test.mjs` 7/7 (1 new).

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

**Date and time:** 2026-12-03 (session 3)
**Phase:** 3c (reference provenance, KI-06)
**Task:** Check the editions of breed and husbandry targets in code
**Status:** Blocked (partly): provenance recorded; verification needs the Ross 2025 handbook, which is over the 10 MB page-reader limit. Downloading it needs the owner's OK.
**What was discovered:** 10 coded reference values. Ceilings and ratios exist in two copies (`lib/pen-layout-rules.mjs`, `lib/house-advisor.ts`) with different citation wording. The Cobb edition is named as both 2020 and 2021. The code cites a Ross handbook while `lib/reference-library.mjs` says Ross handbooks are not held. No layer breed targets are used (correct under §23).
**What was changed:** docs only: new REFERENCE_VALUES.md; KI-06 updated.
**Approval required:** Yes, to download the Ross handbook PDF for the check; and for merging this PR.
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

**Date and time:** 2026-12-03 (session 1, Phase 3a)
**Phase:** 3a
**Task:** KI-04: one hen-day % and one FCR implementation
**Status:** Built; awaiting CI and review (PR stacked on #136)
**What was discovered:** both pairs used the same ratio; they differed only in rounding (registry functions round, the older helpers did not) and in input checks.
**What was changed:** `henDayProduction` and `feedConversion` (`lib/farm-engine.mjs`) also return their unrounded value (`exactPercent`, `exactFcr`); `calculateHenDayProduction` and `calculateIntervalFcr` (`lib/poultry-metrics.mjs`) keep their names and input checks but call the registry functions. Every caller (layers page, layer performance, dashboard batch summary, performance) shows the same number as before, rounded once for display. Registry duplicates cleared.
**Verified:** `npm test` 390/390, including an equivalence test.
**Not changed:** no schema, no data, no figure on screen.
**Date and time:** 2026-12-03 (session 1, Phase 2b)
**Phase:** 2b
**Task:** KI-02: procurement feed on hand from the feed ledger
**Status:** Built; awaiting CI and review (PR stacked on #136)
**What was discovered:** the audit's KI-02 wording was partly wrong. Returns were already subtracted. The real gaps were a second store sum, a clamp to 0 that hid records that did not add up (and then suggested a reorder from "0 kg"), and a 7-day usage rate that ignored feed taken back.
**What was changed:** `/api/procurement` reads `feedStore`; new pure `feedOnHand` in `lib/farm-engine.mjs` (registered as `feed.on_hand_for_buying`, unit-tested); on-hand and the reorder suggestion are null with a reason when the store is below zero; dashboard Procurement card shows "Not known" and the reason, badge CHECK; usage rate is net of returns.
**Verified:** `npm test` 390/390 locally.
**Not changed:** no schema, no data.
**Date and time:** 2026-12-03 (session 1, Phase 4a)
**Phase:** 4a
**Task:** KI-03: house-level feed stock (owner decision D-14, "count until eaten")
**Status:** Built; awaiting CI and review (PR stacked on #136)
**What was changed:** new pure `feederStock` (`lib/farm-engine.mjs`, registry `feed.house_stock`); `feedStore` now also returns each active flock's feed in the feeders, `inHousesKg` and `farmTotalKg`; the Feed and water card lists feed in the feeders per flock and the farm total; the farm briefing mentions it. No schema change: house stock comes from the existing put-out, leftover, spilt and taken-back records.
**Verified:** `npm test` 390/390 locally (new unit test walks §63); new DB test `tests/feed-house-stock.db.mjs` runs §63 through `feedStore` in CI.
**Not changed:** the store figure and the low-feed warning (what can still be put out); procurement keeps using the store until #139 merges, then it can switch to the farm total in a follow-up.
**Date and time:** 2026-12-03 (session 1, Phase 4b)
**Phase:** 4b
**Task:** Directive §66 egg lifecycle as an acceptance test
**Status:** Built; the test runs in CI against a disposable database (cannot run locally: no database here)
**What was changed:** `tests/egg-lifecycle.db.mjs` calls the real egg collection, egg packing and sales routes as a signed-in owner: 950 collected with 30 rejected → 920 saleable; pack 900 → 20 loose + 900 packed; sell 300 packed (sent twice with the same external id) → 600 packed + 20 loose = 620; one sale, revenue counted once, one stock movement out. Added to CI. No application code changed: the data map already showed one stock ledger; this proves it.
**Date and time:** 2026-12-03 (session 1, Phase 4c)
**Phase:** 4c
**Task:** Directive §67 harvest and processing as an acceptance test
**Status:** Built; runs in CI against a disposable database (not runnable locally)
**What was changed:** `tests/harvest-processing.db.mjs` calls the real slaughter route as a signed-in owner: 500 placed, 200 sent (198 slaughtered, 2 condemned), stocked in a chiller, sent twice with the same submission id. Checks: live birds 300 by the flock ledger; one slaughter, one stock lot of 198 birds / 360 kg, one processing output, one production movement; lot, output, slaughter and flock linked. No application code changed.
**Approval required:** merging the PR.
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

**Date and time:** 2026-12-03 (session 2)
**Phase:** 2c (retry keys)
**Task:** Close KI-12: expenses entered online could be saved twice
**Status:** Implemented, pending verification (CI)
**What was discovered:** weights were already retry-safe without a key: `POST /api/weights` updates the one record per flock, date, scope and live/dressed instead of adding a second. Online expenses were the only common entry with no protection.
**What was changed:** `POST /api/expenses` accepts `submissionId` on the online path (id `expense:<key>`, advisory lock; the same key returns the saved expense with 200, different details give 409; no key behaves as before). `app/finances/page.tsx` sends one key per expense being filled in and makes a new one after a successful save. `tests/duplicate-submission.db.mjs` gains an online-expense test and a weight test.
**Existing functionality preserved:** offline expense sync unchanged; requests without a key unchanged.
**Tests performed:** `npm test` 389 / 389, `tsc --noEmit` clean locally; DB tests in CI.
**Approval required:** Yes, for merging this PR (stacked on #146).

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
**Date and time:** 2026-12-03 (session 1, Phase 6a)
**Phase:** 6a
**Task:** One navigation configuration for nine workspaces + Settings & administration
**Status:** Built; awaiting CI and review (PR stacked on #136)
**What was changed:** `lib/nav-config.mjs` holds the workspaces, the bottom bar and the visibility rules (Team for owners and supervisors; Movements also needs the AgriData switch). `components/nav.tsx` (sidebar, drawer, bottom bar, search) reads it and no longer has its own lists. Grouping recorded as D-13. All 22 earlier destinations are kept; no page moved, so no redirects.
**Verified:** `npm test` 392/392, including new `tests/nav-config.test.mjs` (order, no duplicates, a page exists for every link, role rules) and the updated design-system test.
**Not changed:** no page, route, role rule or server check.
**Approval required:** merging the PR.
**Date and time:** 2026-12-03 (session 3, Phase 5b)
**Phase:** 5b
**Task:** Forest sidebar for the Flockence Field theme (directive §51–§52)
**Status:** Built; awaiting CI and review (PR stacked on #141)
**What was changed:** in `app/theme-system.css`, the Field palette gains `--sidebar-*` tokens (rail #153D2D, light text, lighter hover and current-page rows, a gold current-page bar, a light focus ring and a light red for Sign out). Inside `.nav` and `.mobile-drawer`, and only under `data-theme="field"`, the colour tokens (`--text-*`, `--bg-surface*`, `--border-*`, `--ds-*`) are remapped to them, so every link, group label, search button, border and the Sign out button follow the dark rail without changing their own rules. The theme picker preview shows the forest rail.
**Not changed:** the default theme (Poultry Farm) and the other six themes; the official logo and its mark; any data. Shared components (page header, data table, form field, drawer, empty state, §53–§54) are a separate slice (5c).
**Verified:** `tests/theme-contrast.test.mjs` checks every sidebar text colour against the rail, its hover row and its search field (4.5:1), white on the current-page row (4.5:1), the gold bar and focus ring (3:1), and that no other theme defines or receives sidebar colours. `npm test` 392/392 locally.
**Still to check:** a look on flockence.com after a deploy (desktop rail and the mobile menu), which needs the owner to merge and deploy.
**Approval required:** merging the PR.

**Date and time:** 2026-12-03 (session 1, Phase 5a)
**Phase:** 5a
**Task:** Flockence Field as an opt-in theme
**Status:** Built; awaiting CI and review (PR stacked on #136)
**What was changed:** new theme `field` in `lib/theme-registry.ts` (free, not premium) with the directive's tokens in `app/theme-system.css`; listed on the design-system page and in the visual theme test. Every text, accent, status and border pair meets the same WCAG AA thresholds as the other seven themes (`tests/theme-contrast.test.mjs`). The default theme stays Poultry Farm, and the official logo is unchanged. Anyone can pick it under Settings, Appearance.
**Not changed:** no default, no logo, no data. The forest sidebar (#153D2D) from the directive is not applied yet: a dark sidebar needs its own nav text colours and a visual check on flockence.com, so it is planned as a separate slice (5b).
**Verified:** `npm test` 390/390 locally.
**Approval required:** merging the PR. Making Field the default theme is a brand decision for the owner.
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

**Date and time:** 2026-12-03 (session 1, Phase 2a)
**Phase:** 2a
**Task:** KI-01, first slice: dashboard and flock list live birds from the flock ledger
**Status:** Built; awaiting CI and review (PR stacked on #136)
**What was discovered:** the dashboard started from the latest `BirdCount` row, including "Calculated after" projections, and clamped negatives to 0, so it could differ from the flock page.
**What was changed:** `lib/flock-ledger.ts ledgerBalance()` is now the one calculation behind `loadFlockLedger`; `lib/operations.ts dashboardData` loads the rows in bulk (one query per table) and calls it per active flock. A flock whose records do not add up is left out of the total and named in `liveBirdsUnavailable` (shown in the dashboard's detail table) instead of being counted as zero. `/api/batches` uses the same function; a flock that does not add up returns `liveBirdCount: null` with `liveBirdCountError`, and the Flocks page shows "Check records" with the reason instead of a guessed count (previously it fell back to placed minus deaths). The layer page's hen fallback now prefers the ledger count. Closing a broiler flock now checks it is empty by the flock ledger (it used to ignore bird movements). New DB test `tests/dashboard-ledger.db.mjs`, added to CI.
**Not changed:** no schema, no data. Other KI-01 call sites stay for later slices.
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

**Date and time:** 2026-12-03 (session 1, Quick log)
**Phase:** 4 (daily operations), first slice
**Task:** Quick log: AI-assisted voice and text logging (owner request after reading Potri's description)
**Status:** Built, tests pass; awaiting review on its own PR (stacked on #136)
**What was discovered:** every record a note can describe already has an authoritative route (mortality, egg collections, feed usage, weights, expenses). Egg collections and expenses have no `submissionId`; the card is disabled after a successful save to prevent a second post.
**What was changed:** `lib/quick-log-rules.mjs` (free rules reader, 13 tests); `lib/quick-log-ai.ts` (optional AI reader behind `QUICK_LOG_AI=on`, strict schema, ids checked against this farm); `app/api/quick-log` (proposal only, never writes, AI rate limited per person); `components/quick-log.tsx` (floating Quick log button in the navigation, browser speech recognition, editable proposal cards that save through the existing routes); `app/styles/quick-log.css` (theme tokens only).
**Not changed:** no schema, no new service, no new key. The AI reader reuses the Farm Vision model provider and is off by default.
**Verified:** `npm test` 402/402 locally. Not yet verified on flockence.com (not deployed).
**Approval required:** merging the PR; and switching `QUICK_LOG_AI=on` on the server (a paid model call per note, §27).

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
