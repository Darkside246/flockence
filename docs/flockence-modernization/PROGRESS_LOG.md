# Progress log

Newest entry first. Statuses: Not started · In progress · Implemented, pending verification · Verified · Blocked · Approval required. No percentages; claims point at evidence.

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
