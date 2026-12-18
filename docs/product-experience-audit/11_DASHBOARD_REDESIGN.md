# 11 Farmer dashboard redesign

Basis: CI capture of the overview (4,481 px desktop, 8,434 px phone with everything open, 52 controls, 1,108 words)
and the tier rules in `lib/overview-layout.mjs`, which stay.

## 1. Keep

- Tiers: top, needs attention (never folds), production, flocks, folded detail groups.
- "Never invent a figure": missing data is named (KI rules, PR #187).
- Hero with the six record actions.

## 2. Change

| # | Change | Removes | Evidence |
|---|---|---|---|
| D1 | One "Needs attention" list merging the action queue and "What matters right now", sorted by urgency, each with one action | 4 of 9 repeated lines for two flocks | 04 R2 |
| D2 | Daily farm round becomes a compact status strip (flock · checked? · deaths · feed · water), linking to the check | the duplicated "missing" messages | 04 R2 |
| D3 | Remove Quick action hub | 6 duplicate buttons | 04 R1 |
| D4 | Records at a glance → Performance (chart and mortality ring) | 2 cards | 04 R3–R4 |
| D5 | Feed and money: one line "Feed for N days · reorder by date" + "Sales less costs this month", links to Inventory and Finances | 2 cards with forms | 04 R10–R11 |
| D6 | Farm tasks: show the open tasks list; the add form opens on "Add task" | 4 fields always visible | 03 |
| D7 | Setup messages ("WEATHER_API_KEY is not configured", camera service) go to one "Finish setting up" line for owners only, plain words | technical text | 03 #6 |
| D8 | New farm: guide checklist card on top until complete | – | 03 #29 |

## 3. Wireframe (desktop; phone stacks in the same order)

```
┌ Good morning · Friday 18 Dec ───────────────── [+ Record activity] ┐
│ [New flock] [Deaths] [Feed] [Eggs] [Sale] [Pack eggs]               │
├ Live birds 38 · Mortality 5.0% · Eggs today — · Feed in store 0 kg ┤
├ NEEDS ATTENTION ────────────────────────────────────────────────────┤
│ ● Daily check missing: Broilers, Layers          [Do the round]    │
│ ● No eggs recorded today: Layers                 [Record eggs]     │
│ ● Broilers past target age (day 1082)            [Open flock]      │
├ TODAY'S ROUND  Broilers ○  Layers ○ ─────────────────────────────────┤
├ Production: Meat flocks | Egg flocks (as today) ────────────────────┤
├ Active flocks (timeline, as today) ─────────────────────────────────┤
└ ▸ House conditions & cameras  ▸ Feed & money  ▸ Farm work ──────────┘
```

**Expected effect (Estimate, to measure):** phone height with all groups open from 8,434 px to about 5,000 px; controls
from 52 to about 30; no information removed from the app, only from the overview.
