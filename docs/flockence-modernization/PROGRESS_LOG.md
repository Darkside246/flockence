# Progress log

Newest entry first. Statuses: Not started · In progress · Implemented, pending verification · Verified · Blocked · Approval required. No percentages; claims point at evidence.

---

**Date and time:** 2026-12-03 (session 3)
**Phase:** 4e (acceptance §70, §72, §73, §75)
**Task:** The remaining mandatory acceptance scenarios that can run without a browser
**Status:** Implemented, pending verification (CI)
**What was changed:**
- `tests/offline-security-concurrency.db.mjs` (in CI):
  - §70: an offline loss syncs once, a replay is answered with the saved entry, the flock ledger drops once, changed details are refused (409), and a forged device or foreign origin is refused (403).
  - §72: through the routes themselves, another farm's owner gets 404 on farm A's flock ledger, loss correction, feed and loss entries, and sees none of A's expenses. A worker cannot add expenses or correct losses, a read-only member cannot record, and no session gets 401.
  - §75: two losses at the same moment cannot take a 10-bird flock below zero; two sales at the same moment cannot oversell the last 5 in stock.
- `tests/feature-parity.test.mjs` (§73, unit): every page and API route in ROUTE_MAPPING.md still has its file; /house and /pens redirect to /housing; each workspace row says where its routes went.
**Not covered here:** §70's "shown as pending" is the browser's offline queue (client side) and needs the browser check on flockence.com after deployment.
**Tests performed:** `npm test` locally; DB tests in CI.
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
