# Farm data catalogue: what Flockence can collect from farmers, for every kind of livestock

Status: **design only, nothing built.** Written 16 December 2026 at the owner's request: "look at all the data points
we can collect from farmers on an onboarding step ... not only for poultry but for all livestock ... in a structured way
like big data, and make them easy to read". What Flockence collects **today** is in
[DATA_INVENTORY.md](DATA_INVENTORY.md); this document is the target that inventory grows towards.

---

## 1. Five rules before any field

1. **Ask little on day one; collect the rest from work the farmer already does.** A long sign-up form is abandoned.
   Onboarding asks about two minutes of questions (section 3, step 1). Feed, medicine, weights and prices then come in
   through the daily records, receipts, WhatsApp messages, thermometers and cameras, never retyped. This is the
   "enter once, calculate, reuse" rule already behind Flockence 2.0.
2. **Every answer is a code, not free text, where a list exists.** "Blackbelly", "BB sheep" and "black belly" must be one
   breed code, or the numbers can never be added up. Free text stays for notes only. Lists can grow; codes never change
   meaning.
3. **Every number has a unit, a date, who entered it and how** (form, WhatsApp, device, import). Unknown is stored as
   unknown, never as 0. (Flockence already does this since release 89c718e.)
4. **Every field has a sharing class** (section 2). It decides, once, what may ever leave the farm and in what form.
5. **Line up with the national and international standards**, so figures can sit beside the Government's without
   conversion:
   - **FAO World Programme for the Census of Agriculture 2020 (WCA 2020)**: holder, holding, land and livestock items;
     the Barbados census uses this frame.
   - **ICAR** (International Committee for Animal Recording) guidelines for identification, weights, milk and
     reproduction records.
   - **FAO's livestock categories** and the **HS codes** used for trade figures (already used for the official
     statistics import).

## 2. Sharing classes (decided per field, shown to the farmer)

| Class | What it covers | Leaves the farm? |
|---|---|---|
| **P - Personal** | Names, phone, email, ID numbers, exact home address | **Never.** Used only to run the farm's own account. |
| **L - Location** | Farm GPS point, parcel boundaries | Only rounded to the **parish**, and only with consent. |
| **A - Aggregatable** | Animal numbers, births, deaths, feed, weights, eggs, milk, health events | Only as **totals across many farms**, within a programme the farmer consented to, under its disclosure rules (minimum farms, dominance cap, delay). |
| **M - Market** | Prices paid and received, suppliers, customers | Totals only, **stricter rules** (more farms per figure, longer delay), and only after the competition review the Studio notes already require. |
| **O - Open** | Weather, official statistics, reference values (breed standards, feed guides) | Already public. |

## 3. Onboarding in three steps

### Step 1: sign-up (about 2 minutes, the only required part)

| Field | Example | Type / list | Class |
|---|---|---|---|
| Your name | as on ID | text | P |
| Mobile (WhatsApp) | +1 246 ... | phone | P |
| Email (optional) | | email | P |
| Your role | Owner, manager, family worker, employee | list | P |
| Farm name | Alchemy Farms | text | A (name never shared) |
| Parish | St. Philip | list: the 11 parishes | L |
| Farm location | pin on a map, or "skip" | GPS point | L |
| What you keep | chickens (meat), chickens (eggs), ducks, turkeys, Blackbelly sheep, other sheep, goats, cattle (beef), cattle (dairy), pigs, rabbits, bees, fish | multi-choice list | A |
| About how many of each | 100 broilers, 30 ewes | number per species, "not sure" allowed | A |
| Why you farm | business, family food, both, hobby | list | A |
| Currency | BBD | from country | O |

That is enough to open the right screens (only the species they keep) and the right reference values (breed,
climate).

### Step 2: the farm in a few taps (first week, each part skippable, asked once)

| Area | Fields | Class |
|---|---|---|
| **Holder** (WCA 2020) | sex and age band of the main decision-maker; household members working on the farm; full-time or part-time; years farming; training or certificates | P (only bands shared, never the person) |
| **Holding** | legal status (individual, family, company, cooperative); land owned, rented or shared, in acres or hectares; registered with the Ministry (yes, no, number kept private) | A / P |
| **Sites and units** | each house, pen, paddock or hutch: name, species, size (m² or acres), floor (litter, slats, pasture, cage), sides (open, curtain, closed), roof (galvanise, concrete, insulated), fans and misters, lighting | A |
| **Water** | source (mains, well, rainwater tank, standpipe, trucked), storage (tank size in litres), treatment (none, chlorine, other), drinkers (nipple, bell, trough, bucket), water test date and result if any | A |
| **Power** | mains, solar, generator; backup for fans and pumps | A |
| **Services** | vet you use (practice name, private to the farm), extension officer visits, feed supplier, chick or stock supplier, processor or abattoir | M (supplier names) / P (vet contact) |
| **Risks** | flooding, hurricane damage history, theft, stray dogs, monkeys (Barbados green monkey damage) | A |

### Step 3: everything else, collected as the farmer works

Nothing here is a form at sign-up. Each item arrives through a daily record, a receipt, a WhatsApp message, a device or an
import, and fills the catalogue over time (sections 4 to 7).

---

## 4. The animals: one structure for every species

Every species uses the **same five building blocks**, so one dashboard works for all of them:

| Block | What it is | Poultry | Sheep, goats | Cattle | Pigs | Rabbits |
|---|---|---|---|---|---|---|
| **Group** | animals managed together | flock / batch | flock, mob | herd, group | pen, batch | colony, hutch row |
| **Individual** | one tagged animal (optional) | rarely (breeders) | ewes, does, rams, bucks | every animal | sows, boars | does, bucks |
| **Event** | something that happened, dated | placed, died, sold, weighed | lambed, kidded, weaned, died, sold | calved, served, dried off, died | farrowed, weaned | kindled, weaned |
| **Product** | what it produces | meat, eggs, manure | meat, milk (goats), manure | meat, milk, manure | meat | meat, fur, manure |
| **Input** | what goes in | feed, water, vaccine, medicine | feed, forage, minerals, dewormer | feed, forage, minerals | feed | feed, hay |

### 4.1 Common fields for any group or animal

| Field | Type / list | Notes |
|---|---|---|
| Species | list | as in step 1 |
| Breed or cross | list per species (4.3), plus "cross of A x B", plus "don't know" | the most asked-for missing field |
| Purpose | meat, eggs, milk, breeding, dual, pet | |
| Source | bred on farm, bought (supplier), gift, government programme | |
| Date in / date of birth | date (or age in weeks at arrival) | |
| Number in | count | groups |
| Identification | ear tag number, tattoo, ring, microchip; ICAR-style unique ID | individuals |
| Sex | female, male, castrated male, mixed, unknown | |
| Parents | dam and sire ID | individuals, for breeding records |
| Location | site and unit | links to heat, water, cameras |
| Status | active, sold, slaughtered, died, culled, missing | |

### 4.2 Events, for every species

| Event | Fields | Why it matters |
|---|---|---|
| **Death or loss** | date, number, cause (list: heat, disease, injury, predator, dog attack, theft, unknown), age | mortality rate by cause, season and heat level |
| **Weighing** | date, number weighed, average and spread (kg), live or dressed, scale or estimate | growth curves; cost per kg |
| **Body condition** | score 1 to 5 (sheep, goats, cattle) | feeding and health |
| **FAMACHA score** | 1 to 5 eyelid colour (sheep and goats) | barber pole worm (*Haemonchus*), the main tropical small-ruminant killer; decides who to deworm |
| **Breeding** | served or AI date, sire, method (natural, AI), pregnancy check result | |
| **Birth** | date, number born alive and dead, sizes, assistance needed | litter size: a Blackbelly ewe often has twins or triplets |
| **Weaning** | date, number, weights | |
| **Milk** | litres per animal or per day, morning and evening, sold or used | dairy cattle and goats |
| **Eggs** | collected, cracked, dirty, sold, used | layers, ducks (already built for layers) |
| **Sale or slaughter** | date, number, live or dressed weight, buyer type (processor, butcher, market, neighbour, household), price | income; market figures |
| **Movement** | from or to another farm, show, market | traceability and disease control |

### 4.3 Species specifics (breed lists start here and grow)

| Species | Breeds to list first (tropical and local) | Extra fields |
|---|---|---|
| **Chickens, meat** | Cobb 500, Ross 308, Hubbard, local cross | feed conversion, house density (kg/m²), heat index (already built) |
| **Chickens, eggs** | Hy-Line Brown, ISA Brown, Lohmann Brown, local | eggs per hen per day, egg weight, laying %, cage-free or cage |
| **Ducks, turkeys** | Muscovy, Pekin; Broad Breasted White | |
| **Sheep** | **Barbados Blackbelly**, Blackbelly crosses, Dorper, St. Croix, Katahdin | hair sheep (no wool), lambing interval, litter size, FAMACHA, foot condition |
| **Goats** | Boer, Anglo-Nubian, Saanen, Alpine, local crosses | meat or dairy, milk yield, kidding, FAMACHA |
| **Cattle** | Senepol, Brahman, Holstein, Jersey, crosses | beef or dairy, calving interval, milk yield, tick control, heat (THI) |
| **Pigs** | Large White, Landrace, Duroc, crosses | farrowing rate, piglets weaned per sow per year, backfat if known |
| **Rabbits** | New Zealand White, Californian, crosses | kindling interval, kits weaned per litter, hutch temperature (rabbits suffer heat badly) |

---

## 5. Inputs: what goes into the animals

### 5.1 Feed and forage

| Field | Type | Notes |
|---|---|---|
| Feed product | list of local brands and products, by mill | chosen once, then remembered |
| Feed type | starter, grower, finisher, layer, creep, sow, dairy ration, rabbit pellet, concentrate | maps to the species |
| Form | mash, crumble, pellet, home mix | |
| Bag size and number | kg per bag, bags | stored as kg |
| Price per bag and date | money | class M; builds the feed price index |
| Delivered or collected | | |
| Home-mixed ration | ingredients and kg (corn, soybean meal, wheat middlings, molasses, premix) | |
| Forage and pasture | grass type (Guinea grass, pangola, Bermuda, napier/elephant grass), cut-and-carry or grazing, paddock, days grazed, hay or silage bought | sheep, goats, cattle, rabbits |
| Minerals and salt licks | product, amount | ruminants |
| Feed used | per group per day (already built for poultry) | feed conversion, cost per kg |
| Feed stock count | counted bags (already built) | reconciliation |

### 5.2 Water

| Field | Type | Notes |
|---|---|---|
| Water used | litres per group per day (meter, tank drop or estimate) | already built as water points in litres; a drop in water is the earliest sign of sickness or heat |
| Water source on the day | mains, well, tank | |
| Water quality test | date, lab, results (pH, bacteria, hardness, nitrates) | |
| Supply cuts | date, hours without water | links to deaths and weight loss |

### 5.3 Vitamins, electrolytes and supplements

| Field | Type | Notes |
|---|---|---|
| Product | list (vitamin and electrolyte mixes, vitamin C, probiotics, apple cider vinegar, other) | |
| Reason | heat stress, after vaccination, after transport, poor growth, routine | |
| Route | in water, in feed, injection | |
| Dose and days | amount per litre or per kg feed; start and end date | |
| Group | which animals | links to heat and growth: did it help? |

### 5.4 Medicines and vaccines

| Field | Type | Notes |
|---|---|---|
| Product and **active ingredient** | list | active ingredient makes brands comparable |
| Type | vaccine, antibiotic, dewormer, coccidiostat, anti-parasite (ticks, mites), wound spray, other | |
| Reason / disease | list of conditions per species | |
| Prescribed by | vet (from the farm's vet list), extension officer, farmer's own choice | antimicrobial-use reporting |
| Dose, route, days | | |
| **Withdrawal period** | days for meat, milk and eggs; the earliest sale date is calculated | food safety: Flockence can warn before a sale |
| Batch number and expiry | | recalls |
| Cost | | class M |
| Outcome | recovered, died, no change | which treatments work |

### 5.5 Vets and other services

| Field | Type | Notes |
|---|---|---|
| Visit | date, who (vet, extension officer, inspector), reason, findings, cost | |
| Tests | lab, sample (blood, faeces, swab, carcass), result | already partly built as diagnostic tests |
| Certificates | movement permits, health certificates, inspections | |

### 5.6 Other costs

Bedding (wood shavings, bagasse), electricity, water bills, fuel, labour hours and wages, equipment and repairs,
transport, abattoir fees, insurance, loans. (Expenses already exist; these become fixed categories.)

---

## 6. Environment

| Data | How it is collected | Notes |
|---|---|---|
| Weather | automatic, the farm's pinned location | already built |
| House temperature and humidity | thermometers, CSV import | already built |
| **Heat stress index per species** | calculated | poultry: THVI (built). Cattle, sheep, goats, pigs, rabbits: the temperature-humidity index (THI), with each species' own limits (for example, dairy cattle start to suffer from THI about 68 to 72). Same forecast engine, a different index. |
| Rainfall and drought | weather, farmer's rain gauge | pasture growth |
| Storms and hurricanes | weather alerts, farmer's damage report | |
| Power cuts | date, hours | fans and water pumps stop |
| Cameras | already built: bird counts, panting, eggs, still birds, bird size | could later count sheep and goats in a pen |

---

## 7. Market and prices

Every price is stored with **what, how much, unit, date, parish and who** (bought from or sold to, by type, not by
name, when shared). Together they make price indexes no-one in Barbados publishes today:

| Price | Unit |
|---|---|
| Feed per bag, by type | BBD per 25 kg or 50 kg bag, also per kg |
| Day-old chicks, point-of-lay pullets | BBD per bird |
| Lambs, kids, weaners, calves, breeding stock | BBD per head, and per kg live |
| Medicines and vaccines | BBD per pack and per dose |
| Vet visit, abattoir and processing fees | BBD per visit, per bird or head |
| Chicken sold | BBD per kg live, per kg dressed, per bird |
| Eggs | BBD per tray of 30, per dozen |
| Mutton, lamb, goat, beef, pork, rabbit | BBD per kg, by cut or whole |
| Milk | BBD per litre |
| Manure | BBD per bag or load |

---

## 8. Making it "big data": how the pieces fit

Large companies do not keep one huge table. They keep **facts** (things that happened) and **dimensions** (what the facts
are about), and one **dictionary** of every measure. Flockence should do the same:

```
                 DIMENSIONS (describe)                          FACTS (happened, dated)
  Farm ─ Parish ─ Holder band                               Animal events  (birth, death, weighing, sale ...)
  Site ─ Unit (house, pen, paddock)        ── keyed to ──   Input events   (feed, water, medicine, vitamins)
  Species ─ Breed ─ Purpose                                 Product events (eggs, milk, meat)
  Product (feed, medicine) ─ Supplier type                  Prices         (bought, sold)
  Date ─ Week ─ Month ─ Season ─ Heat level                 Environment    (hourly weather, house climate)
```

- **One ledger of events** (already the design for birds since November) extended to every species.
- **Controlled lists** (breeds, causes of death, feed types, active ingredients, parishes) kept in one place with codes,
  versioned, never edited in a way that changes old meaning.
- **A measure dictionary** (the existing formula registry): each measure defined once, for example "mortality rate =
  deaths ÷ animals at the start of the period", with its unit and which species it applies to.
- **Data quality score per farm and month**: how many days have records, how many values are estimates, gaps. Shown to
  the farmer ("your records are 85% complete this month") and used to weight or exclude figures in totals.
- **Disclosure rules before anything is shared** (already built in the Studio): minimum farms, dominance cap, delay.

### What it can show, once filled (examples)

For the farmer:
- Cost to produce 1 kg of chicken, lamb or goat this month, and the trend.
- Which feed, breed or supplier gives the best growth per dollar on **this** farm.
- Deaths against heat days: how much heat costs.
- Medicine due dates and the earliest safe sale date.

For partners (totals only, with consent):
- Animal numbers by parish and species, monthly, instead of once in a decade's census.
- Feed price index and input inflation.
- Mortality by cause and season; heat-related losses.
- Antibiotic use per kg of meat produced.
- Lambing and kidding rates of Blackbelly flocks across the island.
- Self-sufficiency: local chicken, lamb and egg output against the import figures already loaded.

---

## 9. Already in Flockence and what is missing

| Area | Today | Missing |
|---|---|---|
| Species | poultry only (`Batch.species` defaults to broiler chicken; layers partly) | sheep, goats, cattle, pigs, rabbits, ducks, turkeys |
| Individual animals | no | tags, parents, per-animal events |
| Breed | free text (`Batch.breed`) | a breed list with codes |
| Holder and holding (WCA 2020) | farm name, currency, business type | holder bands, legal status, land, registration |
| Sites and units | pen layout, cameras, sensors | paddocks, pasture, hutches, housing type as codes |
| Feed | purchases, use, stock counts, catalogue | forage and pasture, minerals, home-mix ingredients |
| Water | water points in litres | source, tests, supply cuts |
| Vitamins and supplements | no fixed place | own record type with reason |
| Medicines | treatments, diagnostic tests | active ingredient list, withdrawal periods, prescriber |
| Reproduction | no | breeding, births, weaning, litter size |
| Milk | no | milk records |
| Heat | poultry THVI forecast | THI for other species |
| Prices | sales, expenses, feed prices | fixed price categories per unit; price index |
| Data quality score | no | per farm and month |

---

## 10. Suggested order of work

1. **Lists and codes first** (species, breeds, causes of death, feed types, medicine types, units): small, no screens,
   and everything else depends on them.
2. **Onboarding step 1 and 2** with species choice; open only the screens a farm needs.
3. **Small ruminants (Blackbelly sheep and goats)**: groups, individuals with tags, lambing and kidding, FAMACHA,
   weights, sales. Biggest gap and a Barbados strength.
4. **Medicines with withdrawal periods** for every species (food safety; partners value it).
5. **Cattle, pigs, rabbits** on the same blocks.
6. **THI heat forecast** for the new species, reusing the poultry engine.
7. **Price index and data quality score**, then the new figures in the Studio, under consent.

Each step is a schema change and needs the owner's go-ahead, a migration, and the usual release.

## 11. Before collecting more

- **Ask only what is used.** A field that no screen or report uses should not be asked.
- **The privacy notice and consent wording** (already listed as open in `docs/PARTNER_SECURITY.md`) must cover the new
  fields before they are shared.
- **Barbados Data Protection Act 2019:** personal fields (class P) need a stated purpose and a retention period.
- **Breed and product lists need a local check**: a short list reviewed with a vet or extension officer before launch.
