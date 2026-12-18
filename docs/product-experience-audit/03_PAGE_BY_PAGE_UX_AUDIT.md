# 03 Page-by-page UX audit

## Method and limits

- **Rendered evidence.** CI run [50217003964](https://github.com/Darkside246/flockence/actions/runs/50217003964)
  (artifact `themes-after`) built `main` (`7389e79`) with a disposable database and a seeded test farm ("VISUAL TEST
  Broilers", 21 birds; "VISUAL TEST Layers", 17 hens), signed in as the owner, Poultry Farm theme, and captured every
  sidebar page at **desktop 1440 × 1000, tablet and phone 390 × 844**. The dashboard was captured with "Open all".
- **Measurements** come from the harness added on this branch (`tests/theme-visual.mjs`, field `ux`): visible controls in
  `<main>` (buttons, links, fields), controls with no accessible name, controls under 24 px (WCAG 2.2 SC 2.5.8 minimum,
  inline text links excluded) and under 44 px (Apple's guidance, WCAG 2.5.5 AAA), headings, words and page height.
- **Not inspected (blocked or out of scope):** real farm data (KI-08: no test farm on flockence.com was provided);
  roles other than owner; empty states with no flocks; error states; modals and dialogs not open on load (flock edit,
  ask-a-question, type-to-confirm); Studio, partners and platform pages (separate audience); live cameras (no camera in
  CI). The seeded flocks are about 1,080 days old, so harvest and age warnings on the screenshots are artefacts of the
  test data, not findings.

## 1. Measured baseline (desktop; phone height in the last column)

| Page | Controls | Buttons | Fields | Unnamed | < 24 px | Headings | Words | Height px (desktop / phone) |
|---|---|---|---|---|---|---|---|---|
| `/` Overview (all open) | 52 | 12 | 6 | 0 | 1 | 26 | 1,108 | 4,481 / **8,434** |
| `/operations` Daily check | 27 | 6 | 21 | 0 | 2 | 26 | 262 | 1,717 / 2,732 |
| `/operations#records` | 47 | 18 | 29 | 0 | 0 | 26 | 430 | 1,926 / 4,042 |
| `/operations#harvest` | **109** | 17 | **83** | 0 | **24** | 26 | 1,001 | **6,275 / 13,479** |
| `/operations#transport` | 35 | 7 | 21 | 0 | 0 | 26 | 193 | 1,109 / 2,921 |
| `/batches` Flocks | 40 | 16 | 24 | 0 | 5 | 6 | 255 | 1,084 / 2,356 |
| `/housing` Houses & pens | 24 | 7 | 16 | 0 | 1 | 8 | 402 | 2,214 / 4,204 |
| `/layers` Egg production | 24 | 1 | 18 | 0 | 0 | 6 | 457 | 1,818 / 3,696 |
| `/layers/packing` | 15 | 1 | 9 | 0 | 0 | 3 | 250 | 1,349 / 2,223 |
| `/layers/performance` | 14 | 1 | 3 | 0 | 1 | 4 | 580 | 2,903 / 4,656 |
| `/planning` | 12 | 1 | 0 | 0 | 1 | 7 | 461 | 1,263 / 2,116 |
| `/trace` | 14 | 2 | 2 | 0 | 0 | 7 | 184 | 1,000 / 2,018 |
| `/health` | 13 | 5 | 0 | 0 | 0 | 5 | 142 | 1,000 / 1,416 |
| `/health/treatments` | 15 | 1 | 7 | 0 | 0 | 1 | 69 | 1,000 / 1,257 |
| `/health/tests` | 17 | 1 | 9 | 0 | 0 | 1 | 66 | 1,000 / 1,433 |
| `/inspections` | 1 | 0 | 0 | 0 | 0 | 1 | 19 | 1,000 / 908 |
| `/inventory` | 30 | 3 | 23 | 0 | 0 | 6 | 235 | 2,134 / 3,697 |
| `/suppliers` | 18 | 1 | 13 | 0 | 1 | 1 | 85 | 1,233 / 1,629 |
| `/finances` | 41 | 4 | 29 | 0 | 4 | 10 | 471 | 2,212 / 5,422 |
| `/performance` | 15 | 5 | 0 | 0 | 0 | 5 | 675 | 2,806 / 5,934 |
| `/reports` | 23 | 9 | 0 | 0 | 0 | 3 | 123 | 1,000 / 1,133 |
| `/farm-data` | 14 | 1 | 0 | 0 | 0 | 3 | 353 | 1,179 / 2,355 |
| `/vision` | 30 | 16 | 5 | 0 | 1 | 16 | 762 | 2,461 / 4,636 |
| `/vision/reports` | 10 | 0 | 2 | 0 | 0 | 0 | 43 | 1,000 / 908 |
| `/cameras` | 14 | 5 | 0 | 0 | 1 | 2 | 78 | 1,000 / 908 |
| `/devices` | 13 | 1 | 0 | 0 | 0 | 3 | 109 | 1,000 / 916 |
| `/settings` | 11 | 0 | 0 | 0 | 0 | 1 | 38 | 1,000 / 908 |
| `/team` | 7 | 1 | 4 | 0 | 2 | 4 | 220 | 1,000 / 1,579 |
| `/account` | 14 | 5 | 7 | 0 | 5 | 6 | 228 | 1,451 / 2,201 |
| `/farm-setup` | 14 | 2 | 10 | 0 | **10** | 1 | 62 | 1,000 / 908 |
| `/guide` | 55 | 27 | 1 | 0 | 0 | 13 | 510 | 2,564 / 3,555 |
| **Total (31 views)** | **816** | | | **0** | **55** | | | |

`/pens` and `/house` render the same page as `/housing` (identical counts): they are old addresses kept as aliases.

**What the numbers say (Verified):** every control has an accessible name (0 unnamed, good); 55 controls are under the
24 px AA minimum, 24 of them the checklist boxes on the harvest tab and 10 on farm setup; the daily operations harvest
tab is the heaviest screen by far (109 controls, 13,479 px on a phone, about 16 screens of scrolling); the overview with
every group open is 8,434 px on a phone (10 screens).

## 2. Findings by page

Each finding: **[class]** finding (evidence). Classes from 02 §1.

### Shell (every page)

1. **[Redesign]** The brand line differs: sidebar "Intelligent poultry management", phone drawer "Farmer operating system";
   search is "Search" on desktop and "Find anything" in the drawer (screenshots `desktop-*`, `mobile-poultry-navigation`).
2. **[Retain]** "Record activity" is the one filled button in the sidebar and opens one panel for the common records.
   Good: one dominant action.
3. **[Relocate]** The phone bottom bar is Dash · Cameras · Flocks · Record · Houses · Search · More (`lib/nav-config.mjs`
   `BOTTOM_BAR`). Cameras takes a slot ahead of the daily round, which is the most frequent task (directive §15). See 08.

### Overview `/`

4. **[Consolidate]** The same six actions appear twice: in the hero (New batch, Record mortality, Add feed, Record sale,
   Record eggs, Pack eggs) and in "Quick action hub" under Farm work, and a third time through Record activity.
5. **[Consolidate]** "Daily check missing" is said three times for each flock: Action queue, "What matters right now",
   and the Daily farm round table. Live birds (21, 17) appear in the key figures, the Production panels and the Records
   at a glance chart (38). Mortality 5.0 % appears in the key figures and again in the Mortality monitor ring.
6. **[Simplify]** Technical text reaches the farmer: "WEATHER_API_KEY is not configured", "The private camera connection
   is unavailable. Contact your Flockence administrator. Start the camera service, then press Refresh."
7. **[Rename]** "New batch" in the hero while the navigation and page say "Flocks"; "Economic profit" here, "Sales less
   costs" on Finances for the same idea.
8. **[Retain]** The tier structure (Needs attention never folds; details fold) already matches the directive's levels 1–4
   (`lib/overview-layout.mjs`). The problem is repetition inside the tiers, not the tiers.

### Daily round `/operations`

9. **[Simplify]** Two rows of tabs on the harvest view (Daily check · Flock records · Harvest and processing · By-products ·
   Transport, then Growth · Harvesting & slaughter records · Processing & outputs · Food safety · Production history ·
   By-products · Transport): "By-products" and "Transport" are in both rows.
10. **[Contextualize]** The 24-item food safety checklist is fully open under the slaughter form every time (most of the
    6,275 px), with three paragraphs of guidance per item. It is needed on processing days only.
11. **[Redesign]** The processing pack squeezes four inputs per product line; placeholders are cut to "Pric", "Wei"
    (screenshot `desktop-poultry-daily-round-harvest`), and the field label says "Batch".
12. **[Retain]** The header keeps "Record the daily check" as the primary action on every tab.

### Flocks `/batches`

13. **[Consolidate]** "Record mortality" appears as a header button **and** as an inline form on the same page, which is the
    fourth place to record a death (05 D1). The inline form's first field is "Batch / Select batch".
14. **[Redesign]** Selects cut their text: "Broiler - meat produ…", "Usual dealer (BBD:…".
15. **[Automate]** Initial birds placed shows "e.g. 120" instead of the farm's last number (06 §4).
16. **[Retain]** "Start a new flock" asks for the four things needed in the yard and folds the rest into "Advanced flock
    setup": correct progressive disclosure.

### Houses & pens `/housing` (and `/pens`, `/house`)

17. **[Simplify]** "Quick check (not saved)" next to "Save as a pen": two similar actions with different outcomes; the
    unsaved one needs its purpose stated in the label ("Try sizes without saving").

### Egg production, packing, layer performance

18. **[Retain]** One primary save per form. **[Rename]** "Turn graded eggs into traceable carton inventory. Flockence
    consumes the oldest available graded egg lots first…": long explanatory text above the form (packing).

### Health, treatments, tests, inspections

19. **[Relocate]** Treatments and tests are pages of their own reached from Health; the phone drawer shows only "Health".
    Fine, but the Health page must link them visibly (it does through record actions).
20. **[Contextualize]** `/inspections` shows 1 control and 19 words for the owner on this plan: it is an empty or upgrade
    page reachable from the harness but not from navigation. Decide whether it is a feature or a stub (02).

### Inventory, suppliers

21. **[Retain]** Stock from the ledgers, product pickers shared with Finances.

### Finances `/finances`

22. **[Consolidate]** Eight tabs (Financial overview, Feed purchases, Expenses, Sales, Household use, Orders, Transaction
    history, Profitability), then all four forms open on the overview tab below the figures (41 controls, 5,422 px on a
    phone). The tabs and the forms below repeat each other.
23. **[Rename]** "Batch allocation", "Farm-wide overhead", "The server remains the source of truth for sale totals",
    "Inventory check: Server-side": developer language on a farmer's form.

### Performance, reports, farm data, planning, trace

24. **[Retain]** Forecasts are marked as forecasts (phase 9). **[Consolidate]** Performance, Layer performance, Reports and
    Farm data are four destinations for "how is the farm doing"; Farm data is the data quality page under a reporting
    name (see 08).

### Farm Vision, reports, cameras, devices

25. **[Simplify]** Farm Vision opens with nine inspection-type buttons whose names run into their descriptions for screen
    readers ("⌂Pen / housingLook for bedding…"): decorative symbols and description are inside the button name.
26. **[Retain]** Cameras, Devices and Vision share one sub-navigation (phase 11).

### Settings, team, account, farm setup, guide

27. **[Simplify]** Settings → "Account & security" shows two buttons that only go to other pages (Account and active
    sessions → `/account`; Farm data exports). Settings also lists "Team & permissions", "Devices & plan" and "Camera
    connections", which are also sidebar destinations: two ways in to the same thing, with different names.
28. **[Redesign]** Farm setup has 10 controls under 24 px (the choice chips), the most of any form-led page; it is the
    first screen a new farmer sees (PR #204).
29. **[Retain]** The guide's checklist ("Add your flock — Done", "Do the daily check every day — To do") is the best
    onboarding element in the app; it is buried at the bottom of the sidebar under Settings & administration.

## 3. Cross-page patterns

| Pattern | Pages | Direction |
|---|---|---|
| Explanations longer than the form | packing, food safety, harvest, finances, weather card | Short label + "Why?" disclosure |
| Developer words on screen | overview, finances, cameras | Glossary (14 in 08/09 docs) and a copy pass |
| "Batch" on forms under a "Flocks" navigation | about 83 screen texts | Say "flock" everywhere a farmer reads |
| Same fact recorded from several pages | deaths (7 places), feed (4) | One form, many doors (05 §5) |
| Long single scroll on phones | overview, harvest, finances, performance | Fold secondary groups; one primary task per screen |
| Undersized targets | checklists, chips, row menus | 24 px minimum everywhere, 44 px for primary phone actions |
