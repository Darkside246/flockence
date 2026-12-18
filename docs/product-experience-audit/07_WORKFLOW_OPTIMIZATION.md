# 07 Workflow optimisation

Step counts are **Observed** on the CI capture and code of `7389e79` (a "step" is a page change, a tap that opens
something, or a field the person must fill). Proposed counts are **Estimates** until built and measured (16 §4).

| # | Task | Today | Steps today | Proposed | Steps proposed | Depends on |
|---|---|---|---|---|---|---|
| W1 | Morning round for one flock | Daily round → choose flock → fill deaths, feed, water, readings → Save | 3 + fields | Unchanged route; the overview's "Record it" opens the check with the flock chosen | 2 + fields | R2 |
| W2 | Record a death outside the round | Flocks → scroll to "Record mortality" → choose "batch" → date → number → reason → Save | 6 | Record activity (any page) → Deaths → flock prefilled when one flock or the one you came from → number → Save | 4 | 05 D1, D6 |
| W3 | Start a new broiler flock | Flocks → Start a new flock → name, type, birds, arrival, hatch date, dealer, price, target → Save | 9 | Same form with suggestions: birds (last/usual), dealer, price (dated), free house, harvest date shown | 9 fields, ~4 typed | 06 §4 |
| W4 | Buy feed | Finances → Feed purchases tab or overview form → product, supplier, bags, price, date → Save | 6 | Same, with product, supplier, usual bags and last price as chips | 6, ~2 typed | 06 |
| W5 | Record a sale | Finances → Sales → customer, items, prices → Save | 5+ | Last price per product and customer as a chip | 5, fewer typed | 06 |
| W6 | Harvest day | Daily round → Harvest and processing → slaughter form → processing pack → 24-item checklist (always open) | 3 tabs + 109 controls on one page | Slaughter form first; processing pack and checklist open after the slaughter is saved, checklist folded by group with progress | same steps, ~40 visible controls | 03 #9–11 |
| W7 | Find how a flock is doing | Flocks → open flock (detail) | 2 | Unchanged (good) | 2 | – |
| W8 | First day on Flockence | Sign up → farm setup → (guide hidden under Settings & administration) | – | Overview shows the guide checklist until it is done, then folds away | – | R-free, 08 |
| W9 | Correct a wrong entry | Daily round → Flock records → find → Cancel → re-enter | 4 | Unchanged; add "Edit" that keeps history (RecordRevision already stores versions for checks, weights, eggs) | 3 | rules per entity |

## Principles applied

1. **The task starts where the person is.** Every flock-specific action carries the flock (W1, W2).
2. **One form per fact** (05 §5), many doors.
3. **Show the next step after a save**, not all steps at once (W6).
4. **Defaults from the farm's own history, never silent** (06).
5. **Fewer buttons is not the goal** (directive rule 11): W3 keeps every field; it removes typing, not choices.

## Not proposed

Auto-recording anything (feed from a schedule, deaths from cameras) — directive rule 6. Vision bird counts stay
suggestions that a person confirms, as today.
