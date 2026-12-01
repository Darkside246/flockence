# Agent handoff — 1 December 2026

This note is for the next agent working on Flockence. It covers what was built between 28 November and 1 December 2026, which pull requests are open and in what order they merge, what still needs doing and why, and the traps that cost time. `AGENTS.md` and the README's **Live environment and working agreement** still govern how you work. GitHub is the source of truth; https://flockence.com is the live site.

## Deployment status

- **Nothing in this note has been deployed by an agent.** Merged to `main` in this period: #99 (1a), #101 (1b), #102 (1b screens). Everything else is open.
- The last confirmed service checkout is `/opt/flockence-release-9ed3991/app`. That is older than #99. Before saying anything is live, re-read `systemctl show flockence --no-pager -p WorkingDirectory` and `git -C <dir> rev-parse HEAD` on the VPS.
- Deploying `main` as it stands needs these SQL files applied first. Each is additive, and `ops/release/switch-release.sh` lists them:
  - `ops/postgres/add-record-integrity.sql` (1a)
  - `ops/postgres/add-ledger-gaps.sql` (1b)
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
| #105 | feature/agridata-1c → main | Data quality, census summary, publishing rules, Data Sharing Centre (off by default) | Census "Mixed" fix pushed 1 Dec |
| #106 | feature/housing-one-page → main | Houses & pens as one page at `/housing`; `/house` and `/pens` redirect | |
| #108 | feature/agridata-1d → main | Data catalogue, analysis area (`FlockDayFact`), Farm Performance Intelligence, Oriya insights endpoint | |
| #109 | fix/filter-count-contrast → main | Readable count on the selected filter tab | |
| #110 | feature/agridata-1e → feature/agridata-1d | Flock cycles, cost per kg, EPEF, early warnings, scheduled weather | Stacked |
| #111 | feature/ledger-defaults → feature/agridata-1e | The owner's four ledger decisions using industry defaults | Stacked |
| #112 | feature/heat-watch → main | Farm Vision heat watch: hot hours (e.g. 11:00–14:00) and a temperature trigger | |
| #113 | feature/agridata-polish → feature/ledger-defaults | Proper dialogs instead of `window.prompt` on Movements; restore cancelled records | Stacked |

#2–#18 are an old draft stack from October. They are superseded by what is on `main`. Leave them alone unless the owner asks.

**Merge order for the AgriData stack:** #105 → #108 → #110 → #111 → #113.

- Each stacked PR is based on the one before it. After merging a base, retarget the next PR to `main`; GitHub usually does this when the base branch is deleted.
- **#105 and #108 conflict in one place.** Each adds a line to `sql_files` in `ops/release/switch-release.sh` and to `docs/DEPLOY_RELEASE.md`. Resolve by keeping both lines, in milestone order:
  1. `add-data-sharing.sql`
  2. `add-analysis-area.sql`
  3. `add-ledger-defaults.sql`
- `docs/AGRIDATA_LEDGER.md` also gains a section in each milestone. Keep every section.

The UI PRs (#92–#97, #103, #106, #109, #112) are independent of each other and of the stack. They may touch shared CSS, so rebase each on `main` right before merging.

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

## Remaining work, and why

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

4. **Partner portal** (e.g. `connect.flockence.com`; the owner has not settled the name).
   - **Why:** partners need a sign-in to pull published figures.
   - Only the publishing rules and admin preview exist. There are no partner accounts or API keys yet.
5. **Verification against processor records.**
   - **Why:** this is the brief's credibility step. It matches farm slaughter records with processor tallies.
6. **Oriya side.**
   - **Why:** Oriya must call `/api/integrations/oriya/insights` and show it; the Oriya contract itself is unchanged.
   - Add an HTTP-level test for that endpoint too. Only the library is tested now.
7. **Show reserved birds in the UI.**
   - **Why:** reservations are counted (`reservedLiveBirds`), but no screen shows them yet.
8. **Send early warnings by email or WhatsApp.**
   - **Why:** they appear only on screen now. The alert email system (#76) is the natural home.
9. **Replace the remaining `window.prompt` uses** in feed settings and Vision findings with `useAsk`. **Why:** consistency and accessibility.

**Separate tracks**

10. **Bird counter GPU training.**
    - **Why:** Flockence's own detector replaces the Roboflow workflow (#90).
    - Blocked on DigitalOcean GPU availability. The RTX 4000 Ada was only in TOR1, which was full.
    - The steps are in `docs/BIRD_COUNTER_TRAINING.md` (#91).
11. **Flockence Lite.** A lower-tier offer inspired by a Coopah review. It must not change Flockence itself. Not started.

**Before external sharing**

12. **Gates before turning on external sharing.**
    - **Why:** these are trust and legal requirements, not code:
      - a legal review of consent and data use
      - a written methodology
      - a Ministry/BARMIS pilot
      - 15–20 participating farms
      - verifying the OECD claim in the brief before it is quoted

## Traps that cost time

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

**Editing**

- **Don't write source through Python or heredocs when it contains backslashes.** A `\b` in a regex became a literal backspace byte (#105) and silently broke the census test. Use the Edit tool for such lines, and check with `cat -A`.

**Git and safety**

- **Commits:** use `git -c user.name=Claude -c user.email=noreply@anthropic.com commit`, with the trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. PR bodies end with the Claude Code line.
- **Never** enter passwords, keys or tokens for the owner, deploy, or run production SQL without the owner. Keep farm data and secrets out of the repo and chat.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
