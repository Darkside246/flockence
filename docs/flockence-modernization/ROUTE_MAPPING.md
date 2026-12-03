# Route mapping (Phase 0)

Status: **Verified** against `main` at 2815de5 on 3 December 2026. The two tables below are generated from the source by a read-only script (it lists `app/**/page.tsx` and `app/api/**/route.ts`, the `/api/...` strings each page file contains, its `@/components/...` imports and the guard helpers each API route calls). Regenerate them after any route change; hand edits go in the "Proposed workspace" notes only.

Counts: **53 pages** (including 8 AgriData Studio pages and 2 legacy redirects) and **156 API route files**.

## Target workspaces (directive §37)

| # | Workspace | Current routes it absorbs | Deep-link rule |
|---|---|---|---|
| 1 | Overview | `/` | unchanged |
| 2 | Daily operations | `/operations` | unchanged |
| 3 | Flocks & housing | `/batches`, `/housing`, `/movements` (AgriData only); `/house` and `/pens` already redirect to `/housing` | old paths stay valid; tabs inside the workspace |
| 4 | Production | `/layers`, `/layers/packing`; broiler slaughter, processing pack, transport and food-safety panels now rendered inside `/operations` | `/layers*` kept; broiler panels stay reachable from Daily operations |
| 5 | Health & biosecurity | `/health`, `/health/treatments`, `/health/tests`, `/vision`, `/vision/reports`, `/inspections` | all kept |
| 6 | Inventory & supplies | `/inventory`, `/suppliers` | both kept |
| 7 | Business & finances | `/finances` | kept |
| 8 | Intelligence & reports | `/performance`, `/layers/performance`, `/planning`, `/trace`, `/reports`, `/farm-data`; AgriData Studio `/studio/*` keeps its own shell and partner access | all kept |
| 9 | Farm monitoring | `/cameras`, `/devices` | both kept |
| – | Settings & administration | `/settings`, `/settings/plan`, `/account`, `/team`, `/farm-setup`, `/design-system` | kept |
| – | Platform administration | `/platform` (operator only, 404 for others) | kept, outside farm navigation |
| – | Authentication | `/login`, `/signup`, `/signup/free`, `/signup/invited`, `/signup/team`, `/forgot-password`, `/reset-password`, `/partners`, `/partners/continue` | kept |

**No route is removed in this phase.** The consolidation is first done in navigation (one permission-aware configuration grouping existing routes into the nine workspaces); a page is only retired once its capabilities are reachable from the replacement and a redirect is in place (directive §4, §73).

Current navigation (`components/nav.tsx`, verified): 5 groups (Overview, Daily operations, Production, Farm resources, Insights) plus a Management group. Team shows only for OWNER/MANAGER; Movements only when the server enables AgriData and the user can manage. The mobile bottom bar (Dash, Cameras, Flocks, Houses, Search, More) and drawer reuse the same groups. Not in the sidebar today: `/inspections`, `/health/tests`, `/health/treatments`, `/vision/reports`, `/settings/plan`, `/account`, `/farm-setup`, `/design-system`, `/studio/*` (reached from inside other pages or by link). Each must stay reachable after the shell change.

## Pages (generated)

| Current route | Lines | Redirects to | APIs called by the page file | Shared components | Proposed workspace |
|---|---:|---|---|---|---|
| `/` | 170 |  | `/api/action-queue` `/api/daily-round` `/api/dashboard` `/api/lifecycle` `/api/procurement` `/api/weather` | auth-gate, camera-wall, cx-icons, dashboard-hero, env-widgets, farm-briefing, flock-timeline, nav, production-panels, sensor-board, task-panel | 1 Overview |
| `/account` | 24 | `/login` |  | account-actions, account-password, account-preferences, account-sessions, account-two-factor, nav | Settings & administration |
| `/batches` | 93 |  | `/api/auth/me` `/api/batches` `/api/chick-prices` `/api/mortality` `/api/pens` `/api/settings` | ask-dialog, auth-gate, flock-edit-dialog, nav, type-to-confirm | 3 Flocks & housing |
| `/cameras` | 393 |  |  | ask-dialog, blink-settings, camera-connection-controls, camera-gateways, nav, vision-intelligence, wyze-live-view | 9 Farm monitoring |
| `/design-system` | 53 |  |  | nav | Settings & administration |
| `/devices` | 143 |  | `/api/device-gateways` | ask-dialog, nav | 9 Farm monitoring |
| `/farm-data` | 167 |  | `/api/census-summary` `/api/data-quality` `/api/data-sharing` `/api/export` | auth-gate, nav | 8 Intelligence & reports |
| `/farm-setup` | 203 |  | `/api/farm-setup` | auth-gate, nav | Settings & administration |
| `/finances` | 148 |  | `/api/batches` `/api/expenses` `/api/feed` `/api/household` `/api/orders` `/api/sales` `/api/settings` | feed-type-picker, nav, supplier-picker | 7 Business & finances |
| `/forgot-password` | 9 |  |  | auth-form | Authentication |
| `/health` | 29 |  | `/api/batches` `/api/health/cases` `/api/health/tests` `/api/health/treatments` | auth-gate, health-styles, health/case-board, health/record-actions, nav | 5 Health & biosecurity |
| `/health/tests` | 6 |  | `/api/batches` `/api/health/tests` | nav | 5 Health & biosecurity |
| `/health/treatments` | 134 |  | `/api/batches` `/api/health/treatments` | nav | 5 Health & biosecurity |
| `/house` | 7 | `/housing` |  |  | 3 Flocks & housing |
| `/housing` | 44 |  | `/api/pen-config` | house-plan, nav | 3 Flocks & housing |
| `/inspections` | 90 |  | `/api/offline/inspections` | ask-dialog, auth-gate, nav | 5 Health & biosecurity |
| `/inventory` | 45 |  | `/api/inventory` `/api/storage-locations` `/api/storage-temperature` | auth-gate, nav | 6 Inventory & supplies |
| `/layers` | 488 |  | `/api/batches` `/api/egg-collections` `/api/flock-ledger` `/api/layer-stage` | nav | 4 Production · Layer |
| `/layers/packing` | 239 |  | `/api/batches` `/api/egg-packs` `/api/storage-locations` | nav | 4 Production · Layer |
| `/layers/performance` | 187 |  | `/api/batches` `/api/layers/performance` | nav | 8 Intelligence & reports |
| `/login` | 9 |  |  | auth-form | Authentication |
| `/movements` | 353 |  | `/api/batches` `/api/farm-transfers` `/api/feed-stock` `/api/flock-lineage` | ask-dialog, auth-gate, nav | 3 Flocks & housing |
| `/operations` | 72 |  | `/api/batches` `/api/mortality` `/api/slaughter` `/api/transport-events` `/api/weights` | auth-gate, daily-flock-check-form, feed-used, flock-numbers, food-safety-checklist, manure-panel, nav, processing-pack, recent-records, slaughter-form | 2 Daily operations |
| `/partners` | 11 |  |  | partner-forms | Authentication |
| `/partners/continue` | 9 |  |  | partner-forms | Authentication |
| `/pens` | 7 | `/housing` |  |  | 3 Flocks & housing |
| `/performance` | 128 |  | `/api/performance/summary` | farm-performance-intel, flock-cycles, nav | 8 Intelligence & reports |
| `/planning` | 30 |  | `/api/lifecycle` | nav | 8 Intelligence & reports |
| `/platform` | 65 |  |  | agridata-admin | Platform administration (operator only) |
| `/reports` | 5 |  | `/api/export` `/api/reports` |  | 8 Intelligence & reports |
| `/reset-password` | 7 |  |  | auth-form | Authentication |
| `/settings` | 253 |  | `/api/settings` | auth-gate, dashboard-camera-picker, dashboard-settings, farm-deletion-card, farm-location-picker, feed-settings, nav, oriya-connection, sensor-accounts, sensor-layout, settings-camera-providers, settings-email-templates, theme-provider | Settings & administration |
| `/settings/plan` | 54 |  | `/api/settings/plan` | nav | Settings & administration |
| `/signup` | 13 |  |  | auth-form | Authentication |
| `/signup/free` | 11 |  |  | free-signup-form | Authentication |
| `/signup/invited` | 9 |  |  | auth-form | Authentication |
| `/signup/team` | 65 |  | `/api/auth/team-invite` |  | Authentication |
| `/studio` | 97 |  |  | studio/export-menu, studio/icons, studio/page-parts, studio/studio-shell, studio/widget | 8 Intelligence & reports · AgriData Studio (partner/official, own shell) |
| `/studio/builder` | 232 |  | `/api/studio/dashboards` | studio/dashboard-view, studio/export-menu, studio/icons, studio/page-parts, studio/studio-shell | 8 Intelligence & reports · AgriData Studio (partner/official, own shell) |
| `/studio/catalogue` | 43 |  |  | studio/studio-shell | 8 Intelligence & reports · AgriData Studio (partner/official, own shell) |
| `/studio/explorer` | 194 |  | `/api/studio/ask` `/api/studio/dashboards` | studio/icons, studio/page-parts, studio/studio-shell, studio/widget | 8 Intelligence & reports · AgriData Studio (partner/official, own shell) |
| `/studio/governance` | 6 |  |  | studio/governance | 8 Intelligence & reports · AgriData Studio (partner/official, own shell) |
| `/studio/governance/audit` | 6 |  |  | studio/governance | 8 Intelligence & reports · AgriData Studio (partner/official, own shell) |
| `/studio/governance/publishing` | 6 |  |  | studio/governance | 8 Intelligence & reports · AgriData Studio (partner/official, own shell) |
| `/studio/help` | 40 |  |  | studio/studio-shell | 8 Intelligence & reports · AgriData Studio (partner/official, own shell) |
| `/studio/official` | 165 |  | `/api/studio/official` `/api/studio/official/series` | studio/icons, studio/studio-shell | 8 Intelligence & reports · AgriData Studio (partner/official, own shell) |
| `/studio/report` | 119 |  |  | studio/charts, studio/export-menu, studio/icons, studio/studio-shell, studio/use-studio-query | 8 Intelligence & reports · AgriData Studio (partner/official, own shell) |
| `/studio/topic/[id]` | 30 |  |  | studio/dashboard-view, studio/export-menu, studio/icons, studio/page-parts, studio/studio-shell | 8 Intelligence & reports · AgriData Studio (partner/official, own shell) |
| `/suppliers` | 86 |  | `/api/suppliers` | auth-gate, nav, supplier-picker | 6 Inventory & supplies |
| `/team` | 210 |  | `/api/team` | auth-gate, nav, team-pen-access, type-to-confirm | Settings & administration |
| `/trace` | 43 |  | `/api/batches` `/api/trace` | nav | 8 Intelligence & reports |
| `/vision` | 389 |  | `/api/batches` `/api/vision` `/api/vision/cameras` `/api/vision/compare` `/api/vision/pens` `/api/vision/research` `/api/vision/usage` | auth-gate, nav, pen-layout, vision-findings, vision-glance, vision-intelligence, vision-known, vision-schedule | 5 Health & biosecurity |
| `/vision/reports` | 85 |  | `/api/vision` | nav, vision-glance, vision-report | 5 Health & biosecurity |

## API routes (generated)

"Guard found in source" lists the session, role, signature or token helpers the route file calls. Routes that use the role constants in `lib/farm-roles.ts` (`SETTINGS_ROLES` = owner; `PEN_ROLES` = owner, manager; `RECORD_ROLES` = owner, manager, worker) show those through `currentUserOrRoleResponse`; the role column only catches role names written literally in the file. The ten routes marked "public sign-in flow" are sign-up, sign-out, password reset, team invite and partner hand-off endpoints that authenticate with a token in the link or body. Every other route has a guard. `middleware.ts` adds a cookie pre-check only for `/api/cameras/*`, the Oriya-only mode and signed Oriya routes; the full check is always in the route.

| API route | Methods | Guard found in source | Role literals in source | Retry-safe key |
|---|---|---|---|---|
| `/api/account/password` | POST | currentUserOrResponse |  |  |
| `/api/account/preferences` | PUT | currentUserOrResponse |  |  |
| `/api/account/two-factor` | GET POST | currentUserOrResponse |  |  |
| `/api/action-queue` | GET | currentUserOrResponse |  |  |
| `/api/auth/forgot-password` | POST | runAsFarm |  |  |
| `/api/auth/free-signup` | POST | public sign-in flow (token in body/link) |  |  |
| `/api/auth/login` | POST | runAsFarm |  |  |
| `/api/auth/logout` | POST | public sign-in flow (token in body/link) |  |  |
| `/api/auth/me` | GET | requireCurrentUser, runAsFarm |  |  |
| `/api/auth/oriya/callback` | GET | Signature, runAsFarm |  |  |
| `/api/auth/oriya/start` | GET | public sign-in flow (token in body/link) |  |  |
| `/api/auth/oriya/status` | GET | public sign-in flow (token in body/link) |  |  |
| `/api/auth/reset-password` | POST | public sign-in flow (token in body/link) |  |  |
| `/api/auth/sessions` | GET DELETE | currentUserOrResponse |  |  |
| `/api/auth/signup` | POST | runAsFarm | OWNER MANAGER WORKER |  |
| `/api/auth/team-invite` | POST | public sign-in flow (token in body/link) |  |  |
| `/api/batches` | GET POST DELETE PUT PATCH | currentUserOrRoleResponse, currentUserOrResponse | OWNER MANAGER |  |
| `/api/bird-movements` | GET POST PATCH | currentUserOrRoleResponse, currentUserOrResponse | OWNER MANAGER | yes |
| `/api/camera-gateway` | GET POST | currentUserOrRoleResponse | OWNER |  |
| `/api/camera-gateway/[id]/frame` | GET DELETE PUT | currentUserOrRoleResponse, runAsFarm | OWNER |  |
| `/api/camera-gateway/wyze` | GET POST DELETE PUT | currentUserOrRoleResponse, runAsFarm | OWNER |  |
| `/api/cameras/[...path]` | GET POST | currentUserOrRoleResponse | OWNER MANAGER |  |
| `/api/cameras/wyze-cloud` | GET POST DELETE | currentUserOrRoleResponse | OWNER |  |
| `/api/cameras/wyze-cloud/live` | GET | currentUserOrRoleResponse |  |  |
| `/api/catalogue` | GET | currentUserOrResponse |  |  |
| `/api/census-summary` | GET | currentUserOrRoleResponse | OWNER MANAGER |  |
| `/api/chick-prices` | GET PUT | currentUserOrRoleResponse, currentUserOrResponse |  |  |
| `/api/customers` | GET POST | currentUserOrRoleResponse, currentUserOrResponse | OWNER MANAGER |  |
| `/api/daily-flock-check` | GET POST | currentUserOrRoleResponse, currentUserOrResponse |  | yes |
| `/api/daily-round` | GET | currentUserOrResponse |  |  |
| `/api/dashboard` | GET | currentUserOrResponse |  |  |
| `/api/dashboard-choices` | GET PUT | requireCurrentUser, currentUserOrRoleResponse |  |  |
| `/api/data-quality` | GET | currentUserOrRoleResponse | OWNER MANAGER |  |
| `/api/data-sharing` | GET POST DELETE | agridataAccess | OWNER |  |
| `/api/device-gateways` | GET POST | currentUserOrRoleResponse | OWNER |  |
| `/api/device-gateways/[id]` | DELETE PUT | currentUserOrRoleResponse, runAsFarm | OWNER |  |
| `/api/egg-collections` | GET POST | currentUserOrRoleResponse, currentUserOrResponse |  |  |
| `/api/egg-packs` | GET POST | currentUserOrRoleResponse, currentUserOrResponse |  |  |
| `/api/expenses` | GET POST | currentUserOrRoleResponse, currentUserOrResponse | OWNER MANAGER |  |
| `/api/export` | GET | currentUserOrResponse | OWNER |  |
| `/api/farm-briefing` | GET | currentUserOrResponse |  |  |
| `/api/farm-performance` | GET | currentUserOrRoleResponse | OWNER MANAGER |  |
| `/api/farm-setup` | GET PUT | currentUserOrRoleResponse, runAsFarm | OWNER MANAGER |  |
| `/api/farm-transfers` | GET POST PATCH | agridataAccess |  | yes |
| `/api/farm/deletion` | GET POST DELETE | currentUserOrRoleResponse |  |  |
| `/api/feed` | GET POST | currentUserOrRoleResponse, currentUserOrResponse |  | yes |
| `/api/feed-ledger` | GET | currentUserOrResponse |  |  |
| `/api/feed-measures` | GET POST PATCH | currentUserOrRoleResponse, currentUserOrResponse |  |  |
| `/api/feed-products` | GET POST PATCH | currentUserOrRoleResponse, currentUserOrResponse |  |  |
| `/api/feed-stock` | GET POST | agridataAccess |  |  |
| `/api/feed-usage` | GET POST DELETE | currentUserOrRoleResponse, currentUserOrResponse | OWNER MANAGER | yes |
| `/api/flock-cycles` | GET | currentUserOrRoleResponse | OWNER MANAGER |  |
| `/api/flock-insights` | GET | currentUserOrResponse |  |  |
| `/api/flock-ledger` | GET | currentUserOrResponse |  |  |
| `/api/flock-lineage` | GET PATCH POST | agridataAccess |  |  |
| `/api/health/cases` | GET POST PATCH | currentUserOrRoleResponse, currentUserOrResponse | OWNER MANAGER WORKER |  |
| `/api/health/observations` | GET POST | currentUserOrRoleResponse, currentUserOrResponse |  |  |
| `/api/health/tests` | GET POST PATCH | currentUserOrRoleResponse, currentUserOrResponse |  |  |
| `/api/health/treatments` | GET POST PATCH | currentUserOrRoleResponse, currentUserOrResponse | OWNER MANAGER |  |
| `/api/household` | GET POST | currentUserOrRoleResponse, currentUserOrResponse |  |  |
| `/api/integrations/aura/catalog` | GET | authorizeAuraIntegration |  |  |
| `/api/integrations/aura/farm-summary` | GET | authorizeAuraIntegration |  |  |
| `/api/integrations/aura/orders/confirm` | POST | authorizeAuraIntegration |  | yes |
| `/api/integrations/aura/orders/quote` | POST | authorizeAuraIntegration |  |  |
| `/api/integrations/aura/orders/status` | GET | authorizeAuraIntegration |  |  |
| `/api/integrations/oriya/camera-frames` | POST | signature, Signature |  |  |
| `/api/integrations/oriya/connection` | GET | requireCurrentUser |  |  |
| `/api/integrations/oriya/insights` | POST | signature, Signature, runAsFarm |  |  |
| `/api/integrations/oriya/pen-report` | POST | signature, Signature, runAsFarm |  |  |
| `/api/integrations/oriya/provision` | POST | signature, Signature |  | yes |
| `/api/integrations/oriya/push` | POST | Bearer |  |  |
| `/api/integrations/oriya/resolve` | POST | signature, Signature |  |  |
| `/api/integrations/oriya/warnings` | POST | signature, Signature, runAsFarm |  |  |
| `/api/integrations/thermometers/readings` | POST | Bearer |  |  |
| `/api/internal/vision-rounds` | POST | Bearer |  |  |
| `/api/inventory` | GET POST | currentUserOrRoleResponse, currentUserOrResponse | OWNER MANAGER |  |
| `/api/inventory-movements` | GET | currentUserOrResponse |  |  |
| `/api/layer-stage` | GET POST | currentUserOrRoleResponse, currentUserOrResponse | OWNER MANAGER |  |
| `/api/layers/performance` | GET | currentUserOrResponse |  |  |
| `/api/lifecycle` | GET | currentUserOrResponse |  |  |
| `/api/manure` | GET POST | currentUserOrRoleResponse, currentUserOrResponse |  |  |
| `/api/mortality` | GET POST PATCH | currentUserOrRoleResponse, currentUserOrResponse | OWNER MANAGER | yes |
| `/api/offline/inspections` | GET POST DELETE | currentUserOrRoleResponse, currentUserOrResponse | OWNER |  |
| `/api/offline/workspace` | GET | currentUserOrRoleResponse | OWNER MANAGER |  |
| `/api/orders` | GET PATCH | currentUserOrRoleResponse, currentUserOrResponse |  |  |
| `/api/partners/continue` | POST | public sign-in flow (token in body/link) |  |  |
| `/api/partners/preview` | POST | public sign-in flow (token in body/link) |  |  |
| `/api/partners/sign-out` | POST | public sign-in flow (token in body/link) |  |  |
| `/api/partners/start` | POST | public sign-in flow (token in body/link) |  |  |
| `/api/pen-config` | GET POST | requireCurrentUser, currentUserOrRoleResponse | OWNER MANAGER |  |
| `/api/pens` | GET POST | requireCurrentUser, currentUserOrRoleResponse | OWNER MANAGER |  |
| `/api/performance/summary` | GET | currentUserOrResponse |  |  |
| `/api/plans` | GET POST | currentUserOrRoleResponse, currentUserOrResponse | OWNER MANAGER |  |
| `/api/platform/agridata` | GET POST PATCH | platformAdministrator, INTERNAL |  |  |
| `/api/platform/status` | GET | platformAdministrator |  |  |
| `/api/processing` | GET POST | currentUserOrRoleResponse, currentUserOrResponse | OWNER MANAGER |  |
| `/api/procurement` | GET | currentUserOrResponse |  |  |
| `/api/products` | GET POST | currentUserOrRoleResponse, currentUserOrResponse |  |  |
| `/api/records/restore` | POST | currentUserOrRoleResponse | OWNER MANAGER |  |
| `/api/records/void` | GET POST | currentUserOrRoleResponse | OWNER MANAGER |  |
| `/api/recurring-expenses` | GET POST | currentUserOrRoleResponse, currentUserOrResponse |  |  |
| `/api/reports` | GET | currentUserOrResponse |  |  |
| `/api/sales` | GET POST | currentUserOrRoleResponse, currentUserOrResponse | OWNER MANAGER |  |
| `/api/scenarios` | POST | currentUserOrRoleResponse, currentUserOrResponse | OWNER MANAGER |  |
| `/api/sensor-accounts` | GET POST PATCH DELETE | currentUserOrRoleResponse |  |  |
| `/api/sensor-layout` | GET POST PUT | currentUserOrRoleResponse, currentUserOrResponse |  |  |
| `/api/settings` | GET PUT | requireCurrentUser, currentUserOrRoleResponse |  |  |
| `/api/settings/email-templates` | GET PUT | currentUserOrRoleResponse |  |  |
| `/api/settings/email-templates/test` | POST | currentUserOrRoleResponse |  |  |
| `/api/settings/plan` | GET | currentUserOrResponse |  |  |
| `/api/slaughter` | POST GET | currentUserOrRoleResponse, currentUserOrResponse | OWNER MANAGER | yes |
| `/api/slaughter/intelligence` | GET | currentUserOrResponse |  |  |
| `/api/storage-locations` | GET POST PUT | currentUserOrRoleResponse, currentUserOrResponse |  |  |
| `/api/storage-temperature` | GET POST | currentUserOrRoleResponse, currentUserOrResponse |  |  |
| `/api/studio/ask` | POST | studioAccess |  |  |
| `/api/studio/dashboards` | GET PUT DELETE | studioAccess |  |  |
| `/api/studio/governance` | GET | studioAccess |  |  |
| `/api/studio/meta` | GET | studioAccess, INTERNAL | VIEWER |  |
| `/api/studio/official` | GET POST DELETE | studioAccess |  |  |
| `/api/studio/official/series` | GET | studioAccess |  |  |
| `/api/studio/onboarding` | GET POST | studioAccess |  |  |
| `/api/studio/partners` | GET POST DELETE | studioAccess |  |  |
| `/api/studio/query` | POST | studioAccess |  |  |
| `/api/suppliers` | GET POST PATCH | currentUserOrRoleResponse, currentUserOrResponse |  |  |
| `/api/tasks` | GET POST PATCH | currentUserOrRoleResponse, currentUserOrResponse |  |  |
| `/api/team` | GET POST PATCH DELETE | currentUserOrRoleResponse | MANAGER WORKER OWNER |  |
| `/api/team/pen-assignments` | GET PUT | currentUserOrRoleResponse | OWNER MANAGER WORKER |  |
| `/api/trace` | GET | currentUserOrResponse |  |  |
| `/api/transport` | GET POST | currentUserOrRoleResponse, currentUserOrResponse |  |  |
| `/api/transport-events` | GET POST | currentUserOrRoleResponse, currentUserOrResponse |  |  |
| `/api/vision` | GET POST | currentUserOrRoleResponse, currentUserOrResponse | OWNER MANAGER | yes |
| `/api/vision/accuracy` | GET PUT | currentUserOrRoleResponse | OWNER MANAGER |  |
| `/api/vision/alerts` | GET | currentUserOrRoleResponse | OWNER MANAGER |  |
| `/api/vision/cameras` | GET PUT | currentUserOrRoleResponse |  |  |
| `/api/vision/compare` | GET | currentUserOrResponse |  |  |
| `/api/vision/context` | GET | currentUserOrResponse |  |  |
| `/api/vision/count` | POST | currentUserOrRoleResponse |  |  |
| `/api/vision/daily-report` | GET PUT | currentUserOrRoleResponse | OWNER MANAGER |  |
| `/api/vision/detector` | GET PUT | currentUserOrRoleResponse | OWNER MANAGER |  |
| `/api/vision/eggs` | GET PUT | currentUserOrRoleResponse | OWNER MANAGER |  |
| `/api/vision/findings` | GET PATCH | currentUserOrRoleResponse, currentUserOrResponse | OWNER MANAGER WORKER |  |
| `/api/vision/layout` | GET | currentUserOrResponse |  |  |
| `/api/vision/media/[id]` | GET | currentUserOrResponse |  |  |
| `/api/vision/pens` | GET | currentUserOrRoleResponse | OWNER MANAGER |  |
| `/api/vision/people` | GET PUT | currentUserOrRoleResponse | OWNER MANAGER |  |
| `/api/vision/report` | GET | currentUserOrResponse |  |  |
| `/api/vision/research` | GET | currentUserOrRoleResponse | OWNER |  |
| `/api/vision/schedule` | GET PUT | currentUserOrRoleResponse |  |  |
| `/api/vision/status` | GET | currentUserOrRoleResponse |  |  |
| `/api/vision/timeline` | GET | currentUserOrResponse |  |  |
| `/api/vision/usage` | GET | currentUserOrResponse |  |  |
| `/api/waste-summary` | GET | currentUserOrResponse |  |  |
| `/api/water-readings` | GET POST | currentUserOrRoleResponse, currentUserOrResponse |  | yes |
| `/api/weather` | GET | requireCurrentUser |  |  |
| `/api/weights` | GET POST | currentUserOrRoleResponse, currentUserOrResponse |  |  |
| `/api/withdrawal-status` | GET | currentUserOrResponse |  |  |
