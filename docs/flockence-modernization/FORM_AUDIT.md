# Form audit (directive §13) and duplicate-entry report

Phase 7b, 2026-12-03. This audit covers the forms that record farm activity. Settings, sign-in, camera, sensor and Studio forms only configure Flockence; they record no farm facts, so they are listed at the end without field detail.

Classes, from §13:
- **OBS**: original observation.
- **REF**: known reference value.
- **CALC**: deterministic calculation.
- **OPT**: optional input.
- **SUG**: suggested value requiring confirmation.
- **PHY**: physical verification.
- **COR**: authorized correction.

"Known" means Flockence already holds the value and fills it in. "Asked" means the farmer types or chooses it.

## 1. Record activity panel (components/record-activity.tsx, #147)
| Field | Class | Filled from | Notes |
|---|---|---|---|
| Activity | OBS | – | The farmer chooses it. |
| Date | OBS | today | Can be changed. |
| Flock | REF | the only matching active flock | Asked when there is more than one. |
| House | REF | the flock | Shown read-only. |
| Live birds on the date | CALC | flock ledger | Read-only. Shows the loss preview "N birds left". |
| Feed in store | CALC | feed ledger | Read-only. Shows the preview "N kg left". |
| Loss count, kind, reason | OBS | – | Never prefilled. |
| Feed amount and unit | OBS | last unit used | The unit is a SUG; the amount is never prefilled. |
| Feed type | REF | farm feed products | |
| Weight sample, birds weighed | OBS / PHY | – | |
| Eggs collected and the grade split | OBS | – | |
| Expense amount, description, category | OBS | category "General" | The category is a SUG. |
| **Already recorded that day** | CALC | `/api/day-records` | **New in 7b.** Read-only notice, never a prefill. |

## 2. Daily flock check (components/daily-flock-check-form.tsx, `/api/daily-flock-check`)
| Field | Class | Filled from | Notes |
|---|---|---|---|
| Batch, Date | REF, OBS | today | The batch is asked. |
| Live birds panel | CALC | flock ledger | Read-only. |
| Birds that died, culled, cause, disposal | OBS | – | Never prefilled. |
| Live birds (only if counted) | PHY | – | A physical count, kept apart from the calculated live birds. |
| Feed put in the feeders, unit, measure | OBS | – | |
| Left in feeders, spilt, returned | PHY / OPT | – | |
| Feed type and cost | REF / CALC | latest feed purchase | Not shown; the route picks them. See KI-16. |
| Water meter or tank, reading, refilled | OBS / PHY | – | The last reading is not shown here; the water form on the flock page shows it. |
| Water used litres | CALC or OBS | – | Optional when there is a reading. |
| Average weight, birds weighed | PHY | – | |
| Temperature, humidity, ammonia, litter, panting, wing-spreading, notes | OBS / OPT | – | |
| **Already recorded that day** | CALC | `/api/day-records` | **New in 7b.** |

## 3. Flock page (app/batches/page.tsx, components/flock-numbers.tsx, components/feed-used.tsx)
| Form | Field | Class | Filled from | Notes |
|---|---|---|---|---|
| New flock | Name, production system, birds placed, placement date, species, sex, breed, strain, hatchery, lot, house, stage, targets | OBS / REF | the chick dealer list and the farm's saved chick price | The price per chick is a SUG from the saved default price. |
| Birds died | Batch, date, count, reason | OBS | – | A third way to record a loss. |
| Flock numbers | Flock, what happened, date, number, from/to house, source, cost, reason | OBS | – | Additions, moves and corrections. The ledger panel shows the result read-only. |
| Water reading | Flock, meter, type, reading, refilled, other use | OBS / PHY | the meter's last reading | The last reading is shown, not prefilled. |
| Feed used | Flock, feed type, unit, measure, amount, date | OBS | last flock, unit and measure (remembered) | Those are SUGs. Quick-amount buttons. **New in 7b:** "already recorded that day". |

## 4. Layers (app/layers/page.tsx, app/layers/packing/page.tsx)
| Field | Class | Filled from | Notes |
|---|---|---|---|
| Layer flock, collection date | REF, OBS | – | |
| **Live hens on this date** | CALC | flock ledger | **Editable and required, and the route accepts any number** (KI-15). §13 says a calculated value is read-only by default. |
| Saleable, dirty, cracked, floor, broken, other rejected, kept, set for hatching | OBS | – | |
| Average egg weight, notes | OPT | – | |
| Stage change: next stage, reason, notes | OBS | – | The current stage is REF. |
| Packing: source flock, grade, date, carton size, cartons, price, storage, best-before | OBS / REF | graded stock | The graded eggs available are shown. |

## 5. Harvest and processing (components/slaughter-form.tsx, components/processing-pack.tsx)
| Field | Class | Filled from | Notes |
|---|---|---|---|
| Flock, date | REF, OBS | – | |
| Birds sent, condemned, dead on arrival, refused and why, what happened to them | OBS | – | Checked against the ledger on save. |
| Birds slaughtered | SUG | sent − condemned − DOA − refused, as a placeholder | The farmer confirms or types the number. |
| Storage, live and dressed weight, giblets, cost per bird, chilling, notes | OBS / OPT | – | |

## 6. Movements (app/movements/page.tsx)
| Field | Class | Filled from | Notes |
|---|---|---|---|
| Transfer: date, flock leaving, into, new flock name | OBS / REF | – | |
| Farm transfer: from flock, birds or feed, amount, reference | OBS | – | |
| Receipt: number received, why fewer, joins flock, feed name | PHY / OBS | – | The received number is asked. |
| Stock count: feed, counted, when, why different | PHY | book stock | After saving, the book stock and the difference are shown. |

## 7. Money (app/finances/page.tsx)
| Field | Class | Filled from | Notes |
|---|---|---|---|
| Feed purchase: date, bag size, bags, cost per bag, flock | OBS | the feed product's default bag size (30 kg otherwise) | The bag size is a SUG. |
| Expense: date, category, description, amount, flock | OBS | – | Since #148, a retry key stops a double save. |
| Sale: date, customer, product, price, amount received | OBS / REF | the product list | The product is chosen from stock; the price is asked. |
| Stock adjustment: date, product, value | COR | – | Owner or manager only. |

## 8. Health (app/health/*, components/health/*)
| Field | Class | Filled from | Notes |
|---|---|---|---|
| Treatment: flock, product, dose, start, withdrawal days | OBS | – | The withdrawal end date is CALC from the start and the withdrawal days. |
| Test and case: flock, sample, result, notes | OBS | – | |
| Case board actions | OBS / COR | – | |

## 9. Suppliers (app/suppliers/page.tsx)
Name, contact, phone, WhatsApp, email, location, what they supply, notes: all OBS. This is reference data that other forms reuse (REF).

## 10. Configuration-only forms (not audited field by field)
Settings, account, password, two-factor, team and invites, farm setup, housing layout, feed settings and measures, cameras (Blink, Wyze, gateways), sensors and devices, Vision schedule and people, Studio and partner onboarding, AgriData admin, email templates. They hold reference data and preferences. They record no farm activity.

---

## Duplicate-entry report

Here "duplicate entry" means the same farm fact can be entered from two or more places. Where each place writes the same records through the same checks there is no hidden copy, but a farmer can still record the same event twice.

| Fact | Where it can be entered | Same records and checks? | Risk | 7b action |
|---|---|---|---|---|
| Birds that died or were culled | Record activity; Quick log; the daily flock check; the flock page "Birds died"; mortality correction | Yes. Each one writes `MortalityEvent` and is checked against the flock ledger. Retries are safe (`loss:` / `daily-died:` keys). | **High.** A loss recorded in the morning and counted again at the daily check becomes two losses, because each place has its own retry key. | The "already recorded for this flock on this day" notice on Record activity, the daily check and Feed used. A DB test covers `/api/day-records`. |
| Feed put out | Record activity; Quick log; Feed used; the daily flock check | Partly. Each writes `FeedUsage`, but **the daily check replaces an existing record for the same flock, date and feed type** instead of adding to it (KI-16). | **High.** Either double counting or a silent overwrite. | Notice added. The add-or-replace rule needs an owner decision (KI-16). |
| Live weight sample | Record activity; the daily flock check; the weights page | Yes. There is one record per flock, date, scope and live/dressed. | Low: a repeat updates the record. | The notice says so. |
| Eggs collected | Record activity; Quick log; the layers page | Yes. There is one collection per flock and date. | Low: a repeat replaces the collection. | The notice says so. |
| Live hens on a collection | Typed on every egg collection | No. The value is stored as typed and is not checked against the ledger. | **Medium.** A wrong hen-day % (KI-15). | Reported. Making it read-only needs an owner decision. |
| Water used | The daily flock check; the flock page water form | Yes. Both write `WaterReading` (`water:` key). | Low. | None. |
| Expense | Record activity; Quick log; Money | Yes. The retry key is there since #148. | Low. | None. |
| Feed purchase | Money; procurement | Yes. | Low. | None. |
| Farm, house, breed, production type, age | Asked once at flock creation, then reused (REF) | – | None found: no form asks for them again. | None. |
