# Changed files: PR #174 against `main` (Phase 14, directive §79)

Generated on 2026-12-04 with `git diff --name-status main...modernization/s51a-hero-actions-split-auth` (main at 2815de5), at commit 1e2fb88. The Phase 14 commit adds its own documents on top: DEPLOYMENT_READINESS.md, DELIVERY_REPORT.md and this file.
**No file under `prisma/` or `ops/` changes. `package.json` and `package-lock.json` are unchanged.**

| Group | Added | Changed | Removed |
|---|---|---|---|
| API routes | 8 | 12 | 0 |
| Pages | 6 | 46 | 0 |
| Components | 22 | 21 | 0 |
| Libraries (calculations and services) | 79 | 20 | 0 |
| Tests | 61 | 10 | 0 |
| Modernization docs | 19 | 0 | 0 |
| Scripts | 4 | 0 | 0 |
| CI | 0 | 1 | 0 |
| Other | 0 | 2 | 0 |
| **Total** | 199 | 112 | 0 |

## API routes

- changed: `app/api/auth/me/route.ts`
- changed: `app/api/batches/route.ts`
- changed: `app/api/daily-flock-check/route.ts`
- added: `app/api/day-records/route.ts`
- changed: `app/api/egg-collections/route.ts`
- changed: `app/api/egg-packs/route.ts`
- added: `app/api/environment-readings/route.ts`
- changed: `app/api/expenses/route.ts`
- added: `app/api/finance-overview/route.ts`
- changed: `app/api/health/treatments/route.ts`
- added: `app/api/layers/[id]/route.ts`
- changed: `app/api/layers/performance/route.ts`
- changed: `app/api/lifecycle/route.ts`
- changed: `app/api/mortality/route.ts`
- added: `app/api/overview/trends/route.ts`
- added: `app/api/performance/charts/route.ts`
- added: `app/api/planning/layers/route.ts`
- changed: `app/api/procurement/route.ts`
- added: `app/api/quick-log/route.ts`
- changed: `app/api/weights/route.ts`

## Pages

- changed: `app/account/page.tsx`
- changed: `app/auth.css`
- changed: `app/batches/page.tsx`
- changed: `app/cameras/page.tsx`
- changed: `app/design-system/page.tsx`
- changed: `app/devices/page.tsx`
- added: `app/error.tsx`
- changed: `app/farm-data/farm-data.css`
- changed: `app/farm-data/page.tsx`
- changed: `app/farm-records.css`
- changed: `app/farm-setup/page.tsx`
- changed: `app/farm-setup/setup.css`
- changed: `app/finances/page.tsx`
- changed: `app/health/page.tsx`
- changed: `app/health/tests/page.tsx`
- changed: `app/health/treatments/page.tsx`
- changed: `app/housing/page.tsx`
- changed: `app/inventory/page.tsx`
- added: `app/layers/[id]/page.tsx`
- changed: `app/layers/packing/page.tsx`
- changed: `app/layers/page.tsx`
- changed: `app/layers/performance/page.tsx`
- changed: `app/layout.tsx`
- changed: `app/movements/page.tsx`
- added: `app/not-found.tsx`
- changed: `app/operations/page.tsx`
- changed: `app/page.tsx`
- changed: `app/performance/page.tsx`
- changed: `app/planning/page.tsx`
- changed: `app/platform/page.tsx`
- changed: `app/poultry-refinement.css`
- changed: `app/reports/page.tsx`
- changed: `app/settings/page.tsx`
- changed: `app/settings/plan/page.tsx`
- changed: `app/signup/page.tsx`
- changed: `app/signup/team/page.tsx`
- added: `app/studio/error.tsx`
- added: `app/studio/not-found.tsx`
- changed: `app/studio/studio.css`
- changed: `app/studio/topic/[id]/page.tsx`
- changed: `app/styles/base.css`
- changed: `app/styles/components.css`
- changed: `app/styles/dashboard.css`
- added: `app/styles/quick-log.css`
- changed: `app/styles/shell.css`
- changed: `app/styles/tokens.css`
- changed: `app/suppliers/page.tsx`
- changed: `app/team/page.tsx`
- changed: `app/theme-system.css`
- changed: `app/trace/page.tsx`
- changed: `app/vision/page.tsx`
- changed: `app/vision/reports/page.tsx`

## Components

- changed: `components/auth-form.tsx`
- changed: `components/auth-gate.tsx`
- added: `components/broiler-operations.tsx`
- added: `components/business-operations.tsx`
- added: `components/charts.tsx`
- added: `components/collapsible-section.tsx`
- changed: `components/daily-flock-check-form.tsx`
- changed: `components/dashboard-hero.tsx`
- added: `components/day-records-notice.tsx`
- added: `components/ds/index.tsx`
- changed: `components/feed-settings.tsx`
- changed: `components/feed-used.tsx`
- added: `components/financial-overview.tsx`
- added: `components/flock-detail.tsx`
- changed: `components/flock-edit-dialog.tsx`
- changed: `components/flock-numbers.tsx`
- changed: `components/flock-timeline.tsx`
- changed: `components/free-signup-form.tsx`
- changed: `components/health/case-board.tsx`
- added: `components/health/health-operations.tsx`
- added: `components/intelligence-operations.tsx`
- added: `components/inventory-operations.tsx`
- added: `components/layer-ops-nav.tsx`
- added: `components/layer-planning.tsx`
- changed: `components/manure-panel.tsx`
- added: `components/monitoring-operations.tsx`
- changed: `components/nav.tsx`
- added: `components/offline-notice.tsx`
- added: `components/page-actions.tsx`
- added: `components/page-states.tsx`
- added: `components/performance-charts.tsx`
- changed: `components/processing-pack.tsx`
- changed: `components/production-panels.tsx`
- added: `components/quick-log.tsx`
- changed: `components/recent-records.tsx`
- added: `components/record-activity.tsx`
- changed: `components/slaughter-form.tsx`
- added: `components/studio/page-state.tsx`
- changed: `components/studio/studio-shell.tsx`
- changed: `components/supplier-picker.tsx`
- changed: `components/task-panel.tsx`
- added: `components/use-submit-once.ts`
- changed: `components/vision-intelligence.tsx`

## Libraries (calculations and services)

- added: `lib/auth-photo.ts`
- added: `lib/broiler-operations.d.mts`
- added: `lib/broiler-operations.mjs`
- added: `lib/business-operations.d.mts`
- added: `lib/business-operations.mjs`
- added: `lib/connection.d.mts`
- added: `lib/connection.mjs`
- changed: `lib/dashboard-sections.ts`
- added: `lib/data-quality-rules.d.mts`
- added: `lib/data-quality-rules.mjs`
- added: `lib/day-records.d.mts`
- added: `lib/day-records.mjs`
- added: `lib/ds-format.d.mts`
- added: `lib/ds-format.mjs`
- added: `lib/egg-live-hens.d.mts`
- added: `lib/egg-live-hens.mjs`
- added: `lib/environment-readings.ts`
- changed: `lib/farm-briefing.ts`
- changed: `lib/farm-data.ts`
- changed: `lib/farm-engine.d.mts`
- changed: `lib/farm-engine.mjs`
- added: `lib/farm-production-data.ts`
- added: `lib/farm-production.d.mts`
- added: `lib/farm-production.mjs`
- changed: `lib/farm-setup-flocks.ts`
- added: `lib/feed-backtest.d.mts`
- added: `lib/feed-backtest.mjs`
- changed: `lib/feed-ledger.ts`
- added: `lib/finance-overview-data.ts`
- added: `lib/finance-overview.d.mts`
- added: `lib/finance-overview.mjs`
- added: `lib/flock-age.d.mts`
- added: `lib/flock-age.mjs`
- changed: `lib/flock-cycle.ts`
- changed: `lib/flock-insights.ts`
- changed: `lib/flock-ledger.ts`
- added: `lib/flock-math.d.mts`
- added: `lib/flock-math.mjs`
- added: `lib/forecast-backtest.d.mts`
- added: `lib/forecast-backtest.mjs`
- added: `lib/formula-registry.d.mts`
- added: `lib/formula-registry.mjs`
- added: `lib/health-operations.d.mts`
- added: `lib/health-operations.mjs`
- added: `lib/heat-stress.d.mts`
- added: `lib/heat-stress.mjs`
- changed: `lib/house-advisor.ts`
- added: `lib/housing-metrics.d.mts`
- added: `lib/housing-metrics.mjs`
- added: `lib/intelligence-operations.d.mts`
- added: `lib/intelligence-operations.mjs`
- added: `lib/inventory-operations.d.mts`
- added: `lib/inventory-operations.mjs`
- added: `lib/layer-metrics.d.mts`
- added: `lib/layer-metrics.mjs`
- added: `lib/layer-operations.d.mts`
- added: `lib/layer-operations.mjs`
- added: `lib/layer-planning.d.mts`
- added: `lib/layer-planning.mjs`
- added: `lib/laying-flock.d.mts`
- added: `lib/laying-flock.mjs`
- changed: `lib/lifecycle.ts`
- added: `lib/monitoring-operations.d.mts`
- added: `lib/monitoring-operations.mjs`
- added: `lib/nav-config.d.mts`
- added: `lib/nav-config.mjs`
- added: `lib/occupancy.d.mts`
- added: `lib/occupancy.mjs`
- changed: `lib/operations.ts`
- added: `lib/overview-layout.d.mts`
- added: `lib/overview-layout.mjs`
- added: `lib/overview-trends.d.mts`
- added: `lib/overview-trends.mjs`
- added: `lib/page-actions.d.mts`
- added: `lib/page-actions.mjs`
- added: `lib/page-load.d.mts`
- added: `lib/page-load.mjs`
- changed: `lib/pen-layout-rules.d.mts`
- changed: `lib/pen-layout-rules.mjs`
- added: `lib/performance-charts.d.mts`
- added: `lib/performance-charts.mjs`
- changed: `lib/poultry-metrics.mjs`
- changed: `lib/poultry-performance.ts`
- added: `lib/quick-log-ai.ts`
- added: `lib/quick-log-rules.d.mts`
- added: `lib/quick-log-rules.mjs`
- added: `lib/record-activity.d.mts`
- added: `lib/record-activity.mjs`
- added: `lib/settings-workspace.d.mts`
- added: `lib/settings-workspace.mjs`
- added: `lib/submit-once.d.mts`
- added: `lib/submit-once.mjs`
- added: `lib/tab-keys.d.mts`
- added: `lib/tab-keys.mjs`
- added: `lib/table-sort.d.mts`
- added: `lib/table-sort.mjs`
- changed: `lib/theme-registry.ts`
- changed: `lib/vision-context.ts`
- changed: `lib/withdrawal.ts`

## Tests

- changed: `tests/accessibility.test.mjs`
- added: `tests/auth-and-admin-pages.test.mjs`
- added: `tests/broiler-operations.test.mjs`
- added: `tests/business-operations.test.mjs`
- changed: `tests/camera-workers.http.mjs`
- added: `tests/collapsible-sections.test.mjs`
- added: `tests/daily-check-feed.db.mjs`
- added: `tests/daily-check-sections.test.mjs`
- added: `tests/dashboard-ledger.db.mjs`
- added: `tests/data-quality-rules.test.mjs`
- added: `tests/day-records.db.mjs`
- added: `tests/day-records.test.mjs`
- changed: `tests/design-system.test.mjs`
- added: `tests/ds-components.test.mjs`
- added: `tests/duplicate-submission.db.mjs`
- added: `tests/egg-lifecycle.db.mjs`
- added: `tests/egg-live-hens.db.mjs`
- added: `tests/egg-live-hens.test.mjs`
- changed: `tests/email-templates.test.mjs`
- added: `tests/environment-readings.db.mjs`
- changed: `tests/farm-engine.test.mjs`
- added: `tests/farm-production.test.mjs`
- added: `tests/farm-setup-page.test.mjs`
- added: `tests/feature-parity.test.mjs`
- added: `tests/feed-backtest.test.mjs`
- added: `tests/feed-house-stock.db.mjs`
- added: `tests/finance-overview.db.mjs`
- added: `tests/finance-overview.test.mjs`
- added: `tests/flock-age.test.mjs`
- added: `tests/flocks-housing-views.test.mjs`
- added: `tests/forecast-backtest.test.mjs`
- added: `tests/form-units.test.mjs`
- added: `tests/formula-registry.test.mjs`
- added: `tests/harvest-processing.db.mjs`
- added: `tests/health-operations.test.mjs`
- added: `tests/heat-stress.test.mjs`
- added: `tests/historical-correction.db.mjs`
- added: `tests/intelligence-operations.test.mjs`
- added: `tests/inventory-operations.test.mjs`
- added: `tests/layer-metrics.test.mjs`
- added: `tests/layer-operations.test.mjs`
- added: `tests/layer-planning.test.mjs`
- added: `tests/laying-flock.test.mjs`
- added: `tests/layout-alignment.test.mjs`
- added: `tests/live-birds-everywhere.db.mjs`
- added: `tests/monitoring-operations.test.mjs`
- added: `tests/nav-config.test.mjs`
- added: `tests/occupancy.test.mjs`
- added: `tests/offline-security-concurrency.db.mjs`
- added: `tests/overview-layout.test.mjs`
- added: `tests/overview-length.test.mjs`
- added: `tests/overview-trends.test.mjs`
- added: `tests/page-actions.test.mjs`
- added: `tests/page-load.test.mjs`
- changed: `tests/pen-layout-rules.test.mjs`
- added: `tests/performance-charts.test.mjs`
- changed: `tests/poultry-metrics.test.mjs`
- changed: `tests/poultry-theme.test.mjs`
- added: `tests/quick-log-rules.test.mjs`
- added: `tests/record-activity.test.mjs`
- added: `tests/remaining-pages.test.mjs`
- added: `tests/responsive.test.mjs`
- added: `tests/screen-reader.test.mjs`
- added: `tests/settings-workspace.test.mjs`
- added: `tests/split-auth-and-hero-actions.test.mjs`
- added: `tests/submit-once.test.mjs`
- added: `tests/table-sort.test.mjs`
- added: `tests/tables.test.mjs`
- changed: `tests/theme-contrast.test.mjs`
- changed: `tests/theme-visual.mjs`
- added: `tests/visual-review-fixes.test.mjs`

## Modernization docs

- added: `docs/flockence-modernization/COMPONENTS.md`
- added: `docs/flockence-modernization/DATA_SOURCE_MAP.md`
- added: `docs/flockence-modernization/DECISIONS.md`
- added: `docs/flockence-modernization/DIRECTIVE.md`
- added: `docs/flockence-modernization/FEATURE_PARITY.md`
- added: `docs/flockence-modernization/FORMULA_REGISTRY.md`
- added: `docs/flockence-modernization/FORM_AUDIT.md`
- added: `docs/flockence-modernization/HANDOFF_2026-12-04.md`
- added: `docs/flockence-modernization/INSTITUTIONAL_READINESS.md`
- added: `docs/flockence-modernization/KNOWN_ISSUES.md`
- added: `docs/flockence-modernization/MASTER_PLAN.md`
- added: `docs/flockence-modernization/PROGRESS_LOG.md`
- added: `docs/flockence-modernization/REFERENCE_NOTES.md`
- added: `docs/flockence-modernization/REFERENCE_VALUES.md`
- added: `docs/flockence-modernization/REGRESSION_2026-12-04.md`
- added: `docs/flockence-modernization/ROLLBACK.md`
- added: `docs/flockence-modernization/ROUTE_MAPPING.md`
- added: `docs/flockence-modernization/TEST_RESULTS.md`
- added: `docs/flockence-modernization/reference/PFMS_PLATFORM_MANUAL.md`

## Scripts

- added: `scripts/backtest-feed.mjs`
- added: `scripts/backtest-growth.mjs`
- added: `scripts/modernization/route-inventory.mjs`
- added: `scripts/modernization/route-tables.mjs`

## CI

- changed: `.github/workflows/ci.yml`

## Other

- changed: `.env.example`
- changed: `AGENTS.md`
