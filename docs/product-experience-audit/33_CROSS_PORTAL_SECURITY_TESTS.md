# 33 Cross-portal security tests

Portal directive §24 "specifically test for", §27. For each threat: what protects against it, what was tested in
this audit, and the permanent test to add. "Exists" names a test file on main `e6f64d2`.

| # | Threat (directive) | Control today | Tested in this audit | Permanent test |
|---|---|---|---|---|
| T1 | Differencing by parish subsets | none | **Failed** (30 D1) | to add: on a seeded release table, for every hidden cell, solve for it from all shown cells and totals (rows, columns, months within quarters and years) and assert it stays undetermined or its bounds are wider than the rule allows; run on every release before publishing |
| T2 | Differencing by date edges | none | **Failed** (30 D2) | to add: partner endpoints read released tables only; any period or filter outside a release is refused; T1 covers months within quarters (30 D5) |
| T3 | Hidden parts released together from a total | complementary suppression for one hidden part | **Failed** for two (30 D3); passed for one (D4) | to add: for every grouped query on the seed, the sum of hidden parts (total − shown) must itself pass the rules or be hidden by a further suppressed part |
| T4 | Re-identification through repeated filtering over time | 90-day delay; per-query rules | not tested | to add: series of monthly queries where one farm enters a parish: no month reveals its value (follows from T1–T3 plus "Not recorded" merged) |
| T5 | Cross-tenant leakage in farm routes | farm scope + row security | not re-run (exists) | exists: farm isolation suite (`tests/*.db.mjs`, 41 pass) |
| T6 | Partner identity reaching a farm route or API | separate identity and cookie; portal host serves no farm API | not re-run (exists) | exists: `tests/portal-host.test.mjs` (14 tests), partner suites |
| T7 | Unauthorised access through Studio endpoints | `studioAccess`, `allowedScope`, steward-only routes | code read | to add: Viewer posting to `/api/studio/query` with an ad-hoc query is refused after the G5 fix |
| T8 | Partner using another organisation's programme | scope re-checked per query | code read: `allowedScope` returns the first allowed scope when the asked one is not allowed, rather than an error | to add: a partner asking for another programme gets **403**, not a silent switch to its own (clearer audit trail) |
| T9 | Sensitive information through maps | parish only; hatched hidden | code read | to add: map component never receives farm-level data (type test); hidden and no-data look the same to partners (23 GE3) |
| T10 | Sensitive information through exports | published figures only; status codes | exists: `tests/studio-export.test.mjs` | add: export contains partner name and date (25 §5) |
| T11 | Cached information shown to the wrong user | `Cache-Control: private, no-store` on Studio responses; demo cache holds invented rows only | code read | to add: response header test for every `/api/studio/**` route |
| T12 | Excessive data collection | datasets per programme; farm chooses | code read | review with counsel (25 §3) |
| T13 | Incorrect permission inheritance (shared dashboards) | dashboards hold queries, not data; run under viewer's scope | code read | exists in part (`tests/studio.db.mjs`); add: a dashboard shared by a steward with an INTERNAL-scope widget shows nothing extra to a partner |
| T14 | Consent withdrawn but data still used | `updateMany` withdraws all open rows; queries use only unwithdrawn | code read | add: withdraw, then query: the farm's rows are gone from the next figure |
| T15 | Automated querying | 600 reads / 15 min per person | code read | add: daily budget (25 §5) and a test that it is enforced |
| T16 | Prompt injection through "ask in words" | AI returns a query object only, checked by `checkQuery`; sees no figures | code read | exists in part; add: a question containing instructions produces either a valid checked query or the built-in matcher's answer |
| T17 | Cross-site writes to the Studio | `isTrustedAppOrigin` on Studio writes; portal origin accepted only on `/api/studio/**`, `/api/partners/**` | exists: `tests/portal-host.test.mjs` | – |

## Order

T1–T3 block any partner access (P0). T7, T8, T11, T14 before the first agreement. The rest with the features they
protect.
