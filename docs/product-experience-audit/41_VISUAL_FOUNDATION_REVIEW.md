# 41 — Visual foundation prototype: build and review

Date: 18 December 2026. Status: **waiting for owner approval. Nothing in the production app has changed.**

Prototype: [`mockups/flockence-premium/index.html`](mockups/flockence-premium/index.html), with
`assets/flockence-tokens.css`, `flockence-shell.css`, `flockence-components.css` and `app.js`.
It replaces `prototype.html` (Direction C, doc 39) as the design put forward for approval. `prototype.html` and
`directions.html` stay in the folder as history.

How to open it: serve the folder with any static server, for example
`python -m http.server 8765 --directory docs/product-experience-audit/mockups/flockence-premium`. Then open
`http://localhost:8765`. If you open it straight from disk, the in-app preview pane refused the script. A normal
browser may be fine, but I did not test that.

## 1. What the prototype follows

The visual implementation directive's specification is used as given:

- background #F8F9FB;
- surfaces #FFFFFF;
- primary #245C45, hover #194733;
- text #182230 and #667085;
- borders #E4E7EC;
- active nav #EDF4F0;
- Inter at 14 px body, 26 px page title and 16 px section title;
- sidebar 240 px, header 64 px;
- radius 8 px for cards and 6 px for controls;
- 28 px content padding;
- 36 px buttons, 44 px touch targets on phones and touch screens;
- 50 px table rows (40 px in compact density);
- 18 px icons, 150 ms motion.

**One deliberate change, recorded as a decision:** input borders use #8A94A6, not #E4E7EC. The specified border has
a contrast of 1.24:1 on white, which fails the WCAG 1.4.11 requirement of 3:1 for a field's edge. #8A94A6 measures
3.06:1. Card and table borders keep #E4E7EC; they are decoration, not controls.

Measured contrast (computed from the hex values, WCAG formula):

| Pair | Ratio |
|---|---|
| #667085 secondary text on white / on #F8F9FB | 4.97 / 4.72 |
| #245C45 primary on white / on #EDF4F0 | 7.80 / 6.98 |
| Success, warning, danger and info text on their tints | 5.40 / 7.21 / 6.05 / 5.57 |
| #8A94A6 input border on white | 3.06 |

## 2. What works (verified in the browser, 18 Dec)

All data is synthetic and held in memory. A bar at the top says so, and Reset data restores it. Every save offers
Undo. Nothing changes without an explicit Save.

| Workflow | What I did | Result |
|---|---|---|
| 1. Start a new flock | My animals → Start new flock, filled from "last flock" suggestions | BR-0026 created in House 4, the only empty house. One chick-purchase expense. A daily check task was added. The page opened the new flock. |
| 2. Daily record | Submitted empty, then 9 deaths and the suggested bags | The empty form showed two field errors. Saving lowered the population (1,486 → 1,477), lowered starter stock (41 → 37) and ticked the task. Undo restored both numbers. |
| 3. Feed usage | Entered 999 bags | "Only 64 bags in stock." Nothing saved. |
| 4. Mortality | Submitted with nothing entered | "Enter a number of birds or choose at least one thing you saw." The form records signs, not diagnoses. |
| 5. Review inventory | Inventory tabs, row menus, movements | Stock, use per day and "lasts" are shown. Low stock raises an alert that offers Record purchase. |
| 6. Prepare a harvest | BR-0024 → Prepare harvest, using the weight projected from the weighings | Lot HL-0007 created (2,064 birds, 2.65 kg). The stage track moved to Harvest. A catch task was added. |
| 7. Record a sale | Sale opened from the lot | Bird count, weight and the last price were **filled in from the lot and the customer's last sale, not typed again**. Sale of 1,000 birds came to $25,970.00. The lot went down to 1,064. |
| 8. Review finances | Finances | Money in, money out and the net reflect the new sale. Costs by flock come from purchases and feed used. |

Other checks:

- Search found Bay Street Grill when I typed "grill". Arrow keys, Enter and Escape work.
- Team invite rejected a bad email address.
- The alerts popover, farm switch, user menu, density toggle and integration toggles all work. Integrations are labelled as prototype-only.
- Help opens a guide to the 8 workflows.
- A script clicked through all 13 pages and found **no button or link without an action**.
- The console showed no errors.

## 3. Widths

Screenshots are saved in [`mockups/flockence-premium/screens/`](mockups/flockence-premium/screens/).

| Width | Checked | Defects found and fixed |
|---|---|---|
| 1920 | Today | Content capped at 1,280 px looked lost; the cap was raised to 1,360 px. *I did not take a new 1920 screenshot after the change.* |
| 1440 | Today, flock, drawers | "⋯" buttons had a grey browser background. The tab strip showed a scrollbar. The chart's last label was cut off. Drawer rows stretched to fill the height. |
| 1280 | All 13 pages | Finances "costs by flock" table scrolled inside a half-width panel, so the panels are now stacked. Egg sales were not shown against the layer flock. |
| 1024 | Header, Today | A screen-reader-only label inside the tables pushed the page 12 px wider than the screen. |
| 768 | Today, layer flock | Search text and farm name wrapped in the header. The farm name now hides below 960 px, and the button keeps it as its accessible name. |
| 390 | All 13 pages | An empty spacer squeezed the search box. Checkboxes and table links had 18 px tap areas; they are now 44 px. |
| 320 | Today, flock, drawers, menu | The top bar wrapped to two lines. The task row buttons squeezed the text, so the buttons now wrap below it. |

At the end, all 13 pages had no sideways scroll at 390 and 1280 px.

## 4. Independent review against the references

I compared the prototype with the screenshots you supplied: Stripe ×2, Linear ×2, an Attio-style CRM ×2 and
Metronic ×2. No code, CSS or images from any of them were copied. Everything is original, plain CSS.

**Now matches mature enterprise software**
- One accent colour, used only for the primary action, the current page and data marks. As in Stripe and Linear, everything else is neutral.
- No gradients, glows, sparkle icons, welcome banners or illustrations.
- One metric strip divided by rules, not four floating cards.
- Tables carry the weight of each page, with right-aligned numbers and quiet headers, as in the Attio tables.
- Headings are small: 26 and 16 px. Each page has one primary button and the rest are secondary.
- Alerts say what is wrong and offer one action. They are not a feed of badges.
- Status pills appear only where the status matters: flock health and payment.

**Still weaker than the references (open points, not fixed)**
1. The **stage track** (Placement → Harvest) uses filled blocks. It is heavier than anything in Stripe or Linear. A thinner stepper may be better; this is a judgement call for you.
2. **Charts** are basic hand-drawn SVG, with no hover values. Production should use the existing chart component and keep these colours.
3. **Empty states** are plain text. They are adequate, but not designed for each page.
4. The **Today page is long** on a phone: work, attention, flocks, then activity. Putting "Needs attention" first on phones is worth testing with farmers.
5. **No user has tried it.** Nothing here has been tested by farmers. Doc 16, scenario X1, describes the test.

**Font.** The prototype asks for Inter but does not include the font file. It shows in Inter only if Inter is
installed on the computer; otherwise it falls back to Segoe UI or the system font. I could not confirm which one the
screenshots used. Inter is free under the SIL Open Font License, so production can serve it from its own server.

## 5. What production would change (only after approval)

This follows the directive and doc 15: shared foundation first, then page by page. Routes, records, permissions,
calculations and integrations stay as they are.

1. Add the tokens alongside the current Poultry theme. The current values pinned by `tests/design-system.test.mjs`
   and `tests/poultry-theme.test.mjs` change in the same pull request, with the contrast tests kept.
2. Shell: header, sidebar, phone bottom bar, menus and drawer.
3. Components: panel, buttons, fields, tables, status pills and metric strip.
4. Pages in this order: Today, flock detail, the record drawers, then inventory, sales and finances.
5. Each step: screenshots at the 7 widths, the existing test suite, and nothing deployed without your go-ahead.

The feature list in doc 14 is the checklist that nothing is removed.

## 6. Decisions recorded

| # | Decision | Reason |
|---|---|---|
| V1 | The specified tokens are used as given, except input borders | Directive specification |
| V2 | Input border #8A94A6 | #E4E7EC fails 3:1 for field edges (1.24) |
| V3 | Content cap 1,360 px | 1,280 left large empty margins at 1920 |
| V4 | Help opens an in-app guide | Directive: no non-functional buttons |
| V5 | Health forms record observations only, and say so | Directive: no diagnosis, no dosing |
| V6 | Egg sales are attributed to the laying flock only when there is a single laying flock | Avoids inventing a split |
