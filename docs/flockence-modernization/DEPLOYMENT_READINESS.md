# Deployment readiness assessment (Phase 14, directive §79)

2026-12-04. Covers **PR #174** (branch `modernization/s51a-hero-actions-split-auth`), the single merge that brings all the modernization work into `main`. Read this with ROLLBACK.md and REGRESSION_2026-12-04.md.

## Verdict

**Ready for the owner to decide on merging and deploying, with the checks in section 5 done on flockence.com straight after the deploy.**

- Everything that can be verified before a deploy has been.
- The parts that can only be verified on the live site are listed, not claimed.
- Nothing in the release changes the database, so it can be undone by switching back to the previous release (ROLLBACK.md).

Nothing has been merged or deployed. Merging and deploying need the owner's explicit approval (D-01, directive §78 items 2–3); the owner runs the server commands.

## 1. What was verified before deployment

| Check | Evidence | Result |
|---|---|---|
| Unit, database, gateway and browser tests | GitHub Actions run 47463561723 on commit 6ff9e78 (after the Phase 14 commits; run 47433501457 on 1e2fb88 gave the same counts) | **944 tests: 943 pass, 0 fail, 1 skipped.** The skipped test is the raw-SQL farm-isolation check: it runs only when the restricted database roles are set, and it passes in the same run's restricted-roles step. |
| Type check with the real Prisma client | the same run | pass |
| Production build (`next build`) | the same run | pass |
| Prisma schema validation, disposable database push | the same run | pass |
| Routes, API methods and permission checks against `main` | REGRESSION_2026-12-04.md §1 | `main` 209 routes, branch 218. None removed. No method or permission check dropped. The 9 added routes are signed-in and farm-scoped. |
| Mandatory acceptance scenarios §62–§75 | REGRESSION_2026-12-04.md §2 | Each has a test, and all pass |
| Feature parity (no capability lost) | FEATURE_PARITY.md, `tests/feature-parity.test.mjs` | pass |
| Before-and-after screenshots at 1440, 820 and 390 px | CI job "Theme visual review" (artifacts `themes-before`, `themes-after`); REGRESSION_2026-12-04.md §4–§6 | No overflow, no covered content, overview totals right at all three widths |
| Text contrast in all eight themes | `tests/theme-contrast.test.mjs` | pass |
| Mathematical accuracy of the formulas | FORMULA_REGISTRY.md, `tests/formula-registry.test.mjs` | pass |
| Database changes | `git diff main...` on `prisma/` and `ops/postgres/` | **none** |
| New dependencies | `package.json`, `package-lock.json` | **none** |
| New settings | `.env.example` | one, optional: `QUICK_LOG_AI` (leave empty: rules only, no paid model calls) |
| Lint | — | **Not possible: the project has no linter configured** (KI-18). Adding one needs the owner's OK. |

## 2. What changes on the server

- **Code only.** 311 files change (CHANGED_FILES_2026-12-04.md). New API routes: `day-records`, `environment-readings`, `finance-overview`, `layers/[id]`, `overview/trends`, `performance/charts`, `planning/layers` and `quick-log`; new page `layers/[id]`. Every one checks the signed-in user, reads or writes only that farm's records, and sends `Cache-Control: private, no-store`.
- **Business-rule changes, each with an owner decision:**
  - D-14: feed in the houses stays farm stock until eaten.
  - D-15: heat-stress guidance for open-sided houses.
  - D-16: bell drinkers stay at 90 birds each.
  - D-17: egg live hens come from the flock records.
  - D-18: the daily check adds feed and never overwrites it.
  - D-19: eggs per hen housed.
  - D-20: forecast methods stay as they are until the backtests run on real data.

  See DECISIONS.md, and FORMULA_REGISTRY.md for the formulas.
- **Stored data:** existing tables only. One new farm setting, `LAYER_PLANNING_V1`. No existing record is changed or deleted by the release (ROLLBACK.md §3).
- **No new external services.** Quick log's model call stays off unless `QUICK_LOG_AI` is set.

## 3. Before the deploy (owner)

1. Approve and merge #174 into `main`. The individual PRs #136–#173 can then be closed.
2. Choose the commit to deploy: the merge commit on `main`.
3. Follow docs/DEPLOY_RELEASE.md, as `flockadmin` on the VPS:
   1. re-read `systemctl show flockence --no-pager -p User -p Group -p WorkingDirectory -p ExecStart`;
   2. clone the merge commit into a new release directory;
   3. run `switch-release.sh --check` and read its output;
   4. then run `switch-release.sh`.
   - The script backs up the database (`pg_dump`, verified with `pg_restore --list`) and re-applies the existing additive SQL, which is safe to run twice. **No new SQL is part of this release.**
   - The `--check` line "New tables already present: N of 6" shows which of those additive tables the live database already has. The script adds only what is missing.
4. Keep the previous release directory until section 5 is done.

## 4. Risks and how they are handled

| Risk | Likelihood | Handling |
|---|---|---|
| A page looks wrong with real farm data that the test farms do not have (long names, many flocks, empty farms) | Medium | The section 5 checks. Rollback is an app switch (ROLLBACK.md §2B). |
| Build on the VPS runs out of memory or disk | Low | The script builds with one worker and checks free disk space (about 1.5 GB) first. If the build fails, the live site keeps running. |
| A farm's records do not add up and a figure now shows "Not known" instead of a number | Expected, by design | This is the "unavailable is never zero" rule. Farm data → Data quality names the records to fix. |
| Feed forecasts understate broiler feed need (synthetic backtest: about 28–40%) | Known | Method unchanged until the real-data run (D-20). Run `node scripts/backtest-feed.mjs` and `node scripts/backtest-growth.mjs` on the server (read-only), then the owner chooses. |
| Daily check now adds feed rather than replacing it, so a farm used to correcting by re-entering may double a day's feed | Low | The same-day records notice shows what is already recorded. Corrections go through the record's cancel and replace, as for every record. |

## 5. Checks on flockence.com straight after the deploy

Do these with the farm's real records, as the owner unless a role is named, on a phone (about 390 px) and a computer. Each is a "still to check" item in PROGRESS_LOG.md.

- **Sign-in:** on a phone and a computer, with a password manager; a wrong password shows an announced message; free sign-up and team invitation pages; the platform console as a platform administrator.
- **Overview:** figures against Flocks, Feed and Finances for the same farm; trend lines against Performance's charts; sections open and close and stay as left.
- **Daily operations:** a daily check in its sections, with a dead-bird count and feed in bags; a double tap on Record mortality saves one record.
- **Flocks & housing:** Active and Past lists; a flock's details; Houses & pens occupancy against the flocks' live birds; the capacity check.
- **Production:**
  - the three egg pages: a collection's live hens match the flock on that date;
  - a layer flock's own page against Planning and Layer performance;
  - Farm operations (harvest, by-products, transport).
- **Health:** Health and Farm Vision; a flock under withdrawal shows the right clear date in Withdrawal checks.
- **Inventory, Suppliers, Movements, Finances and Reports:** on a phone; this month's financial overview against what the farm knows it sold and spent.
- **Monitoring:** Cameras and Devices status against what the cameras, Home Assistant and the SwitchBot app show.
- **Intelligence:** the six intelligence pages, as an owner and as a worker (the worker must not see the farm-data links).
- **Settings:** as an owner and as a farm hand; Farm setup as the owner (all five steps), a manager and a farm hand; an unknown address shows the not-found page.
- **Farm data:** Data quality's findings against the farm's records.
- **Tables:** sorting on Flocks, Inventory, Reports and Suppliers; the More menu near the bottom of a page, with a keyboard.
- **Accessibility:** a real screen reader on sign-in, a daily check and the overview. Then the planned heading-level change, h3 to h2 (needs a visual check).
- **Server (read-only):** run the two backtest scripts and record the results in DECISIONS.md (D-20).

Then record the deployed revision and the backup path in docs/FLOCKENCE_HANDOFF.md, and mark each item above in PROGRESS_LOG.md.

## 6. Not covered, and why

- **The live site itself.** AGENTS.md: browser checks happen on flockence.com, after a deploy the owner approves.
- **Roles other than owner in screenshots.** Permissions are covered by tests, not pictures.
- **Lint.** No linter is configured (KI-18).
- **Real-data forecast accuracy.** Waiting for the server run (D-20).
- **Cobb and Hy-Line reference values.** Not checked; each guide needs the owner's OK to download (REFERENCE_VALUES.md).
- **The Ross hot-climate rule "no live weight above 3 kg without environmental control".** Needs an owner decision on which housing mode counts as "no control".
- **Baseline screenshots of a signed-in test farm on flockence.com** (KI-08).
