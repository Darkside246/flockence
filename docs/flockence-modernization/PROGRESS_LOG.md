# Progress log

Newest entry first. Statuses: Not started · In progress · Implemented, pending verification · Verified · Blocked · Approval required. No percentages; claims point at evidence.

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

---

**Date and time:** 2026-12-03 (session 1, start)
**Phase:** 0
**Task:** Start of the Flockence 2.0 programme
**Status:** In progress
**What was discovered:** directive received (80 sections); saved as DIRECTIVE.md with the vendor demo sign-in details omitted.
**What was changed:** branch `modernization/phase-0-foundation` from `main` 2815de5 in a separate worktree.
**Approval required:** No.

## Regenerating the generated sections

ROUTE_MAPPING tables come from `scripts/modernization/route-inventory.mjs` then `route-tables.mjs` (read-only). FORMULA_REGISTRY.md is a dump of `lib/formula-registry.mjs`. Rerun them after route or registry changes rather than editing the tables by hand.
