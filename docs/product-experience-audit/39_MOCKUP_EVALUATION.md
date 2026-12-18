# 39 Mockup evaluation: three directions and the recommended prototype

Answer to the Master Product Transformation directive (owner, 18 December 2026), phases 6–8. Files:

- `mockups/flockence-premium/directions.html`: the same Today screen, same invented farm, in three directions, each
  at computer and phone size. A switch at the top changes direction.
- `mockups/flockence-premium/prototype.html`: the recommended direction (C) as a clickable prototype covering all 24
  screens the directive lists. "All screens" in the top banner opens an index.

Both are single HTML files with invented data. They read nothing from Flockence, call no Flockence address and write
nothing. Reloading resets them. They load no web fonts (Manrope is named first and falls back to the system font
where it isn't installed), so they look the same offline.

The earlier one-page look (`D:\Flockence\mockups\flockence-light-look.html`, outside the repository) was the first
answer to "one clear light look, no dark software". Direction C keeps its layout ideas and moves to the directive's
own colour tokens.

## 1. The three directions

| | A · Refined agricultural premium | B · Modern enterprise minimal | C · Balanced operational premium |
|---|---|---|---|
| Navigation | 250 px sidebar, grouped ("Business") | No sidebar: top bar, 9 tabs, command search | 232 px sidebar, 8 destinations + Farm settings, farm switcher |
| First thing on Today | A sentence telling the day | A 4-figure strip | 4 figures, then work list beside "Needs attention" |
| Flocks | A card per pen with a picture band | One dense table | One table, status in words |
| Type | 30 px title, 34 px figures, Manrope | 20 px title, 13 px body, Inter | 28 px title, 14 px body, 26 px figures |
| Controls | 44 px, 10–18 px radius | 32 px, 6 px radius | 44 px (34 px small in tables), 8/10 px radius |
| Colour | Warm canvas, forest `#2E5A12`, gold | White, near-black, one dark green | Directive tokens: `#245C45`, `#F7F8F6`, soft status surfaces |
| Phone | Story, Record, two big figures | Compact table, tabs become 4 icons | Alert, one big "next job" button, two figures, work list; Record raised in bottom bar |

## 2. Evaluation

Scores are the audit's **estimates** against the directive's criteria (1 weak, 5 strong). **None of this is tested
with farmers yet.** 16_TESTING_AND_VALIDATION.md lists scenarios (for example X1, a first-time farmer registers a
flock) but no user test has been run; a short task test with a few farmers on this prototype is proposed before any
build.

| Criterion | A | B | C | Reason |
|---|---|---|---|---|
| Finds what needs attention in 5 seconds | 4 | 3 | 5 | A's sentence is clear but one item; B's side column is small; C puts each alert next to its action |
| Daily work on a phone, outdoors, gloves | 4 | 2 | 5 | B's 32 px controls and 13 px text fail the 44 px rule (13 M3) |
| Scales to 12 pens / several species | 2 | 5 | 4 | A becomes a long card scroll; tables scale |
| Flockence identity, not a generic admin | 5 | 2 | 4 | B could be any SaaS |
| Avoids the generic AI-dashboard look | 4 | 4 | 4 | No gradients on controls, no glow, pills only for status |
| Accessibility (contrast, focus, sizes) | 4 | 3 | 5 | C's tokens checked in 32 §6; visible focus ring everywhere |
| Fits the existing app with least change | 3 | 2 | 5 | C's sidebar, top bar and panels map onto today's shell (08, 11) |
| Supports levels 1–4 of information (11) | 3 | 3 | 5 | C: attention → today's work → flocks → folded detail |
| **Total (of 40)** | **29** | **24** | **37** | |

**Recommendation: Direction C.** It keeps A's warmth and B's precision, and it is the smallest move from today's
shell, so it can arrive page by page under feature flags instead of as one big switch.

## 3. The 24 screens in the prototype

| # | Screen | How the directive's rules show |
|---|---|---|
| 1 | Farm onboarding | 3 steps, country sets currency and units; "everything can be changed later" |
| 2 | Operation and species | Choices decide which pages appear; sheep, goats, cattle, pigs, rabbits marked **Proposed** |
| 3 | Today | Attention → work → flocks → recent activity; each alert says what, why, evidence and the next action |
| 4 | Today on a phone | Attention first, Today · Animals · Record · More, 52 px Record |
| 5 | My animals | Grouped by pen; closed flocks kept with history |
| 6 | Broiler flock | Its own lifecycle (placement → closed), growth against breed target marked **Measured**, harvest marked **Estimate** |
| 7 | Layer flock | Different lifecycle (chicks → end of lay), laying rate, eggs, cracked share |
| 8 | Sheep | Whole page under a **Proposed extension, not in Flockence** notice; individual ear tags, gestation and lambing words |
| 9 | Start new flock | Suggestions from the farm's own history, each with its reason and a Dismiss; a review of what will be created before confirming; chick purchase recorded **once** |
| 10 | Record activity | One drawer, 12 activities, flock and date pre-filled from where you are |
| 11 | Daily record | Needed / recommended / more; sensor readings not retyped |
| 12 | Feed purchase | "Use" fills from the last purchase only when pressed; a shared purchase stays one expense; review step before saving |
| 13 | Feed used | Stock out, costed to the flock; review step |
| 14 | Health and losses | Records what was seen; "does not diagnose or suggest medicines: talk to your vet"; no dosage anywhere |
| 15 | Farm Vision | "What it sees, not a diagnosis"; how sure; the farmer confirms or marks wrong |
| 16 | Inventory | "Lasts" is an estimate; "nothing is bought for you" |
| 17 | Sales | Orders, invoices, payments, deliveries on one page |
| 18 | Finances | Actual vs estimate stated; shared costs say how they are split |
| 19 | Insights | Measured vs Estimate tags; detailed reports kept a click away (level 4) |
| 20 | Connected farm | Each reading shows how fresh it is; a 3-hour-old reading is hidden as current; monitoring only, no remote control |
| 21 | Settings and management | Essential / Detailed / Advanced display; warnings always show; high contrast and large text as settings, not themes |
| 22 | Attention centre | Needs action / coming up / done; snooze and dismiss |
| 23 | Search | Press `/`; flocks, pages, record actions and records in groups |
| 24 | States | Empty, loading (skeleton, `aria-busy`), offline error that keeps the record, confirmation for a destructive action that keeps history |

**Zero, unknown, not measured, not applicable.** Every quantity in the record forms has Number / None (0) / Not
counted. "Water meter not connected" is shown instead of a zero. "—" with "Sensor offline" for missing readings.

**Vaccinations and treatments.** Shown only as "as your vet scheduled"; no schedule, product, dose or withdrawal
period is invented. The daily record never proposes a treatment.

**Suggestions.** Every suggestion names its source ("your last three batches", "last paid on 16 Nov") and needs a
press to apply. Nothing financial, medical or critical is created by a suggestion.

## 4. Checked

In the browser pane on 18 December, at 1440 × 900 (computer), 768 × 1024 (tablet) and 375 × 812 (phone):

- All 24 screens render; a script opened each one and found no errors and no empty page. No console errors.
- No sideways scrolling at phone and tablet sizes (page width equals window width).
- The record drawer becomes a bottom sheet on the phone; its buttons fill the width.
- Found and fixed while checking: the phone search box wrapped onto two lines; "Needs attention" came after the work
  list on the phone (now first); in `directions.html` the three computer frames lost their sidebar layout (a CSS
  selector mistake).

**Not checked:** a screen reader pass, real farmers, real sunlight, slow phones, and Manrope as installed font.

## 5. What approval would start (phase 8 checkpoint)

Nothing in the app changes until the owner approves. If Direction C is approved, the proposed order is:

1. Tokens: the directive's colours, one radius scale, shadows, sizes, in `app/styles/tokens.css`, with the button
   tokens already prepared (uncommitted, `feature/premium-design-tokens`). The 8 themes stay selectable until the
   owner decides their fate; no theme is removed without approval (rule 1).
2. Shell: sidebar labels and grouping (08), top bar with search and Record activity, phone bottom bar.
3. Today (11), then the Record activity drawer (07), then flock pages.
4. Species beyond poultry only after the lifecycle research (planned docs 35–38) and owner approval.

Each step ships behind its own PR with the theme visual review screenshots, and nothing touches farm data.
