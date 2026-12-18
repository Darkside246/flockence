# 06 Intelligent suggestion system

Directive §10: remember what the farmer usually does and offer it, with no generative AI required, without ever
creating a record by itself. This document lists what Flockence already remembers, what is missing, a design that
fits the existing code, and the safeguards.

## 1. What Flockence already remembers (Verified)

| Memory | Where kept | Used by |
|---|---|---|
| Usual chick price, and each dealer's last price | farm setting + newest flock per dealer (`app/api/chick-prices/route.ts`) | New flock form |
| Usual bag size, feed counting unit, usual breed, feed warning days | `lib/farm-preferences.ts` (farm settings) | Feed forms, new flock form, briefing |
| Last flock, feed unit and measure used | browser storage (`flockence-feed-*`, `flockence-feed-unit`) | Feed used |
| Last water meter or tank | browser storage (`flockence-water-source`) | Daily check |
| Farm setup answers (parish → weather pin, usual breed) | `app/api/farm-setup/route.ts` (PR #205), fills empty settings only | Settings |
| Feed product ↔ supplier link | `FeedProductSupplier` | Feed purchase picker |
| The farm's own patterns: today vs the flock's recent days, weight heading, feed days left | `lib/flock-insights.ts`, `lib/farm-briefing.ts`, `/api/procurement` | Flock page, dashboard |
| Layer replacement timing | `lib/layer-planning.mjs` | Planning |

These follow good rules already: settings fill blanks and never overwrite, missing data is said to be missing, and the
briefing names the setting behind each warning.

**Gaps (Verified):** the new flock form shows `placeholder="e.g. 120"` but never the farm's own last number of birds
(`app/batches/page.tsx` line 87); the feed purchase form does not suggest the usual number of bags or the last price;
sales do not suggest the last price for a product or customer; medicine names are typed each time (`Treatment.productName`
is free text); browser-stored memories are lost on a new phone and are not shared between a farm's staff.

## 2. Kinds of value, and how each is shown

The directive asks to tell apart recent, frequent, predicted and verified values. Flockence will use four labels.

| Kind | Meaning | Shown as | Example |
|---|---|---|---|
| **Recorded** | A fact in the records | Plain value | "38 live birds" |
| **Last used** | The most recent value for this farm and context | Grey suggestion chip under the field, "Last time: 120" | Birds placed |
| **Usual** | The most common value over the last N records (mode, needs at least 3 records) | Chip "Usually: 10 bags (last 5 purchases)" | Feed bags |
| **Estimate** | Worked out from the farm's history or a reference | Chip with "estimate" and the method on hover | "Feed needed: about 1,050 kg (your last 3 cycles)" |

A suggestion never fills the field silently. Tapping the chip fills it; the field then looks like any typed value and
the person can change it. Suggestions are never shown for counts that must be observed (deaths, eggs collected, birds
counted): those are original observations (FORM_AUDIT classes OBS/PHY).

## 3. Design: one small suggestion service, deterministic

```
GET /api/suggestions?form=new-flock|feed-purchase|sale|treatment|expense&flock=…&product=…
  → { field: { value, kind: "last" | "usual" | "estimate", basis: "last 5 purchases", asOf: "2026-12-10" } }
```

- **Server-side, per farm.** Computed from the farm's own records with `farmId` from the session (never from the
  request), so another farm's data cannot appear and staff share the same memory. Replaces the browser-only memories
  above (kept as a fallback while offline).
- **Rules, not a model.** `last` = newest record; `usual` = mode of the last 5 (ties → newest), only if it occurs at
  least twice; `estimate` = the farm's own per-bird figure over its last 3 completed cycles × the new flock's birds. All
  pure functions in a new `lib/suggestion-rules.mjs`, tested without a database like the other `*-rules.mjs`.
- **Freshness.** A value older than 180 days is not offered (prices change); a price older than 60 days is offered with
  its date ("$58 on 3 Sep").
- **Role.** Suggestions follow the form's own role check: a farm hand who cannot see prices is not shown price
  suggestions (the same rule as the page).
- **Cost.** One indexed query per form open, cached per farm and form for a few minutes (PERFORMANCE_PRINCIPLES: caches
  keyed by farm, never shared).

## 4. Where suggestions apply first

| Form | Field | Kind | Basis |
|---|---|---|---|
| New flock | Birds placed | last, usual | last 3 flocks of the same production type |
| New flock | Hatchery / dealer, breed | last | newest flock |
| New flock | House | – | the empty house (from occupancy), not history |
| New flock | Cycle length (broilers) | usual | days from placement to final harvest over completed flocks; else the 42-day default |
| New flock | Expected feed for the cycle | estimate | kg per bird over the last 3 completed cycles × birds placed |
| Feed purchase | Product, supplier | last | newest purchase |
| Feed purchase | Bags, price per bag | usual, last (dated) | last 5 purchases of that product |
| Sale | Price per unit | last (dated) | newest sale of that product, to that customer if any |
| Expense | Category, payee | usual | last 5 of the description's first word |
| Treatment | Product name, supplier | last | previous treatments (list of names typed before) |
| Transport | Cost | last (dated) | same route |

**Medicine rule (directive §10):** the treatment form may suggest a product *name* already used on this farm so it is
spelt the same way. It never suggests a dose, a duration, a product for a symptom, or a withdrawal period; those stay
with the label and the vet. The withdrawal check that exists today (`/api/withdrawal-status`) is unchanged.

## 5. Safeguards (each maps to a §10 bullet)

| Safeguard | How |
|---|---|
| Editable | Suggestions are chips; the field stays empty until tapped. |
| Told apart from facts | Chip style and the words "Last time", "Usually", "Estimate". |
| Source shown | `basis` text on the chip ("last 5 purchases"). |
| Permissions | Same role check as the form; prices hidden from roles that cannot see them. |
| No other farm's data | `farmId` from the session; row security on the tables underneath. |
| No silent transactions | The endpoint is read-only (`GET`), and nothing is saved until the form is submitted. |
| Outdated values | Age limits in §3; dated price chips. |
| Dismissal | A small "×" hides that suggestion for this person and form for 30 days (stored per user). |
| Farmer control | A Settings switch "Suggest values from my records" (on by default), per person. |
| History is not advice | Chips never say "recommended"; estimates say "from your records". |

## 6. Measuring it

After release: share of new flocks and feed purchases saved with a chip tapped, and how often a tapped value is then
edited (a high edit rate means a bad suggestion). Counted per farm, without the values themselves.

## 7. Risks and disadvantages

A wrong "usual" can be accepted without thought (automation bias), so observed counts get no suggestions at all and
prices show their date. More fields with chips adds visual noise; chips appear only when there is a value to offer.
