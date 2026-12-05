# Delivery report: directive §79 deliverables and their evidence (Phase 14)

2026-12-04, for PR #174 (branch `modernization/s51a-hero-actions-split-auth`). Phase 14's completion gate is "all completed claims have verification evidence", so every row below names its evidence.

**Status words:**
- **Done:** built, with evidence before deployment.
- **Done, live check pending:** built and verified in CI; the check on flockence.com waits for an approved deploy.
- **Partial:** part built; the rest is named.
- **Not done:** with the reason.

| §79 deliverable | Status | Evidence |
|---|---|---|
| Complete modernized Flockence frontend | Done, live check pending | Workspaces §40–§49 in PROGRESS_LOG.md; REGRESSION_2026-12-04.md |
| Premium Flockence Field design system | Done, live check pending | `app/theme-system.css`, Field theme (opt-in; the Oriya default theme is kept as the owner required); `/design-system` page; `tests/theme-contrast.test.mjs` |
| Complete split-screen authentication experience | Done, live check pending | §35/§51 entries in PROGRESS_LOG.md; `tests/split-auth-and-hero-actions.test.mjs` |
| Shared application shell | Done | `components/nav.tsx`, `lib/nav-config.mjs`; `tests/nav-config.test.mjs` |
| Consolidated navigation | Done | Nine workspaces plus Settings (D-13); `tests/nav-config.test.mjs` |
| Reusable component library | Done | `components/ds`; COMPONENTS.md; `tests/ds-components.test.mjs`, `tests/tables.test.mjs`, `tests/table-sort.test.mjs` |
| Universal activity-entry system | Done | Record activity (7a, §38) on the existing routes; `tests/record-activity.test.mjs` |
| Automatic field-population architecture | Done | FORM_AUDIT.md (§13 classes per field); calculated values are read-only (for example egg live hens, D-17; occupancy, §42) |
| Authoritative data-source map | Done | DATA_SOURCE_MAP.md |
| Domain transaction dependency map | Done | DATA_SOURCE_MAP.md, "Consumers (verified)" column: what each transaction updates |
| Connected operational workflows | Done | Acceptance scenarios §62–§75 (REGRESSION_2026-12-04.md §2) |
| Agricultural formula registry | Done | `lib/formula-registry.mjs`; FORMULA_REGISTRY.md |
| Formula reference documentation | Partial | REFERENCE_VALUES.md: Ross 2025 checked with page and table. Cobb and Hy-Line not checked; each download needs the owner's OK. |
| Mathematical verification results | Done | `tests/formula-registry.test.mjs` and the formula tests; CI run 47463561723 |
| Forecast validation results where applicable | Partial | 12a growth and 12b feed backtests on synthetic data (`lib/forecast-backtest.mjs`, `lib/feed-backtest.mjs`). Real-data runs on the server are pending (D-20). |
| Data-quality and reconciliation implementation | Done, live check pending | Phase 12c `lib/data-quality-rules.mjs`; Farm data → Data quality |
| Feature parity inventory | Done | FEATURE_PARITY.md; `tests/feature-parity.test.mjs` |
| Removed and merged route mapping | Done | ROUTE_MAPPING.md. No route removed (REGRESSION_2026-12-04.md §1). |
| Duplicate-entry elimination report | Done | FORM_AUDIT.md, duplicate-entry report; same-day records notice (7b); retry keys (§68) |
| Complete development progress log | Done | PROGRESS_LOG.md (newest first) |
| Architectural decision log | Done | DECISIONS.md (D-01 to D-20) |
| Before-and-after screenshots | Done (CI) | CI job "Theme visual review": artifacts `themes-before` and `themes-after`, 33 pages at 3 widths |
| Desktop, tablet and mobile verification | Done (CI), live check pending | REGRESSION_2026-12-04.md §4–§6; §55a phones (source-checked) |
| Accessibility review | Partial | §56a in PROGRESS_LOG.md; `tests/accessibility.test.mjs`, `tests/screen-reader.test.mjs`. Not yet done: a real screen reader on the live site, and the heading-level change (h3 to h2), which needs a visual check. |
| Functional regression results | Done | REGRESSION_2026-12-04.md; CI run 47463561723 (6ff9e78): 944 tests, 943 pass, 0 fail, 1 skipped (it runs in the restricted-roles step and passes there) |
| Build, lint and type-check results | Partial | Build and type check pass in CI. **No linter is configured (KI-18)**; adding one needs the owner's OK. |
| Security and permission verification | Done | REGRESSION_2026-12-04.md §1 (no permission check dropped); `tests/farm-isolation.db.mjs`, `tests/permissions.test.mjs`, `tests/offline-security-concurrency.db.mjs`; farm-scoped reads are `private, no-store` |
| List of changed files | Done | CHANGED_FILES_2026-12-04.md (311 files against `main`) |
| Documented backend and API changes | Done | DEPLOYMENT_READINESS.md §2; REGRESSION_2026-12-04.md §1 (9 added routes, no method changes) |
| Documented schema and migration changes | Done | **None.** No change under `prisma/` or `ops/postgres/` (DEPLOYMENT_READINESS.md §1; ROLLBACK.md §1). |
| Documented formula and business-rule changes | Done | FORMULA_REGISTRY.md; DECISIONS.md D-14 to D-20; ROLLBACK.md §3 |
| Existing bugs discovered | Done | KNOWN_ISSUES.md; REGRESSION_2026-12-04.md §5 (Trace "null", Data quality's 14 days: both already in `main`, both fixed) |
| Known issues and unverified areas | Done | KNOWN_ISSUES.md; DEPLOYMENT_READINESS.md §5–§6 |
| Rollback instructions | Done | ROLLBACK.md |
| Deployment readiness assessment | Done | DEPLOYMENT_READINESS.md |
| Future government-dashboard architecture note | Done | INSTITUTIONAL_READINESS.md, "Future government-dashboard architecture" |
| Institutional data-readiness documentation | Done | INSTITUTIONAL_READINESS.md, data definitions for the §58 measures |

## What remains, and who holds it

| Item | Holder | Next step |
|---|---|---|
| Merge #174 and deploy | Owner | Approve; follow DEPLOYMENT_READINESS.md §3 |
| Live checks on flockence.com | Agent, after the deploy | DEPLOYMENT_READINESS.md §5 |
| Real-data forecast backtests | Owner runs the read-only scripts on the server | Then choose the methods (D-20) |
| Linter | Owner decision (KI-18) | — |
| Cobb and Hy-Line reference checks | Owner's OK to download | REFERENCE_VALUES.md next steps |
| Ross "no live weight above 3 kg without control" | Owner decision on which housing mode counts as "no control" | Then a small rule and test |
| One constant per reference value | Agent | A versioned change (§20); no decision needed |
| Signed-in test farm on flockence.com for baseline screenshots | Owner (KI-08) | — |
| Structured parish or area per farm, for regional reporting | Owner decision (schema change) | Only when an institutional build is approved |
