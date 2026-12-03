# Progress log

Newest entry first. Statuses: Not started · In progress · Implemented, pending verification · Verified · Blocked · Approval required. No percentages; claims point at evidence.

---

**Date and time:** 2026-12-03 (session 3, Phase 5b)
**Phase:** 5b
**Task:** Forest sidebar for the Flockence Field theme (directive §51–§52)
**Status:** Built; awaiting CI and review (PR stacked on #141)
**What was changed:** in `app/theme-system.css`, the Field palette gains `--sidebar-*` tokens (rail #153D2D, light text, lighter hover and current-page rows, a gold current-page bar, a light focus ring and a light red for Sign out). Inside `.nav` and `.mobile-drawer`, and only under `data-theme="field"`, the colour tokens (`--text-*`, `--bg-surface*`, `--border-*`, `--ds-*`) are remapped to them, so every link, group label, search button, border and the Sign out button follow the dark rail without changing their own rules. The theme picker preview shows the forest rail.
**Not changed:** the default theme (Poultry Farm) and the other six themes; the official logo and its mark; any data. Shared components (page header, data table, form field, drawer, empty state, §53–§54) are a separate slice (5c).
**Verified:** `tests/theme-contrast.test.mjs` checks every sidebar text colour against the rail, its hover row and its search field (4.5:1), white on the current-page row (4.5:1), the gold bar and focus ring (3:1), and that no other theme defines or receives sidebar colours. `npm test` 392/392 locally.
**Still to check:** a look on flockence.com after a deploy (desktop rail and the mobile menu), which needs the owner to merge and deploy.
**Approval required:** merging the PR.

---

**Date and time:** 2026-12-03 (session 1, Phase 5a)
**Phase:** 5a
**Task:** Flockence Field as an opt-in theme
**Status:** Built; awaiting CI and review (PR stacked on #136)
**What was changed:** new theme `field` in `lib/theme-registry.ts` (free, not premium) with the directive's tokens in `app/theme-system.css`; listed on the design-system page and in the visual theme test. Every text, accent, status and border pair meets the same WCAG AA thresholds as the other seven themes (`tests/theme-contrast.test.mjs`). The default theme stays Poultry Farm, and the official logo is unchanged. Anyone can pick it under Settings, Appearance.
**Not changed:** no default, no logo, no data. The forest sidebar (#153D2D) from the directive is not applied yet: a dark sidebar needs its own nav text colours and a visual check on flockence.com, so it is planned as a separate slice (5b).
**Verified:** `npm test` 390/390 locally.
**Approval required:** merging the PR. Making Field the default theme is a brand decision for the owner.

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
