# 16 Testing and validation

Directive §19 and §20. What exists, what each roadmap step must add, and the stress scenarios. **No scenario below
has been run as a user test.** Where a scenario is covered by an existing automated test, the test is named; otherwise
it says "to build".

## 1. What runs today (Verified, CI run 50268905999 on `e6f64d2`)

| Suite | Count | Covers |
|---|---|---|
| `npm test` (unit) | 797 pass, 0 fail | rules, metrics, navigation, overview layout, Studio rules, portal host, exports |
| Database checks (`tests/*.db.mjs`, both CI modes) | 41 pass, 1 skipped in the isolation suite, plus per-area suites | farm isolation, row security, retry keys, offline concurrency, Studio and partner access |
| Type check and production build | pass | – |
| Theme visual review (only on `modernization/*` branches) | screenshots of every sidebar page at desktop, tablet, phone | layout, overflow, the `ux` counts in 13 M3 |
| Studio visual check (`tests/studio-visual.mjs`) | 1440 → 360 px, both themes | overflow, page errors |

## 2. Acceptance checks every roadmap step must pass

1. All of §1 green.
2. The 14 check column for every feature the step touches.
3. 13 M3 numbers before and after for every page touched; no new control under 24 px; no unnamed control.
4. Phone and computer widths checked on flockence.com after release (AGENTS.md), with the owner's test account.
5. For anything that writes: a database test that a role without the right is refused (12 S7) and a retry does not
   duplicate.
6. Manual, once per release that changes layout: keyboard-only pass, 200 % zoom, one screen-reader pass (13 A6).

## 3. Stress scenarios (directive §19)

| # | Scenario | Existing coverage | To build |
|---|---|---|---|
| X1 | First-time farmer registers a flock | `farm-setup-page.test.mjs`, `setup-guide.test.mjs` | Timed walkthrough with a new account on the live site (steps and time recorded) |
| X2 | Repeating a previous cycle | – | Suggestions test: last cycle's values offered, never saved without a tap |
| X3 | Several overlapping flocks | CI seed has two flocks only | Seed with 6 flocks across 3 houses; overview stays under the 11 height target |
| X4 | Several houses | `flocks-housing-views.test.mjs` | Same seed |
| X5 | Different feed products | – | Suggest the right product per flock type |
| X6 | Correcting a wrong transaction | `record-void.db.mjs`, `record-revisions.db.mjs` | Edit-with-history (07 W9) test |
| X7 | Several people at once | `offline-security-concurrency.db.mjs` | Two writers on the same flock-day; one result, both visible in history |
| X8 | Poor signal | `offline-security-concurrency.db.mjs` | Drafts survive a reload; cleared on sign-out (12 S6) |
| X9 | Unexpected deaths | – | Spike appears in Needs attention the same day |
| X10 | Changing supplier | – | Suggestion follows the latest purchase, not the most frequent |
| X11 | Changing flock size | – | Live birds and rates recalculate in every view |
| X12 | Closing a cycle | – | Closed flock leaves the round, stays in Performance |
| X13 | Years of history | – | Seed 3 years; time Performance and Finances (13 §1 method) |
| X14 | Thousands of birds | – | Seed 50,000 birds; check rounding and number widths |
| X15 | Unauthorised farm records | isolation suite (Verified) | Add search and suggestions to it (12 §3) |
| X16 | Dismissing or changing a suggestion | – | Dismissal remembered per user and farm; no record written |

## 4. Measuring "less complexity" (directive §20)

| Metric | Baseline (Verified) | Target (Estimate) | Measured by |
|---|---|---|---|
| Navigation items | 10 groups, 21 links (08 §1) | 9 groups, single items without heading | `lib/nav-config.mjs` count |
| Visible controls | 816 in 31 views (03 §1) | fewer on overview and harvest; none lost from 14 | M3 harness |
| Steps per task | 07 table | 07 proposed column | walkthrough with timer |
| Repeated input fields | 04 R5, R6, R15 | one form each | code count |
| Task time | **not measured** | – | first owner walkthrough sets the baseline |
| Discoverability | **not measurable today**: no usage analytics (02 §1) | – | owner decision on privacy-respecting counts (page opens per farm, no content) |
| WCAG findings | 55 small targets | 0 | M3 |

Anything in the target column stays an estimate until the measurement is taken and recorded here.

## 5. Blockers

- KI-08: no signed-in test farm on flockence.com for browser checks and timings.
- No usage analytics, so discoverability can only be judged by walkthroughs.
- Owner and staff walkthroughs (real users) have not been scheduled.
