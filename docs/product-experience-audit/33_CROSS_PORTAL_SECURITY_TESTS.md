# 33 Cross-portal security tests

Portal directive §24 "specifically test for", §27. For each threat: what protects against it, what was tested in
this audit, and the permanent test to add. "Exists" names a test file on main `e6f64d2`.

| # | Threat (directive) | Control today | Tested in this audit | Permanent test |
|---|---|---|---|---|
| T1 | Differencing by parish subsets | none | **Failed** (30 D1) | **added on PR #209** (`tests/studio-protect.test.mjs`): a brute-force attacker solves every answer a partner can ask for; every cell hidden by the rules stays undetermined (six random data sets); bounds from non-negative values not yet checked |
| T2 | Differencing by date edges | none | **Failed** (30 D2) | **added on PR #209**: day ranges widened to whole months; quarter − months attack (30 D5) fails |
| T3 | Hidden parts released together from a total | complementary suppression for one hidden part | **Failed** for two (30 D3); passed for one (D4) | **added on PR #209**: D3 attack fails; every determined group of hidden cells passes the rules |
| T4 | Re-identification through repeated filtering over time | 90-day delay; per-query rules | not tested | to add: series of monthly queries where one farm enters a parish: no month reveals its value (follows from T1–T3 plus "Not recorded" merged) |
| T5 | Cross-tenant leakage in farm routes | farm scope + row security | not re-run (exists) | exists: farm isolation suite (`tests/*.db.mjs`, 41 pass) |
| T6 | Partner identity reaching a farm route or API | separate identity and cookie; portal host serves no farm API | not re-run (exists) | exists: `tests/portal-host.test.mjs` (14 tests), partner suites |
| T7 | Unauthorised access through Studio endpoints | `studioAccess`, `allowedScope`, steward-only routes | code read | not needed: the owner decided viewers keep ad-hoc questions (README decision log, 18 Dec); every answer is protected by PR #209 |
| T8 | Partner using another organisation's programme | scope re-checked per query | **Passed** after PR #210: a scope that isn't the partner's own is refused | **added on PR #210** (`tests/official-partners.db.mjs`): another programme or the all-farms scope → `REFUSED` (403), and the attempt is logged as `STUDIO_SCOPE_REFUSED` |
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
