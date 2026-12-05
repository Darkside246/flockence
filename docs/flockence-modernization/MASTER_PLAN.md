# Flockence 2.0 master plan

Controlling specification: [DIRECTIVE.md](DIRECTIVE.md). Limits that override it: [DECISIONS.md](DECISIONS.md) D-01 to D-06.

**Enter once. Calculate automatically. Reuse everywhere.** The farmer records what happened; Flockence works out the consequences from one authoritative source per quantity, keeps facts, calculations, estimates and forecasts apart, and asks a person only for observations, judgement or authorised corrections.

## Ground rules for every PR

- One branch and PR per slice, against `main`, CI green, PROGRESS_LOG updated. Never merged or deployed without the owner's approval for that PR.
- Preserve every capability, record, permission, integration and deep link (FEATURE_PARITY.md is the checklist).
- No schema change without a backward-compatible, additive plan and an owner-approved production SQL step.
- Performance rule (docs/PERFORMANCE_PRINCIPLES.md): measure first; caches keyed by farm; button rows keep their gaps.
- No proprietary template code or assets; official logo and current default theme kept.

## Phases and completion checklist

Status words: Not started · In progress · Implemented, pending verification · Verified · Blocked · Approval required.

| Phase | Scope | Status | Gate evidence |
|---|---|---|---|
| 0 Baseline and discovery | Routes, APIs, schema, services, tests, references | **In progress**: inventories verified against code; baseline screenshots Blocked (KI-08) | ROUTE_MAPPING.md, FEATURE_PARITY.md, REFERENCE_NOTES.md |
| 1 Data source and duplication audit | Authoritative sources, duplicates, dependencies | **In progress**: critical quantities mapped; 3 duplicate calculations and 1 gap verified; expenses/payments rows to confirm | DATA_SOURCE_MAP.md |
| 2 Transaction consistency | Live birds and feed on hand through one service each (KI-01, KI-02); idempotency review of every write route | **In progress**: 2a dashboard + flock list (#138), 2b procurement (#139); remaining KI-01 call sites and idempotency review open | DB tests: dashboard = ledger after correction; procurement = feed ledger |
| 3 Mathematical intelligence | Formula registry, consolidate duplicates, extract inline formulas, edition-checked references | **In progress**: registry, livability and CV/uniformity; 3a hen-day and FCR duplicates removed (#140); layer period indicators and stocking density extraction open | `tests/formula-registry.test.mjs` in CI |
| 4 Connected workflows | House-level feed stock decision (KI-03), egg lifecycle and processing agreement across views | **In progress**: 4a house feed stock (D-14, KI-03, §63 DB test); egg lifecycle (§66) and processing (§67) agreement open | acceptance §62–§67 as DB tests |
| 5 Design system | Flockence Field tokens as an opt-in theme on the existing semantic token system; shared components | **In progress**: 5a opt-in `field` theme (#141); forest sidebar and shared components open | contrast tests, design-system test |
| 6 Shell and login | One permission-aware nav config for nine workspaces + Settings; split-screen auth on existing auth actions | Not started | auth and navigation regression |
| 7 Unified activity forms | Record activity entry on the existing transaction routes; field audit | Not started | duplicate-entry report |
| 8 Overview | Exception-first dashboard on authoritative metrics | 8a in review (§40 order, 4–6 ledger-based key figures) | screenshots, data agreement |
| 7 Unified activity forms | Record activity entry on the existing transaction routes; field audit | **In progress**: 7a Record activity panel (19 activities; 5 recorded in the panel, the rest open their page) | duplicate-entry report |
| 8 Overview | Exception-first dashboard on authoritative metrics | Not started | screenshots, data agreement |
| 9–11 Workspaces | Daily ops, Flocks & housing, Production, Health; Inventory, Business, Monitoring; Intelligence and Settings | Not started | FEATURE_PARITY rows checked |
| 12 Forecasting and exceptions | Backtested forecasts, data-quality presentation | **In progress**: 12a growth and 12b feed forecast backtests (synthetic; real runs pending), method records shown; 12c data-quality review (§31) built; methods chosen after the real-data runs (owner, D-20) | backtest results (TEST_RESULTS.md) |
| 13 Regression and visual QA | All routes, roles, widths 320–1920 | **Done before deployment**: routes/contracts/permissions unchanged, §62–75 tested, CI before-and-after screenshots at 1440/820/390 with 15 findings fixed; live review, other roles, 320/1920 px after deploy | REGRESSION_2026-12-04.md, TEST_RESULTS.md |
| 14 Delivery readiness | Rollback, readiness, institutional note | **Done before deployment** (2026-12-04): ROLLBACK.md, DEPLOYMENT_READINESS.md, DELIVERY_REPORT.md, CHANGED_FILES_2026-12-04.md, INSTITUTIONAL_READINESS.md. Live checks follow an approved deploy. | ROLLBACK.md, INSTITUTIONAL_READINESS.md |

## Next slices (in order)

1. **Phase 2a**: dashboard and batch list live birds through `loadFlockLedger` (KI-01), with a DB test in CI. No schema change.
2. **Phase 2b**: procurement feed on hand from `feedStore` (KI-02).
3. **Phase 3a**: hen-day and FCR duplicates onto the registered functions; extract layer period indicators and stocking density into pure, tested functions.
4. **Phase 5a**: `field` theme (directive §34 palette, contrast-checked) added to `lib/theme-registry.ts` and `app/theme-system.css` as an opt-in theme, with the existing contrast tests extended.
5. **Phase 6a**: single navigation configuration (nine workspaces + Settings) feeding sidebar, drawer, bottom bar and search, keeping every current link, role rule and the AgriData flag.
