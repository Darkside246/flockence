# Phase 13 regression review — 4 December 2026

Branch `modernization/s51a-hero-actions-split-auth` (PR #174) against `main` at 2815de5 (what this branch is built on; `main` has not moved since). Nothing here is deployed. Directive §76 (functional regression) and §77 (visual quality).

## 1. Routes, API contracts and permissions (13a)

A read-only script compared every `app/**/page.tsx` and `app/api/**/route.ts` on `main` and on the branch: the HTTP methods each route exports, and the permission and farm-scope helpers it calls (`currentUserOrResponse`, `currentUserOrRoleResponse`, `runAsFarm`, `ensureFarm`, role and platform checks, cron secret).

| Check | Result |
|---|---|
| Pages and API routes | `main` 209, branch 218. **None removed.** |
| HTTP methods on routes in both | **No change.** |
| Permission or farm-scope helper dropped from a route in both | **None.** |
| Added routes (9) | `layers/[id]` page; APIs `day-records`, `environment-readings`, `finance-overview`, `layers/[id]`, `overview/trends`, `performance/charts`, `planning/layers` (GET, PUT for owner/manager), `quick-log` (GET, POST). Every one checks the signed-in user and reads or writes this farm's records only. |
| `Cache-Control: private, no-store` on farm-scoped reads | All added routes, after fixing `day-records` in this phase (it had none). |

Deep links: no page was removed or renamed; the hash anchors the redesign relies on (`/operations#records`, `#records-growth`, `/inventory#stock`, `/layers#collection`, `/movements#transfers`) are covered by `tests/feature-parity.test.mjs` and the page tests.

## 2. Mandatory acceptance scenarios (§62–75)

Each has a test, and CI ran all of them with no failures (933 tests on 89b023e; 940 on d4a2960).

| Scenario | Tests |
|---|---|
| §62 feed purchase and consumption | `formula-registry.test.mjs`, `feed-house-stock.db.mjs` |
| §63 feed issue versus consumption | `farm-engine.test.mjs`, `feed-house-stock.db.mjs` |
| §64 mortality | `formula-registry.test.mjs`, `live-birds-everywhere.db.mjs` |
| §65 bird transfer | `formula-registry.test.mjs`, `ledger-gaps.db.mjs` |
| §66 egg lifecycle | `egg-lifecycle.db.mjs` |
| §67 harvest and processing | `harvest-processing.db.mjs` |
| §68 duplicate submission | `duplicate-submission.db.mjs` |
| §69 historical correction | `historical-correction.db.mjs`, `record-void.db.mjs` |
| §70 offline synchronisation | `offline-security-concurrency.db.mjs`, `camera-workers.http.mjs` (offline browser recovery) |
| §71 insufficient data | `formula-registry.test.mjs` |
| §72 security and role isolation | `offline-security-concurrency.db.mjs`, `farm-isolation.db.mjs`, `permissions.test.mjs` |
| §73 feature parity | `feature-parity.test.mjs` |
| §74 mathematical accuracy | `formula-registry.test.mjs` |
| §75 concurrent transactions | `offline-security-concurrency.db.mjs` |

## 3. Build, types, lint

| Check | Result |
|---|---|
| `npm test` (local and CI) | 669 / 669 (local, commit 8d7a511) |
| All CI suites: unit, database, gateway and browser | 940 pass, 0 fail (run 47429995716) |
| `tsc --noEmit` (CI, real Prisma client) | pass |
| `next build` (CI) | pass |
| Lint | **The project has no linter configured** (no ESLint config or `lint` script). Not added in this phase; KNOWN_ISSUES KI-18. |

## 4. Before-and-after screenshots (13a, CI)

The existing CI visual review (`tests/theme-visual.mjs`, job "Theme visual review") now runs on `modernization/*` pull requests. It builds `main` ("before") and the branch ("after") against a disposable database seeded with two test flocks (23 broilers less 2 losses, 17 layers), signs in as owner and captures 33 pages at computer (1440 × 1000), tablet (820 × 1180) and phone (390 × 844) in the default theme, plus the signed-out sign-in page, the phone menu and search: about 100 screenshots each side. For this branch it waits until each page has loaded its data, opens the overview's folded groups, and writes every problem to `report.json` instead of stopping at the first; the "after" job then fails if any were found. It checks: horizontal overflow (naming the widest elements), the overview's recorded totals (38 live birds, 2 losses), the theme photograph on the overview, and anything a floating button covers on the first screen.

Screenshots are uploaded with each CI run (artifacts `themes-before`, `themes-after`).

## 5. What the review found, and what was done

| # | Found | Where | Done |
|---|---|---|---|
| 1 | The floating **Record activity** button covered content on the first screen of about 50 page-and-width combinations (e.g. Withdrawal holds on the overview, Economic profit on a phone, form fields on Daily round, Finances, Suppliers, Account). Breaks the owner rule "a floating button never covers content". | every page | **Fixed.** It is now part of the navigation: a full-width button under Search in the sidebar (computers and tablets), and a **Record** item in the middle of the phone's bottom bar. The dialog opens on the page body. No floating button is left. |
| 2 | The Flocks table on a tablet widened the whole page (to about 926 px on an 820 px screen). Cause: the screen-reader-only "Actions" heading of the new row-menu column is absolutely placed and escaped the table's scroll box. | `/batches`, tablet | **Fixed.** Table scroll boxes (`.ds-table-wrap`, `.table-scroll`, `.table-wrap`) contain absolutely placed content. |
| 3 | Trace printed "Reason: null · Notes: null" for details never recorded. **Already in `main`.** | `/trace` | **Fixed.** Details with no value are left out. |
| 4 | Data quality said "15 day(s) without a daily check in the last 14" and "0 of 30 flock-days" for two flocks. The window counted 15 days and started at the current time of day, so a check saved for the first day was never found. **Already in `main`.** | `/farm-data` | **Fixed.** Exactly 14 calendar days, from midnight. |
| 5 | Finances: three entry cards in a row with different heights and a fourth alone underneath. Breaks "cards in a row match in height; no half-empty last row". | `/finances`, computer | **Fixed.** One column, or two by two from 1,100 px, cards in a row stretched to the same height. |
| 6 | Inventory: "Receive stock" sat level with the Use-by field's label, not its box. | `/inventory`, computer | **Fixed** for every form: a lone button beside a field sits on the field's box row. |
| 7 | Daily check on a phone: an empty gap under Date (a panel that only shows once a flock is chosen still took three grid rows). | `/operations`, phone | **Fixed** for every form grid: empty wrappers take no space. |
| 8 | The overview's recorded totals were not found by the check: the "Farm data flow" chart is now inside the folded "Records at a glance" group. The figures themselves were right (21 broilers, 17 layers, 2 recorded losses, 5.0%). | `/` | Not a defect; the check opens the groups first ("Open all"). |
| 9 | Farm setup has no theme photograph. | `/farm-setup` | Intended: §49c moved it onto the design system's page header with numbered steps. The check no longer expects it there. |
| 10 | Farm data was captured while still "Checking your records…". | review script | The script now waits for data before each screenshot. |
| 11 | Daily farm round table on a tablet: flock names wrap one word a line. | `/`, tablet | Readable; left as it is, noted for the live check. |
| 12 | Feed dealer and Paid to (the supplier picker) sat about 5 px lower and taller than the box beside them. | `/finances`, computer | **Fixed.** The picker shares the form's label, box and hint rows. |
| 13 | The sidebar Record activity button came out outlined: the Search box style, and the poultry theme's `!important` version of it, overrode it. | sidebar | **Fixed.** Both leave the Record button alone; it is filled, as the main action. |
| 14 | The phone bar's Record icon circle was 24 px against the others' 20 px, so its label sat 2 px lower. | bottom bar | **Fixed.** Same size; every label on one line. |
| 15 | Inventory: Save location sat low and Record temperature high against the box beside them; Recent temperature history touched the button above it. | `/inventory`, computer | **Fixed.** |

Fixes 2–7 and 12–15 each have a test in `tests/visual-review-fixes.test.mjs`; fix 1 in `tests/layout-alignment.test.mjs`, `tests/screen-reader.test.mjs` and `tests/nav-config.test.mjs`.

## 6. Screenshot runs

| CI run | Commit | Result |
|---|---|---|
| 47426140345 | ddf2bfb | First run. After: 6 problems (overview totals not found, Farm setup photo), no overflow. Some pages captured while loading. |
| 47427386751 | b6131e4 | Script waits for data. After: 52 problems (floating button on about 50 screens, Flocks table overflow on a tablet). |
| 47429995716 | d4a2960 | After fixes 1–7: **no problems, no overflow, overview totals right at all three widths**; before and after jobs pass; 940 CI tests pass. Page review by eye then found 12–15. |
| 47432040598 | 8d7a511 | After fixes 12–15: no problems, no overflow, totals right; 942 CI tests pass. By eye: the supplier picker lines up; the sidebar button was still outlined (poultry theme), fixed in the next commit. |

## 7. What this does not cover yet

- The live site. AGENTS.md: browser checks happen on https://flockence.com after deployment, which needs the owner's approval. The CI screenshots are the pre-deployment evidence; the live check repeats the review with the farms' real records.
- Roles other than owner in screenshots (permissions are covered by tests, not by pictures).
- Widths of 320 px and 1920 px (the CI run uses 390, 820 and 1440).
- Every page pair side by side by eye: the automatic checks run on all of them; the pages looked at by eye were the overview (all three widths), Farm setup, Farm data, sign-in, Daily round, the phone menu, Flocks, Inventory and Finances.
