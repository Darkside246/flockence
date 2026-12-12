# Agent handoff — 1 December 2026 (updated again that evening)

This note is for the next agent working on Flockence. It covers what was built between 28 November and 1 December 2026, which pull requests are open and in what order they merge, what still needs doing and why, and the traps that cost time. `AGENTS.md` and the README's **Live environment and working agreement** still govern how you work. GitHub is the source of truth; https://flockence.com is the live site.

## Deployment status

- **Deployed 2 December 2026: `bf1cec6`** (main after #95, #97, #112, #123–#126), via `80f6f6e` and `473559e`. Live checkout `/opt/flockence-release-bf1cec6/app`; backup `/var/backups/flockence-before-bf1cec6-20261202T052344Z.dump`; farm row security carried over and re-applied. Live now: thermometer accounts (brand drop-down, Read now, readings just before each camera picture), Sensors and pens with temperature limits that check the pen's camera and record a Blink clip, dashboard Pen sensors card, farm map pin, heat watch, faster live view with one relay retry.
- **Camera service (`flockence-blink.service`) updated to `bf1cec6`** by copying every `services/blink/*.py` into `/opt/flockence-blink.nnI4vR/services/blink` (backups in `../backup-473559e`, `../backup-bf1cec6`). Copying `app.py` alone broke it once (`ModuleNotFoundError: video_sample`); follow `docs/CAMERA_VISION.md`. The Blink record-clip command and Govee/SensorPush accounts are not yet confirmed with real hardware.
- **Deployed 1 December 2026 (owner-run, agent-guided): `3a25e8b`** (main after #119–#122). Live checkout `/opt/flockence-release-3a25e8b/app`; backup taken first: `/var/backups/flockence-before-3a25e8b-20261201T153720Z.dump`. The previous live release was `9a7e12c` from the unmerged branch `fix/oriya-flockence-existing-farm-2026-11-29`; #122 carried it into main so nothing was lost. `AGRIDATA_ENABLED` is not set, so the Studio and partner features are off.
- **Farm row security is ON (1 Dec 2026).** Restricted login `flockence_tenant` (no superuser/BYPASSRLS/memberships), rules from `farm-tenant-access.sql`, and `FARM_RLS_DATABASE_URL` in the release `.env` (password generated on the server; nobody holds it). Verified: as tenant with one farm set, 1 of 3 flocks visible and 0 of the other farms'; a flock was created and deleted through the site with no errors; `pg_stat_activity` shows `flockence_tenant` connections. `switch-release.sh` re-applies the rules on every release because the variable is set. Undo: delete that line from the live release `.env` and restart. To set a new password, use `ALTER ROLE ... PASSWORD :'pw'` fed through stdin (psql `-c` does not interpolate variables, which caused a brief 500 during setup), and test the login before restarting.
- **Database name is `flockence_staging` but it is the live database.**
- **Nothing in this note has been deployed by an agent.** Merged to `main` in this period: #99 (1a), #101 (1b), #102 (1b screens), #105 (1c), #108 (1d), #110 (1e), #111 (ledger decisions), #113 (polish), #116 (reserved birds), #117 (dialogs). Everything else is open.
- The last confirmed service checkout is `/opt/flockence-release-9ed3991/app`. That is older than #99. Before saying anything is live, re-read `systemctl show flockence --no-pager -p WorkingDirectory` and `git -C <dir> rev-parse HEAD` on the VPS.
- Deploying `main` as it stands needs these SQL files applied first. Each is additive, and `ops/release/switch-release.sh` lists them:
  - `ops/postgres/add-record-integrity.sql` (1a)
  - `ops/postgres/add-ledger-gaps.sql` (1b)
  - `ops/postgres/add-data-sharing.sql` (1c)
  - `ops/postgres/add-analysis-area.sql` (1d)
  - `ops/postgres/add-ledger-defaults.sql` (ledger decisions)
  - With #120: `ops/postgres/add-official-and-partners.sql`
  - With #121: `ops/postgres/add-partner-onboarding.sql` (last in the list)
  - `farm-runtime-rls.sql`, re-applied: the Oriya role now reads `BirdMovement`.
- Deploys and production SQL are the owner's call. Do not run them without the owner.

## Open pull requests and merge order

| PR | Branch → base | What it is | Notes |
|---|---|---|---|
| #91 | docs/handoff-2026-11-30 → main | Bird counter training guide (`docs/BIRD_COUNTER_TRAINING.md`) | Docs only |
| #92 | feature/team-remove-member → main | Remove a team member, one aligned members/invitations list | |
| #93 | feature/operating-loop-one-line → main | Dashboard operating loop on one line | |
| #94 | feature/dashboard-camera-choice → main | Choose which cameras show on the dashboard (in camera settings) | Test list fixed 1 Dec (`dashboard_*` keys) |
| #95 | feature/weather-map-pin → main | Drop a pin on a Leaflet map instead of typing coordinates | |
| #96 | feature/captcha-neat → main | Wide, themed reCAPTCHA box | |
| #97 | feature/sensor-accounts → main | Govee (API key) and SensorPush (email + password, gateway cloud API) in Settings → Devices | Not tested against real accounts |
| #98 | docs/agridata-exchange-brief → main | AgriData Exchange pressure test and refined brief | Docs only |
| #103 | fix/health-action-gap → main | Gap between buttons in every `.actions` row | |
| #106 | feature/housing-one-page → main | Houses & pens as one page at `/housing`; `/house` and `/pens` redirect | |
| #109 | fix/filter-count-contrast → main | Readable count on the selected filter tab | |
| #112 | feature/heat-watch → main | Farm Vision heat watch: hot hours (e.g. 11:00–14:00) and a temperature trigger | |
| #114 | docs/agent-handoff-2026-12 → main | This note | Docs only |
| #115 | feature/early-warning-alerts → main | Early warnings by email, and an Oriya endpoint for WhatsApp (Operator Mode) | Cache-header test fixed 1 Dec; Oriya side not built |
| #116 | feature/reserved-birds → main | Reserved birds on the flock list and in Finances; flock list counts every movement | Stacked |
| #117 | feature/no-more-prompts → main | All browser `prompt`/`confirm` pop-ups replaced by themed dialogs | Stacked |
| #119 | feature/premium-agridata-studio → main | AgriData Intelligence Studio (`/studio`): black and light themes, real parish map, exports, reports | Up to date with main |
| #120 | feature/studio-official-partners → feature/premium-agridata-studio | Official statistics imports (CSV and BSS .xlsx) and partner sign-in for farm accounts (new tables) | Stacked on #119; needs its SQL |
| #121 | feature/studio-partner-onboarding → feature/studio-official-partners | Partner accounts with no farm (emailed links, verified domains) and shared dashboards (new tables) | Stacked on #120; needs its SQL |

#2–#18 are an old draft stack from October. They are superseded by what is on `main`. Leave them alone unless the owner asks.

**What's left to merge** (all based on `main` now):

- **#116 and #117:** passed CI. They're waiting for the owner's go-ahead; an agent merge was blocked because the earlier approval covered only #105–#113.
- **#115:** re-running CI after the test fix.
- **#119, then #120:** merge in that order.
- **UI PRs** (#92–#97, #103, #106, #109, #112): main was merged into each on 1 Dec (with conflicts resolved in #97 and #106), so each is ready to merge on its own.

The UI PRs are independent of each other. If main moves again before they merge, bring each up to date first, because they share CSS.

## What was built (AgriData milestones)

The plan is in `docs/AGRIDATA_EXCHANGE_BRIEF.md` (#98). The data dictionary and every decision are in `docs/AGRIDATA_LEDGER.md`.

### 1a: cancelling records (merged)

- A cancelled record moves whole into `VoidedRecord`, with who, why and when. Code: `lib/record-void.ts`, `app/api/records/void`.
- Slaughter cancel reverses the meat stock, and is refused if that meat has already been used.

### 1b: ledger gaps (merged)

- **Bird movements:** live sales, household use, splits/merges (lineage), farm-to-farm transfers (with dead on arrival and returns), and feed stock counts.
- **One mapping for all bird events:** `toBirdEvents` / `flockBirdEvents` in `lib/flock-ledger.ts`. Oriya, the dashboard, performance, feed-ledger and flock-insights all use it now. Before, several of them ignored movements.
- **Screens:** a Movements page, live-bird and household cards in Finances, slaughter outcomes, and Recent records with Cancel.

### 1c (#105): data quality and sharing

- **Data quality and census:**
  - A data-quality report.
  - A census summary in the shape of the national agriculture census.
- **Sharing rules:** consent-based sharing programmes with publishing rules:
  - at least 5 farms
  - no farm above 60%
  - a 90-day delay
  - a methodology version
- **Where it shows:** a farm-facing Data Sharing Centre (`/farm-data`) and a platform admin view.
- **Off by default:**
  - `AGRIDATA_ENABLED` switches the screens on.
  - `AGRIDATA_EXTERNAL_SHARING` allows external sharing.

### 1d (#108): analysis

- **Catalogue:** `lib/catalogue.mjs`, with metrics at four levels: FACT, CALCULATED, STATISTICAL and FORECAST.
- **Analysis area:** `FlockDayFact`, one row per flock per day, built by `lib/analytics.ts`:
  - finished flocks are built once
  - active flocks every 6 hours
  - a 730-day window
- **Screens and endpoint:**
  - Farm Performance Intelligence
  - `GET /api/integrations/oriya/insights`, signed like the other Oriya endpoints.

### 1e (#110): flock economics

- **Flock cycles:** farm-wide costs shared to flocks cent-exactly, using bird-days.
- **Cost per kg:** cash cost and full cost, each per kg.
- **Comparisons:** EPEF, and comparison with past cycles.
- **Early warnings:** water drop, rising deaths, feed drop, and hot weather with deaths. They are judged on the latest day with records.
- **Weather:** fetched on the vision-rounds timer.

### Decisions (#111)

The four decisions follow industry defaults; `docs/AGRIDATA_LEDGER.md` § Decisions has the details.

- **Receipt rule:** the receiving farm counts what arrived. Dead on arrival goes on the sender's loss.
- **Reserved birds:** an order reserves live birds; birds leave the flock at collection.
- **Lineage:** a lineage can be reversed only while nothing has happened to the new flock.
- **Costs:** costs follow birds in proportion when flocks split or transfer.

### Heat watch (#112)

- Checks run more often in set hours, during a temperature trigger, or both.
- Only the temperature trigger overrides quiet hours.
- The focus text is written by the server, separate from the farmer's untrusted note.

### Polish (#113)

- A reusable `useAsk` dialog (`components/ask-dialog.tsx`).
- A Cancelled view with Restore. Losses and feed can be restored; slaughters and splits must be entered again.

### Early warnings by email and WhatsApp (#115)

- **Email:** the farm alert emails include 1e's early warnings about today or yesterday (`farmWarnings` in `lib/flock-cycle.ts`, `warningItems` in `lib/farm-alert-rules.mjs`), with the existing email rules.
- **WhatsApp:** Flockence doesn't send WhatsApp; Oriya does, from its Operator Mode session. `POST /api/integrations/oriya/warnings` returns only new warnings, with stable ids and ready message text. The contract is in `docs/ORIYA_OPERATOR_PENS.md`.
- **Tests:** HTTP tests for both Oriya endpoints (insights and warnings) are in `tests/camera-workers.http.mjs`.

### Reserved birds and dialogs (#116, #117)

- **#116:** the flock list shows "N reserved · M free to sell"; Finances pickers show live and reserved birds. Also fixes `GET /api/batches`, which ignored bird movements.
- **#117:** `askBox`/`confirmBox`/`useConfirm` in `components/ask-dialog.tsx`; all 13 remaining browser pop-ups replaced. `public/offline.js` keeps its own native confirm (the offline browser test relies on it).

### AgriData Intelligence Studio (#119, #120)

The partner portal (item 5), built to the owner's Studio brief and Issue #118. Full notes: `docs/AGRIDATA_STUDIO.md`.

- **Pages and themes:** `/studio` has Overview, Data Explorer, My Dashboards and the Builder, five topic pages, the catalogue, governance and help.
  - **Themes:** black and light (the owner chose no green) and a high-contrast mode. Tokens are scoped to `.studio`.
  - **Inherited styles:** the farm themes' `!important` heading and form colours are overridden inside the Studio.
- **Engine:** `lib/studio-rules.mjs`. Every figure goes through 1c's publishing rules, plus complementary suppression; the browser sends a checked query, never SQL.
- **Server and audit:** `lib/studio.ts`. Real queries are logged to `PartnerAccessLog`.
- **Parish map:** real boundaries from geoBoundaries BRB ADM1 (CC BY 2.5, credited), in `lib/barbados-parishes.ts`. They're approximate; Lands and Surveys' own file needs their licence.
- **Exports:** `lib/studio-export.mjs` and `lib/xlsx-writer.mjs`, with no dependencies.
  - Formats: tidy CSV in the OECD/Eurostat style, using SDMX status codes, ISO 8601 periods and ISO 3166-2:BB parish codes; an Excel workbook (Read me, Data, Tables, Definitions, Code lists); and JSON.
  - Where: an export menu on every card and on every page, plus `/studio/report`, an A4 printable report that can be saved as PDF.
- **Cross-filtering:** a parish selected on a map or parish bar chart filters the page, on the Overview, topic pages and dashboards.
- **Without or with AI:** the Studio works fully without AI. `STUDIO_AI=on` lets AI fill in the query controls from a question; it never sees figures.
- **#120, official statistics:** CSV imports from the Statistical Service, FAOSTAT or WITS, all-or-nothing, each keeping its source and licence. Shown at `/studio/official` labelled OFFICIAL.
- **#120, partner sign-in:** a steward links an existing account to a partner organisation; that partner sees only its own active programmes.
- **#120, Statistical Service workbooks:** the Official Statistics page reads a BSS monthly trade `.xlsx` (stats.gov.bb, "Trade Statistics", monthly files Jan 2014 to Oct 2021; later months are PDF only) in the browser and turns it into the CSV template. It takes Table 1 (SITC sections), Table 3 (partners and groups) and Main Imports 1 (each main partner's leading SITC groups, including maize 044, feed 081 and soya 222). It was checked against the real Oct 2021 file: 132 figures, total imports $315.5m, matching the Service's own review. The file is not committed; the owner approved that one download, and it sits outside the repo at `D:/Flockence/_bss-download`. Poultry meat itself (SITC 012 / HS 0207) is not reliably in these files, because only each partner's leading groups are listed.
- **#121, partner accounts:** people with no farm sign in at `/partners` with a one-time emailed link (no passwords). Two ways in: a steward invites them, or their organisation's work domain is proven with a DNS TXT record and a steward approves each join request. This is a separate identity and cookie from farm accounts. The security model and the legal steps before real figures are shared are in `docs/PARTNER_SECURITY.md`. Saved dashboards moved to a `StudioDashboard` table and can be shared read-only with an organisation.
- **Tests:** unit tests (`studio-rules`, `studio-export`, `official-stats-rules`) and database tests (`studio.db`, `official-partners.db`, in both CI modes). CI screenshots run in the screenshot job: `tests/studio-visual.mjs` covers 7 viewports and both themes, on `feature/premium-*` branches only. Download the `themes-after` artifact and extract only `studio/`; the C: drive was nearly full on 1 Dec.

## Remaining work, and why

> **Update, 8 December 2026:** the data inventory (#180), projection engine design (#181) and farmer setup guide (#183) are draft PRs. Their done and pending lists are in [FLOCKENCE_HANDOFF.md, "Data foundation, projection engine and setup guide"](FLOCKENCE_HANDOFF.md#data-foundation-projection-engine-and-setup-guide-december-8-2026).

**Before anything goes live**

1. **Merge and deploy, owner-led.**
   - **Why:** none of 1c–1e, the heat watch or the UI fixes reach farmers until they are merged and released.
   - Apply the SQL listed in `switch-release.sh`, then set environment variables as wanted:
     - `AGRIDATA_ENABLED`
     - `AGRIDATA_EXTERNAL_SHARING`: leave it off until the legal gates below are met.
     - `PARTNER_PORTAL_HOST`
     - `WEATHER_API_KEY`: needed for scheduled weather and the outside-temperature heat trigger.
2. **Check CI is green on every PR above before merging.** CI is the only database test harness. There is no local Postgres for agents, and you must not ask for its password.
3. **Test Govee and SensorPush with real accounts (#97).**
   - **Why:** both were built from the public API docs only.
   - SensorPush HT.w needs the G1 WiFi gateway for cloud data.

**Next features**

4. **Studio follow-ups (#119, #120).**
   - Partner self-sign-up and shared dashboards: **done in #121.** Possible next step: let an organisation's own admin approve their colleagues (today a steward does), and single sign-on only if a ministry asks.
   - **Survey-accurate parish boundaries.** **Why:** the current outlines are approximate. They need Lands and Surveys' licence.
   - Statistical Service Excel import: **done in #120** for the monthly trade workbooks. Next: paste the Service's terms of use as the licence when importing. Poultry-meat lines would need the Service's detailed HS tables, by request.
   - **A server-side PDF** (today the PDF comes from the browser's print), and **turning on `STUDIO_AI`** (the owner's call).
5. **Host name for the partner portal** (`PARTNER_PORTAL_HOST`, for example `connect.flockence.com`). The owner hasn't decided.
6. **Verification against processor records.** **Parked by the owner on 1 Dec** (processors may not want it yet).
   - **Why it matters later:** this is the brief's credibility step. It matches farm slaughter records with processor tallies.
7. **Oriya side.**
   - **Why:** Oriya must call `/api/integrations/oriya/insights` and the new `/api/integrations/oriya/warnings` (#115).
   - Oriya also needs a `/warnings` Operator Mode command, and optionally a regular check that sends new warnings on WhatsApp.
   - Both endpoints now have HTTP tests in `tests/camera-workers.http.mjs`.

**Separate tracks**

8. **Bird counter GPU training.**
    - **Why:** Flockence's own detector replaces the Roboflow workflow (#90).
    - Blocked on DigitalOcean GPU availability. The RTX 4000 Ada was only in TOR1, which was full.
    - The steps are in `docs/BIRD_COUNTER_TRAINING.md` (#91).
9. **Flockence Lite.** A lower-tier offer inspired by a Coopah review. It must not change Flockence itself. Not started.

**Before external sharing**

10. **Gates before turning on external sharing.**
    - **Why:** these are trust and legal requirements, not code:
      - a legal review of consent and data use
      - a written methodology
      - a Ministry/BARMIS pilot
      - 15–20 participating farms
      - verifying the OECD claim in the brief before it is quoted

## Traps that cost time

**Writing code from scripts**

- **Never write regex source through Python or shell strings.** `\b` became a literal backspace byte three times this session (#105's census bug twice, and the Studio's question matcher). Use the file Write/Edit tools for any code with backslashes, and check with `grep -c $'\x08'`.
- **Stacked branches don't share later features.** `components/ask-dialog.tsx` (#113, #117) isn't on `feature/agridata-1d`, so #119 uses inline rename and confirm instead. Check what the base branch has before importing.

**Database and farm isolation**

- **Register every new table in `lib/farm-scope.ts`:** `FARM_MODELS`, `CHILD_MODELS` or `GLOBAL_MODELS`, plus `FOREIGN_KEYS`. Also add it to `ops/postgres/farm-rls.sql`. Without this, queries fail with 503 `UNKNOWN_TABLE`.
- **Strict tenant mode** (`FARM_RLS_DATABASE_URL`, which CI also runs):
  - No nested `prisma.$transaction`.
  - No `runUnscoped` inside a farm transaction (`FARM_TRANSACTION_SCOPE_MISMATCH`).
  - No reading another farm inside a transaction. Transfers use a unique `(reference, role)` slot claim for this reason.
- **Oriya's role** (`flockence_oriya_reader`) sees only the tables in its profile (`lib/farm-database.ts`) and the columns granted in `ops/postgres/farm-runtime-rls.sql`. If Oriya-facing code reads a new table, add it to both.

**Tests and CI**

- **Database tests run with Node type stripping.** TypeScript constructor parameter properties (`constructor(public code)`) break them. Assign fields instead.
- **Database tests run twice in CI:** once in "Farm isolation and transaction checks" and once with the restricted roles. A new `*.db.mjs` must pass in both.
- **When a schema field becomes required,** update every test that creates that row. For example, `WeatherSnapshot` needs `heatAdvice` and `forecastJson`.
- **Prisma checks:** `npx` is blocked here. Use `npm run -s typecheck`, and run `node_modules/.bin/prisma validate` with a dummy `DATABASE_URL`.

**Git and safety**

- **Commits:** use `git -c user.name=Claude -c user.email=noreply@anthropic.com commit`, with the trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. PR bodies end with the Claude Code line.
- **Never** enter passwords, keys or tokens for the owner, deploy, or run production SQL without the owner. Keep farm data and secrets out of the repo and chat.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
