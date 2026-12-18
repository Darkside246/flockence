# 01 Repository map

Baseline `main` at `7389e79` (17 December 2026). Counts were taken from the checkout with `find`/`grep` on that commit
(**Verified**). Paths are relative to the repository root.

## 1. Size at a glance

| Part | Count | Where |
|---|---|---|
| Pages (Next.js App Router `page.tsx`) | 55 | `app/**/page.tsx` |
| API routes (`route.ts`) | 172, of which 114 accept writes | `app/api/**/route.ts` |
| Shared React components | 108 `.tsx` | `components/` |
| Library modules (rules, data access, integrations) | 324 files | `lib/` |
| Database models / enums | 75 / 21 | `prisma/schema.prisma` |
| Additive SQL for production | one file per change | `ops/postgres/*.sql`, applied by `ops/release/switch-release.sh` |
| Tests | 162 files (unit `*.test.mjs`, database `*.db.mjs`, browser `theme-visual.mjs`) | `tests/` |
| Stylesheets | 22 files, 4,488 lines | `app/**/*.css`, `components/**/*.css` |
| Python services | Bird counter (RF-DETR, CPU), Blink bridge | `services/detector`, `services/blink` |
| Operations | systemd units, release script, camera tooling, SQL | `ops/` |
| Scripts | backtests, seeding, Oriya push, training, imports | `scripts/` |

Runtime dependencies are deliberately few (`package.json`): Next 16.4, React 19.3, Prisma 6.19, Zod 4.6, hls.js,
Leaflet, the Anthropic SDK and three self-hosted font packages. There is no UI kit, no state library and no chart
library; charts are hand-built SVG (`components/charts.tsx`, `components/performance-charts.tsx`).

## 2. Layers and how a request flows

```
Browser (app/**/page.tsx, components/*)            phone / tablet / desktop, PWA shell public/sw.js
   │  fetch("/api/...")  or postEvent() (lib/submission-key.ts: retry key kept until the save succeeds)
   ▼
API route (app/api/**/route.ts)
   │  1. who: currentUserOrResponse / currentUserOrRoleResponse (lib/current-user.ts, session cookie)
   │         or a signed integration (Oriya, AURA, camera/device gateways, thermometers, internal token)
   │  2. which farm: AsyncLocalStorage farm scope (lib/farm-scope.ts), every query filtered by farmId
   │  3. pen access for restricted staff (lib/pen-access.ts)
   │  4. validation (zod or hand-written), retry key (lib/submission.ts), flock lock (lib/poultry-lock.ts)
   ▼
Rules (pure, tested without a database)             lib/*-rules.mjs, lib/*-metrics.mjs, lib/farm-engine.mjs
Ledgers (authoritative read models)                 lib/flock-ledger.ts, lib/feed-ledger.ts, lib/inventory-ledger.ts
   ▼
Prisma client with farm guard (lib/prisma.ts)       adds farmId and who/how columns on create
   ▼
PostgreSQL, with farm row security (ops/postgres/farm-rls.sql) when FARM_RLS_DATABASE_URL is set (it is, on the VPS)
```

## 3. Functional areas (user-facing), with their main files

| Area | Pages | Main components | API | Library |
|---|---|---|---|---|
| Overview (dashboard) | `/` (`app/page.tsx`, 218 lines) | `dashboard-hero`, `farm-briefing`, `production-panels`, `flock-timeline`, `task-panel`, `env-widgets`, `camera-wall`, `sensor-board`, `collapsible-section` | `dashboard`, `overview`, `farm-briefing`, `action-queue`, `dashboard-choices`, `daily-round` | `overview-layout.mjs` (tiers), `operations.ts`, `farm-briefing.ts`, `overview-trends.mjs` |
| Daily operations | `/operations` | `daily-flock-check-form`, `feed-used`, `flock-numbers`, `slaughter-form`, `processing-pack`, `manure-panel`, `food-safety-checklist`, `recent-records`, `broiler-operations`, `record-activity` (global panel) | `daily-flock-check`, `mortality`, `feed-usage`, `weights`, `slaughter`, `processing`, `transport-events`, `manure`, `quick-log`, `day-records`, `records` | `flock-ledger.ts`, `feed-ledger.ts`, `record-revision-rules.mjs`, `submission*.ts` |
| Flocks & housing | `/batches`, `/housing`, `/movements`, (`/pens`, `/house` redirect) | `flock-detail`, `flock-edit-dialog`, `house-plan`, `heat-forecast`, `team-pen-access` | `batches`, `pens`, `pen-config`, `bird-movements`, `flock-lineage`, `farm-transfers`, `lifecycle`, `flock-cycles`, `flock-insights`, `heat-forecast` | `flock-ledger.ts`, `occupancy`, `housing`, `heat-*` |
| Production (layers, planning, trace) | `/layers`, `/layers/[id]`, `/layers/packing`, `/planning`, `/trace` | `layer-ops-nav`, `layer-planning`, `intelligence-operations` | `egg-collections`, `egg-packs`, `layer-stage`, `layers/*`, `planning`, `plans`, `trace` | `layer-metrics.mjs`, `layer-planning.mjs`, `egg-*` |
| Health & biosecurity | `/health`, `/health/tests`, `/health/treatments`, `/inspections` | `health/case-board`, `health/record-actions`, `health/health-operations` | `health/*`, `withdrawal-status`, `offline/inspections` | `health-*`, `treatment*`, `withdrawal` |
| Inventory & supplies | `/inventory`, `/suppliers` | `inventory-operations`, `supplier-picker`, `feed-type-picker` | `inventory`, `inventory-movements`, `products`, `storage-*`, `feed-*`, `procurement`, `suppliers` | `inventory-ledger.ts`, `feed-ledger.ts`, `feed-catalogue.ts` |
| Business & finances | `/finances` | `financial-overview`, `business-operations` | `finance-overview`, `expenses`, `recurring-expenses`, `sales`, `orders`, `customers`, `household`, `transport`, `feed` | `finance-overview.mjs`, `finance-overview-data.ts`, `economics` |
| Intelligence & reports | `/performance`, `/layers/performance`, `/reports`, `/farm-data` | `performance-charts`, `farm-performance-intel`, `flock-cycles`, `climate-history`, `intelligence-operations` | `performance`, `farm-performance`, `reports`, `export`, `data-quality`, `census-summary`, `climate-history`, `scenarios` | `formula-registry.mjs`, `forecast-backtest.mjs`, `poultry-metrics.mjs`, `data-quality-rules.mjs` |
| Farm monitoring | `/vision`, `/vision/reports`, `/cameras`, `/devices` | `vision-*` (8), `camera-*`, `wyze-live-view`, `blink-settings`, `monitoring-operations`, `sensor-*` | `vision/*` (21), `cameras/*`, `camera-gateway/*`, `device-gateways/*`, `thermometers/*`, `environment-readings`, `sensor-*` | `vision-*` (34 files), `camera-*`, `detector`, `wyze`, `blink`, `switchbot` |
| Settings & administration | `/settings`, `/settings/plan`, `/team`, `/account`, `/guide`, `/farm-setup` | `settings-*`, `dashboard-settings`, `sensor-accounts`, `thermometer-import`, `farm-deletion-card`, `account-*` | `settings/*`, `team`, `account/*`, `farm-setup`, `setup-guide`, `plans` | `farm-preferences.ts`, `team-*`, `two-factor`, `totp`, `onboarding-*` |
| Sign-in and sign-up | `/login`, `/signup*`, `/forgot-password`, `/reset-password` | `auth-form`, `free-signup-form` | `auth/*` (12) | `auth.ts`, `current-user.ts`, `rate-limit` |
| AgriData Studio and partners (separate audience) | `/studio/**` (12 pages), `/partners*`, `/platform` | `studio/*`, `partner-forms`, `agridata-admin` | `studio/*`, `partners/*`, `platform/*`, `data-sharing` | `studio-*`, `partner-*`, `agridata.ts`, `official-*` |
| Integrations (no pages) | – | – | `integrations/*` (17: Oriya, AURA orders, thermometers, capture), `internal/vision-rounds`, `weather` | `oriya*`, `aura`, `capture-forms.mjs`, `weather` |
| Developer reference | `/design-system` | `ds` | – | – |

## 4. Navigation and shell

One configuration, `lib/nav-config.mjs`, drives the sidebar, mobile drawer, phone bottom bar and search (`components/nav.tsx`).
Ten workspaces, 21 destinations; three are shown only when they apply (layers, AgriData movements, team for managers).
The phone bottom bar is fixed to Dash, Cameras, Flocks and Houses, with search and More beside them. 34 pages are **not**
in the navigation; they are reached from inside other pages (for example `/layers/[id]`, `/health/treatments`,
`/vision/reports`, `/settings/plan`, `/account`) or are separate audiences (Studio, partners, platform). See
08_NAVIGATION_ARCHITECTURE.md.

## 5. Data model (75 models), grouped

| Group | Models |
|---|---|
| Tenancy and people | `Farm`, `User`, `Setting`, `AuditLog`, `RateLimitBucket` |
| Flock and birds | `Batch` (shown as "flock"), `BirdCount`, `MortalityEvent`, `BirdMovement`, `FlockLineage`, `FarmTransfer`, `LayerStageEvent`, `WeightRecord`, `DailyFlockCheck`, `FlockDayFact` |
| Feed, water, bedding | `FeedPurchase`, `FeedUsage`, `FeedProduct`, `FeedProductSupplier`, `FeedMeasure`, `FeedStockCount`, `BeddingPurchase`, `BeddingUsage`, `WaterReading` |
| Eggs | `EggCollection`, `EggCollectionGrade`, `EggPackRun`, `EggPackInput` |
| Harvest, processing, transport | `SlaughterEvent`, `ProcessingOutput`, `TransportEvent`, `TransportationExpense` |
| Inventory | `Product`, `InventoryItem`, `InventoryMovement`, `StorageLocation`, `StorageTemperatureLog`, `ManureRecord`, `Equipment` |
| Money and trade | `Expense`, `RecurringExpense`, `Sale`, `SaleItem`, `HouseholdConsumption`, `Supplier`, `Customer`, `ProductionPlan` |
| Health | `HealthCase`, `HealthCaseEvent`, `HealthObservation`, `Treatment`, `DiagnosticTest`, `BiosecurityLog`, `FarmTask` |
| Monitoring | `VisionMedia`, `VisionFinding`, `CameraPenLink`, `ThermometerReading`, `WeatherSnapshot` |
| Record integrity | `RecordRevision` (every version of checks, weights, eggs), `SubmissionReceipt` (retry keys), `VoidedRecord` (cancellations) |
| AgriData / partners | `PartnerOrganisation`, `PartnerMember`, `PartnerAccount`, `PartnerDomain`, `PartnerLink`, `PartnerSession`, `PartnerAuthEvent`, `PartnerAccessLog`, `StudioDashboard`, `OfficialImport`, `OfficialObservation`, `SharingProgramme`, `SharingConsent` |

`docs/data-foundation/DATA_INVENTORY.md` lists every field. There is no Prisma migration history (`prisma db push`, KI-07);
production changes go through reviewed additive SQL in `ops/postgres/`.

## 6. Cross-cutting mechanisms (security and integrity dependencies)

| Mechanism | File | Depends on it |
|---|---|---|
| Session and role check | `lib/current-user.ts`, `lib/auth.ts` (cookie `HttpOnly; SameSite=Lax; Secure`) | every signed-in route |
| Farm scope and guard | `lib/farm-scope.ts`, `lib/prisma.ts` | every query; who/how columns (`createdByUserId`, `channel`) |
| Farm row security | `ops/postgres/farm-rls.sql`, `farm-tenant-access.sql` | second line of defence if a query forgets `farmId` |
| Pen access | `lib/pen-access.ts` | restricted staff (supervisors, farm hands) |
| Origin check | `lib/request-origin.ts` `isTrustedAppOrigin` | 19 routes plus the AgriData guard (`lib/agridata.ts`); see 12_SECURITY_AND_PRIVACY_REVIEW.md |
| Retry keys | `lib/submission.ts`, `lib/submission-key.ts`, `lib/submission-rules.mjs` | 20 write routes that record farm events |
| Flock lock | `lib/poultry-lock.ts` | every write that changes bird numbers |
| Record history | `lib/record-revisions.ts`, `lib/record-revision-rules.mjs` | daily check, weights, eggs |
| Rate limits | `lib/rate-limit.ts` | sign-in, imports, integrations |
| Offline | `public/sw.js`, `public/offline.*`, `components/daily-flock-check-form.tsx` queue, `lib/offline-event.ts` | eight record types offline; see 13 |

## 7. Technical debt (verified)

| Debt | Evidence | Risk when changing |
|---|---|---|
| Styling spread over 22 files with 314 `!important`, 301 distinct hex colours, 54 radius values, 80 shadows, 69 font sizes | `grep` over `app/**/*.css` | A change in one theme file is overridden elsewhere (phase 13 found the sidebar button forced by `poultry-refinement.css`). |
| 265 inline `style={{…}}` in 53 component files | `grep` | Bypasses tokens; theme changes miss them. |
| Only 12 files use the design-system components (`components/ds/index.tsx`: PageHeader, EmptyState, ErrorState, FormField, Unit, DataTable, SortHeader, RowMenu, Drawer) | `grep` | Forms and cards are hand-built per page. |
| Some pages are long single files (`app/layers/page.tsx` 555 lines, `app/cameras/page.tsx` 409, `app/vision/page.tsx` 389, `app/movements/page.tsx` 362) and some are written as one-line JSX | file sizes | Hard to review; visual regressions likely. |
| "Batch" still appears in about 83 screen texts while navigation says "Flocks" | `grep` of JSX text | Terminology (14 in this audit). |
| No linter (KI-18) | `package.json` | Style drift is caught only in review. |
| No migration history (KI-07) | `prisma/` | Every schema change needs hand SQL. |
| Eight themes to keep working | `app/theme-system.css` | Every visual change is tested eight times. |

## 8. Risk of modification, by area

| Area | Risk | Why |
|---|---|---|
| Ledgers, retry keys, revisions, finance read model | **High** | Bird numbers, stock and money; changes need database tests (`tests/*.db.mjs`). |
| Navigation config | Medium | One file, but tests check every destination stays listed (`tests/nav-config.test.mjs`). |
| Dashboard | Medium | Tiers and "never invent a figure" rules are tested (`lib/overview-layout.mjs`). |
| Theme CSS | Medium | Eight themes, `!important` chains. |
| Copy and labels | Low | Text only, but tests sometimes match exact wording. |
| Studio / partners | Separate audience | Not part of the farm experience; audited only for shared components. |

## 9. Earlier audits this builds on

`docs/flockence-modernization/` (directive of 3 December: FORM_AUDIT, DATA_SOURCE_MAP, FEATURE_PARITY, ROUTE_MAPPING,
FORMULA_REGISTRY, KNOWN_ISSUES, REGRESSION_2026-12-04), `docs/data-foundation/DATA_INVENTORY.md`,
`docs/DATA_FLOW_AUDIT.md`, `docs/REDESIGN_AUDIT.md`, `docs/DESIGN_SYSTEM.md`, `docs/PERFORMANCE_PRINCIPLES.md`.
Where those findings still hold on `7389e79` they are cited, not repeated; where they changed, this audit says so.
