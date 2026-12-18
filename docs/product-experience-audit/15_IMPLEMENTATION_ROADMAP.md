# 15 Implementation roadmap (farmer portal)

Directive §22. **Nothing here starts until the owner approves it.** The Government and Business portal roadmap is 34;
the two share one queue, and the portal's P0 (34 §1) goes first because it is a privacy defect in code that is
already merged.

Effort is an **Estimate** in focused working days for one developer with Claude, including tests and a CI theme review.
Every item ships as its own pull request on its own branch, with a rollback by revert (no item changes data unless it
says so).

## Order

| Step | ID | Pri | What | Fixes | Depends on | Effort | Data change |
|---|---|---|---|---|---|---|---|
| 0 | E-P0 | **P0** | Portal differencing fix: protected months (34 §1; PR #209) | 19 G1, 33 T1–T3 | – | 7 | Additive table |
| 1 | S1 | P1 | Central origin check on every signed-in write route, with a test listing every route | 12 S1 | – | 1 | None |
| 2 | S3 | P1 | Retry key on flock creation | 12 S3 | – | 0.5 | None |
| 3 | A1 | P1 | 24 px target floor; 44 px phone primary actions | 13 A1 | – | 2 | None |
| 4 | D1–D3, D7–D8 | P1 | Overview: one Needs attention list, round strip, no Quick action hub, setup line, guide card | 11, 04 R1–R2 | – | 3 | None |
| 5 | W6 | P1 | Harvest view: next step after save, checklist folded by group | 07 W6, 03 #9–11 | – | 2 | None |
| 6 | N1–N5 | P1 | Navigation regroup and phone bottom bar | 08 | 4 | 2 | None |
| 7 | 05 D1–D2 | P2 | One form per fact for deaths and feed put out | 04 R5–R6 | 6 | 3 | None |
| 8 | 06 | P2 | Suggestions from the farm's own history (flock start, feed purchase, sale price), never silent | 06 | 7 | 5 | None (read-only) |
| 9 | N6 | P2 | Search over records with role and pen filters | 08 N6, 12 §3 | 6 | 3 | None |
| 10 | S2 | P2 | Content-Security-Policy, report-only first | 12 S2 | – | 1 + 1 week watch | None |
| 11 | 09 §2 | P3 | Token clean-up, `!important` below 30, shared components | 09 | 4–6 | 5, in slices | None |
| 12 | R13, R14, glossary | P3 | Screen words: Flock, Deaths, Sales less costs, Record gaps | 04, 09 §4 | – | 1 | None |
| 13 | 05 D5 | P3 | Stop copying house temperature into health observations | 04 R16 | reviewed migration | 2 | **Yes**: additive read path first; old rows kept |
| 14 | F51 | P3 | Fewer themes | 09 §2 | owner decision | 2 | Saved preference mapped, never lost |
| 15 | – | P4 | Vaccination programme, medicine list (new features) | 02 §3 | owner decision; vet guidance | – | Yes |

## Required detail per item (directive §22)

Each pull request description carries: the problem and evidence (the doc and row above), the proposed solution,
affected files and features (from 14), dependencies, complexity, expected benefit, security and performance
implications, disadvantages, the tests that prove it (16), and the rollback (revert the merge; for step 13, the old
copy path stays until the new read is verified on the server).

## Disadvantages and risks named up front

- Steps 4 and 6 change where things are. Owners used to the current overview lose muscle memory; announce once.
- Step 8 can look like advice. Suggestions are labelled with where they came from and never prefill medicine or doses
  (directive: medication decisions stay with veterinary guidance).
- Step 10 can block a camera or map host that was missed; report-only first is the mitigation.
- Step 11 touches many files; it is split so each slice is reviewable and visually checked in CI.

## Not proposed

Automatic records of any kind (rule 6), a new database, a chart library, or any paid service (rule 7).
