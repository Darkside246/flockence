# 02 Feature inventory

## 1. Classification (directive §5)

| Class | Meaning |
|---|---|
| Retain | Necessary in its current form |
| Consolidate | Combine with related functionality |
| Relocate | Move to a more logical place |
| Automate | Reduce manual interaction |
| Simplify | Same capability, fewer steps |
| Contextualize | Show only when relevant |
| Redesign | Improve presentation or interaction |
| Deprecate | Candidate for removal **only after** dependency checks and owner approval |

Frequency is an **Estimate** (expert judgement from the poultry workflow; Flockence records no usage analytics, which is
itself a finding: there is no way to measure discoverability today, see 16 §4). "Who": O owner, M manager/supervisor,
W farm hand, R read-only.

## 2. Inventory

| # | Feature | Problem it solves | Who | Frequency | Location (page → file) | Overlaps with | Class |
|---|---|---|---|---|---|---|---|
| F1 | Farm overview (tiers, key figures, briefing, action queue) | What needs doing now | O M | Several times a day | `/` → `app/page.tsx`, `lib/overview-layout.mjs` | Daily round table, Production panels | Consolidate (repeats inside, 03 #4–5) |
| F2 | Record activity panel | Record the common events from anywhere | O M W | Daily | sidebar → `components/record-activity.tsx` | Quick action hub, hero actions | Retain (as the front door) |
| F3 | Daily flock check | One pass per flock: deaths, feed, water, weight, conditions | O M W | Daily per flock | `/operations` → `daily-flock-check-form.tsx` | Record activity, Feed used, Birds died | Retain; Simplify (fold advanced readings) |
| F4 | Daily farm round (coverage table) | Which flocks are still missing today | O M | Daily | `/` and `/operations` | Action queue, briefing | Consolidate |
| F5 | Flock records (recent records, cancel) | See and correct today's entries | O M | Daily | `/operations#records` → `recent-records.tsx` | – | Retain |
| F6 | Harvest / slaughter record | Birds out, condemned, weights | O M | Per harvest | `/operations#harvest` → `slaughter-form.tsx` | – | Retain |
| F7 | Processing pack (carcass, giblets, parts) | Product lines into stock | O M | Per harvest | `processing-pack.tsx` | – | Redesign (03 #11) |
| F8 | Food safety checklist | Pre-release checks | O M | Per processing day | `food-safety-checklist.tsx` | – | Contextualize (03 #10) |
| F9 | By-products (manure) | Manure and waste records | O M | Weekly | `manure-panel.tsx` | – | Retain |
| F10 | Transport events | Welfare and cold-chain facts of a trip | O M | Per trip | `/operations#transport` | Transport expense (finance) | Retain (kept apart on purpose to avoid double counting) |
| F11 | Flock list and detail | Flocks, live birds, age, targets | O M W | Daily | `/batches` → `flock-detail.tsx` | – | Retain |
| F12 | Start a new flock (fast + advanced) | Placement | O M | Per cycle | `/batches` | – | Automate (06 §4) |
| F13 | Flock numbers (add, move, correct) | Bird movements and corrections | O M | Weekly | `flock-numbers.tsx` | Movements page | Retain |
| F14 | Record mortality (flock page form) | A death | O M W | Daily | `/batches` | F2, F3, quick log, offline, capture | Consolidate (one form, 05 D1) |
| F15 | Feed used | Feed put out | O M W | Daily | `feed-used.tsx` | F2, F3 | Consolidate (05 D2) |
| F16 | Water readings and water points | Litres from meters, tanks, founts | O M W | Daily | `water-points.tsx`, daily check | – | Retain |
| F17 | Weights | Sample weighing | O M W | Weekly | daily check, Record activity, quick log | – | Retain |
| F18 | Houses & pens (plan, capacity, heat forecast) | House layout and stocking | O M | Monthly | `/housing` → `house-plan.tsx`, `heat-forecast.tsx` | `/pens`, `/house` aliases | Retain; Deprecate the aliases' links only (keep redirects) |
| F19 | Movements, lineage, farm transfers (AgriData) | Traceable bird movements between farms | O M (AgriData) | Rare | `/movements` | F13 | Retain (conditional) |
| F20 | Egg collection with grades | Daily eggs | O M W | Daily | `/layers` | Record activity | Retain |
| F21 | Layer stage changes | Pullet → laying → end | O M | Rare | `/layers` | – | Retain |
| F22 | Egg packing (cartons, lots) | Graded eggs into cartons | O M | Daily–weekly | `/layers/packing` | – | Simplify copy |
| F23 | Layer flock detail `/layers/[id]` | One layer flock's curve | O M | Weekly | `app/layers/[id]` | F11 | Retain |
| F24 | Planning (broiler cycles, layer replacement) | When to place, when to replace | O M | Monthly | `/planning` → `layer-planning.tsx` | – | Retain |
| F25 | Trace | Product back to flock | O M | Rare (recalls, buyers) | `/trace` | – | Retain |
| F26 | Health cases (board, timeline) | Illness from first sign to close | O M | Weekly | `/health` → `health/case-board.tsx` | – | Retain |
| F27 | Treatments with withdrawal | Medicine given, withdrawal dates | O M | Per treatment | `/health/treatments` | – | Retain; Automate (medicine name list, 06) |
| F28 | Diagnostic tests | Lab or field tests | O M | Rare | `/health/tests` | – | Retain |
| F29 | Inspections (offline) | Biosecurity inspections | O M | Weekly | `/inspections`, offline page | – | Contextualize (03 #20: page not in navigation) |
| F30 | Inventory (stock, storage, temperature logs) | What is in store | O M | Weekly | `/inventory` | – | Retain |
| F31 | Suppliers | Who supplies what | O M | Monthly | `/suppliers` | Chick dealer list on flock form | Retain |
| F32 | Feed products, measures, bag size | How this farm counts feed | O | Setup | Settings → `feed-settings.tsx` | – | Retain |
| F33 | Procurement (days of feed left, reorder) | When to buy feed | O M | Weekly | overview "Feed and money" | – | Relocate (also on Inventory) |
| F34 | Feed purchase | Feed bought | O M | Weekly | `/finances` | – | Automate (usual bags, last price) |
| F35 | Expenses, recurring expenses | Other costs | O | Weekly | `/finances` | Bedding purchase (05 D4) | Simplify |
| F36 | Sales, customers, orders (AURA/WhatsApp) | Income | O M | Weekly | `/finances` | – | Automate (last price) |
| F37 | Household use | Eggs/birds taken home | O | Weekly | `/finances` | – | Retain |
| F38 | Financial overview and profitability | Money by period, per flock | O | Weekly | `/finances` | Overview "Economic profit" | Consolidate naming |
| F39 | Performance (flock cycles, climate history, charts) | How flocks did | O M | Weekly | `/performance` | Reports | Retain |
| F40 | Layer performance | Laying rate, egg mass | O M | Weekly | `/layers/performance` | F39 | Retain (conditional) |
| F41 | Reports and exports | Files for buyers, banks, auditors | O | Monthly | `/reports`, Settings → exports | – | Consolidate (exports in two places) |
| F42 | Farm data (data quality) | Gaps in the records | O | Weekly | `/farm-data` | – | Rename ("Record gaps"?) and Relocate near Needs attention |
| F43 | Farm Vision (inspections by photo, findings, accuracy, bird counter) | Camera-based checks | O M | Daily | `/vision`, `/vision/reports` | – | Simplify entry (03 #25) |
| F44 | Cameras (Wyze, Blink, gateways, live view) | Watching the houses | O M | Daily | `/cameras` | Settings → Camera connections | Consolidate settings entry |
| F45 | Devices and sensors (thermometers, SwitchBot, CSV import) | House climate | O | Setup / monthly | `/devices`, Settings | – | Retain |
| F46 | Heat watch and heat forecast | Heat stress ahead | O M | Daily in hot season | `/housing`, overview, Vision | – | Retain |
| F47 | Farm briefing and flock insights | Plain-sentence warnings | O M | Daily | overview, flock page | F1 action queue | Consolidate with action queue |
| F48 | Tasks | To-dos beside the records | O M | Weekly | overview "Farm work" | – | Relocate (folded and below the fold today) |
| F49 | Team, roles, pen access | Who may do what | O M | Rare | `/team` | Settings → Team & permissions | Consolidate entry |
| F50 | Account (password, two-factor, sessions) | Personal security | all | Rare | `/account` | Settings → Account & security | Consolidate entry |
| F51 | Appearance (8 themes) | Look and feel | all | Rare | Settings → Appearance | – | Retain; review theme count (09) |
| F52 | Farm setup (page-by-page flow) | First-day setup | O | Once | `/farm-setup` | Guide checklist | Retain; Redesign targets |
| F53 | Guide & help (checklist, how-to, email) | Learning the app | all | First weeks | `/guide` | Farm setup | Relocate (surface the checklist on the overview for new farms) |
| F54 | Search (Ctrl/⌘K) | Jump anywhere | all | Daily for some | shell | – | Redesign (records, not only pages: 08) |
| F55 | Offline records page and queue | Work without signal | O M W | When offline | `public/offline.*`, daily check queue | – | Retain; extend drafts (13) |
| F56 | Oriya link, WhatsApp capture (off), alerts | Messaging channel | O | Setup | Settings, integrations | – | Retain |
| F57 | Email templates and daily report | Emails the farm sends | O | Setup | Settings → Email | – | Retain |
| F58 | Plans and limits (Free / Standard / Premium) | Paid capabilities | O | Rare | `/settings/plan` | – | Retain |
| F59 | Farm deletion | Leave Flockence | O | Once | Settings | – | Retain (type-to-confirm) |
| F60 | Quick log | Fast entries (also used by capture) | O M W | Daily | `/api/quick-log`, `quick-log.tsx` | F2 | Consolidate with Record activity |
| F61 | Scenarios / economics | What-if on prices | O | Rare | overview "Feed and money" (`economics`) | Finances | Relocate to Finances |
| F62 | Equipment | Equipment register | – | – | model only, no page | – | Deprecate candidate **or** build (owner decision; nothing to remove from screens) |
| F63 | Design-system reference `/design-system` | Developer reference | developers | – | `app/design-system` | – | Retain, hide from farmers (already not in navigation) |
| F64 | AgriData Studio, partners, platform console | Institutional users and Flockence staff | partners, staff | – | `/studio/**`, `/partners`, `/platform` | – | Retain; out of farm-experience scope |

## 3. Summary

- 64 features found; **none needs removing** to simplify the farmer's experience. The complexity comes from repetition
  (F1, F4, F14, F15, F47, F60), copy, and things that are always open when they are needed occasionally (F8, F22, F33).
- Candidates for **Deprecate** are links, not capabilities: the `/pens` and `/house` aliases (keep the redirects), and
  the `Equipment` model if the owner does not want an equipment register.
- Missing features observed while auditing (not proposed for this cycle, directive "not more features"): a vaccination
  programme, a medicine list, usage analytics for discoverability.
