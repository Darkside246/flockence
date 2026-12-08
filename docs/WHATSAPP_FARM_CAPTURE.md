# WhatsApp farm capture for Flockence

**Status: design proposal for review. Not implemented or enabled.**  
**Date:** 8 December 2026  
**Flockence branch:** `design/whatsapp-farm-capture-2026-12-08`

## 1. Decision

Flockence remains the system of record. Oriya manages the WhatsApp conversation, collects answers and submits a typed, signed capture request to Flockence. Flockence validates the user's farm membership, role, pen access, references, business rules and duplicate protections before saving anything.

Do not create a second farm ledger in Oriya. Do not let a model write directly to Prisma. Do not accept a generic route name, arbitrary database model, arbitrary Prisma payload or client-supplied farm ID.

The same capture definitions drive two WhatsApp transports:

- **Baileys linked device:** guided chat, one question at a time. Use text and numbered choices as the guaranteed baseline. Use interactive buttons or lists only if the specific pinned Baileys build is verified to send and receive the relevant message type. It is not Meta's Cloud API and does not provide the official Flows experience.
- **Meta Cloud API:** native reply buttons, lists, WhatsApp Flows and approved templates where the official API supports them.

Both transports may be installed, but a given WhatsApp number/account has exactly one active transport at a time. Never attach Baileys and Cloud API as concurrent writers for the same number.

## 2. Entry menu

The top menu should be short and branch to a second menu. Do not try to squeeze the whole farm into one 10-row WhatsApp list.

**Main menu**
1. Daily flock work
2. Layers and eggs
3. Health and welfare
4. Feed, water and supplies
5. Slaughter and processing
6. Movements and transport
7. Money and sales
8. Tasks and farm notes
9. Reports and current figures
10. Help or speak to a manager

The menu is a navigation aid, not an authorisation grant. Every option is re-authorised against the linked Flockence user and current farm role before any record is read or changed.

### Branches

| Menu | Actions |
|---|---|
| Daily flock work | Daily flock check, bird loss, physical bird count / movement, weight sample |
| Layers and eggs | Egg collection, egg packing, layer stage change |
| Health and welfare | Health observation, open a health case, record a treatment, record a diagnostic test, enter a test result |
| Feed, water and supplies | Feed use, feed purchase, water meter / tank reading, physical feed-stock count, inventory receipt, manure / litter |
| Slaughter and processing | Slaughter dispatch, processing outputs, storage temperature |
| Movements and transport | Add birds, move birds between houses, farm transfer, transport event, transport expense |
| Money and sales | Expense, sale, feed purchase (also in supplies) |
| Tasks and farm notes | Create task, simple farm note |
| Reports | Flock count, feed balance, today's entries, weekly / current report |

A manager-facing **More records** branch may expose supplier maintenance, new flock setup and other reference-data operations after their schemas and permission rules are implemented. These are not part of the first worker-facing capture release.

## 3. Form catalogue: field requirements and treatment

Legend:

- **Required answer**: the WhatsApp flow must collect this when creating that record.
- **Optional answer**: ask only when relevant; permit Skip.
- **Lookup**: retrieve from this farm's existing Flockence records and offer a choice. Never ask the farmer to type an internal ID.
- **Derived / read-only**: display as a preview when useful, but do not ask the farmer to enter it.
- **Role restricted**: keep the same server-side role and pen restrictions as the Flockence screen.

Dates default to the farm's current local date, but remain editable where the existing Flockence endpoint allows historical dates. Time-zone handling must follow the farm setting, not the Oriya server's timezone.

### A. Daily flock work

#### A1. Daily flock check - `POST /api/daily-flock-check`

**Required answers**
- Flock / batch (farm-scoped lookup).
- Check date (defaults to today; historical date allowed by the route).

**Optional observations (never prefilled as farm facts)**
- Birds died: whole-number count, defaults to zero; if more than zero, optional reason.
- Birds culled: whole-number count, defaults to zero.
- Disposal method: buried, burned, composted, rendered or collected.
- Physical live-bird count, only when the worker actually counted the birds.
- Feed put into feeders: amount and unit, or a saved farm measure. The entered amount is not prefilled.
- Feed remaining, spilt and returned, only when physically weighed.
- Water used in litres, or a water meter / tank reading. If using a reading, ask for the source name; tank readings may include refill and other use.
- Average weight and number of birds weighed.
- Temperature, humidity, ammonia, litter condition, panting, wing-spreading and notes.

Counts for deaths and culling default to zero in the screen, but should be asked as a confirmation ("Any birds died or culled?") rather than represented as mandatory observations.

**Lookup / derived**
- Current flock and house.
- Calculated live birds from the flock ledger.
- Feed product, feed cost and stock context from existing records.
- Water used between meter / tank readings when a valid prior reading exists.
- Existing same-day records and warning that another entry may already exist.

**Important:** the physical live count is a human count, not the calculated live count. Ask whether it was physically counted; never copy the calculated number into the physical-count field.

#### A2. Bird loss - `POST /api/mortality`

**Required:** flock, date, positive whole number of birds, loss kind (DIED / CULLED / MISSING; default DIED).  
**Optional:** reason, notes, disposal method where supported.  
**Derived:** remaining live birds and ledger balance.  
**Role:** preserve pen-level restrictions and existing role rules.  
**Duplicate control:** inspect same-flock / same-date mortality before save. A different form's retry key does not prove that the real-world loss was not already entered.

#### A3. Bird addition or house transfer - `POST /api/bird-movements`

**Required:** flock, date, movement type (ADDITION / TRANSFER), whole positive bird count.  
**Required for TRANSFER:** source house and different destination house.  
**Optional for ADDITION:** source and cost.  
**Derived:** flock balance and house occupancy from the ledger.  
**Duplicate control:** submission ID plus a pre-save review of existing movements.

#### A4. Weight sample - `POST /api/weights`

**Required:** flock, date, sample size (whole positive count), average weight in kg.  
**Optional / policy-controlled:** individual weights or dressed-weight scope only where the existing form and route support them.  
**Derived:** sample validity against live birds on that date.  
Do not interpret a single bird's weight as an average for a flock unless the user explicitly says it is the sample average.

### B. Layers and eggs

#### B1. Egg collection - `POST /api/egg-collections`

**Required:** layer flock, collection date, total eggs collected.  
**Optional answers:** saleable count, dirty, cracked, broken, floor, rejected, household use, hatching, average egg weight, grade split and notes.  
**Lookup / derived:** live hens on the collection date come from the Flockence flock ledger. The server validates the layer type, Laying stage, placement date, egg arithmetic and withdrawal rules. Egg stock lots are created in the same transaction.

Never ask for the live-hen count as a manually entered answer. The December 3 form audit says this field is editable, but the current `app/api/egg-collections/route.ts` reads the ledger using `ledgerHensOnDate` and validates against that value. The endpoint is authoritative.

#### B2. Egg packing - `POST /api/egg-packs`

**Required:** egg grade (SMALL, MEDIUM, LARGE, EXTRA_LARGE, JUMBO or UNGRADED), packing date, pack size (whole number 1-60 eggs) and pack count (whole number 1-10,000 cartons).  
**Optional:** source layer flock, selling price per carton, best-before / review date, storage location and notes.  
**Lookup / derived:** available graded lots are selected and consumed by Flockence using its packing plan. The user does not type internal lot IDs. Total eggs required is pack size × pack count; Flockence checks stock and treatment withdrawal before saving. Packed-at time, output product, pack code and inventory movements are created by the server. The packing form must show the current available grade balance before confirmation.

#### B3. Layer stage change - `POST /api/layer-stage`

**Role:** OWNER / MANAGER only.  
**Required:** layer flock and valid next stage.  
**Optional:** effective date (defaults to today), reason and notes.  
**Lookup:** current stage and only permitted next stages.  
**Rule:** retain stage-history, date-order and egg-collection conflict checks.

### C. Feed, water and supplies

#### C1. Feed use - `POST /api/feed-usage`

**Required:** flock, date, amount and unit.  
**Optional / lookup:** feed product, saved measure, house/pen where permitted, notes.  
**Derived:** kg conversion, feed cost and stock impact from the product / purchase / measure records.  
**Duplicate risk:** high. Check the same flock, date and feed product before creating another entry. The daily-check path can replace an existing same-day record, so the bot must not silently submit a second number or guess whether it is an addition or correction.

#### C2. Feed purchase - `POST /api/feed`

**Required:** date, feed product or feed type, bag size in kg, number of bags and non-negative cost per bag.  
**Optional:** supplier and flock allocation.  
**Lookup / suggestion:** product's default bag size and supplier's saved price. Present these as suggestions; ask the user to confirm the current purchase values.  
**Derived:** total quantity and value; stock ledger update.  
**Duplicate control:** submission ID and confirmation summary.

#### C3. Water meter / tank reading - `POST /api/water-readings`

**Required:** source name and non-negative reading in litres.  
**Optional:** meter / tank kind, reading time (defaults now), associated flock, notes. For tanks, ask refill and other-use amounts only where relevant.  
**Derived:** consumption since the preceding valid reading. Never ask the user to calculate the interval usage.

#### C4. Physical feed stock count - `POST /api/feed-stock`

**Required:** feed type, physical quantity, unit and count date/time.  
**Optional:** feed product and reason for a difference.  
**Role / access:** Agridata permission gate applies. Do not expose this action to a WhatsApp identity that cannot pass the same access check.

#### C5. Inventory receipt - `POST /api/inventory`

**Required:** product name and positive quantity.  
**Optional:** unit, flock, weight, selling price, cost basis, storage location, lot code, packed date, use-by date, storage state and notes.  
**Role:** OWNER / MANAGER.  
**Rule:** this creates a receipt movement. It is not a general-purpose stock correction interface.

#### C6. Manure / litter record - `POST /api/manure`

**Required:** date and positive quantity.  
**Optional:** flock, material (default Poultry litter), unit (default kg), disposition (default STORED), sale amount, transport amount and notes.  
Confirm financial values before save.

### D. Slaughter, processing and storage

#### D1. Slaughter dispatch - `POST /api/slaughter`

**Role:** OWNER / MANAGER only. Preserve withdrawal checks.

**Required:** flock, date and positive whole-number birds sent.  
**Counts:** condemned, dead on arrival and refused-alive counts default to zero in the screen, but show and confirm them. If refused is greater than zero, refusal reason and disposition are required.  
**Derived suggestion:** slaughtered = sent - condemned - dead on arrival - refused. Require the user to confirm the result and reconcile every bird exactly once.  
**Optional:** live weight, dressed weight, dressed definition (carcass / with giblets), chilling completion time, notes and storage location. If dressed weight is supplied, its definition is required. The current form suggests a per-bird slaughter fee (default shown as 2.00) and calculates total slaughter cost from birds slaughtered; show the currency and require confirmation rather than silently reusing the default.  
**Conditional:** when stock-now is selected, require dressed weight, definition and storage location. If the store capacity check says it will not fit, require an override reason. Withdrawal checks remain authoritative.

#### D2. Processing outputs - `POST /api/processing`

**Role:** OWNER / MANAGER only.  
**Role:** OWNER / MANAGER only.  
**Required:** flock, an existing slaughter event for that flock and at least one output line. Each line requires product name, category (CARCASS, GIBLET, FEET, PART, BYPRODUCT or WASTE), positive quantity and unit.  
**Optional per line:** weight in kg and selling price. The current screen also supplies storage location, storage state (default CHILLED), packed date and use-by date as pack-level values; notes and lot code are supported by the API.  
**Lookup / derived:** existing product names, existing outputs for this slaughter event, slaughter quantity, storage locations and withdrawal status. The component suggests whole-chicken and feet quantities based on slaughtered birds; display them as suggestions and require confirmation. Existing product lines cannot be duplicated.  
**Rule:** processing requires an existing slaughter event and must not be presented as a new slaughter form.

#### D3. Storage temperature - `POST /api/storage-temperature`

**Required:** configured storage location and temperature in °C.  
**Optional:** reading date/time, measured-by name and notes.  
**Lookup:** active storage locations and their temperature limits. Flockence calculates the assessment.

### E. Health and welfare

#### E1. Health observation - `POST /api/health/observations`

**Required:** symptom and observation date/time.  
**Optional:** flock, linked case, category, affected count (default 1), severity (default MODERATE), notes, temperature, humidity, water change, feed change, ventilation issue, bedding issue and photo evidence.  
**Rule:** this is an observation, not an AI diagnosis. Never ask Oriya to infer or invent a disease, dose or treatment.

#### E2. Health case - `POST /api/health/cases`

**Required:** title.  
**Optional:** flock, summary, severity, confidence, affected count, deaths count, suspected cause, isolation recommendation, movement restriction, notes and notifiable flag.  
**Derived:** initial guidance may recommend isolation / movement restrictions. Show the recommendation and require confirmation where a human decision is needed.

#### E3. Treatment - `POST /api/health/treatments`

**Role:** OWNER / MANAGER only.  
**Role:** OWNER / MANAGER only.  
**Required:** treatment product name and start date/time.  
**Optional:** flock, linked health case, active ingredient, reason, end date/time, dose text, route, frequency, duration days, withdrawal days (whole number 0-3,650), veterinarian, instructions and notes. Status is assigned by the existing treatment logic.  
**Derived:** clearance time is calculated by Flockence using treatment timing, including the end of the last dose where provided. Never accept a WhatsApp-entered clearance date or let a message override a withdrawal blocker. Treatment records can cause existing layer egg lots to be condemned for sale during a withdrawal period, so the final summary must make this consequence explicit.

#### E4. Diagnostic test - `POST /api/health/tests`

**Required:** test name and test date.  
**Optional:** flock, health case, laboratory, sample type/count, status, result summary, confirmed condition, report reference / URL and notes.  
**Result update:** select an existing pending test, then record NEGATIVE / POSITIVE / INCONCLUSIVE plus summary, confirmed condition and reference. Do not make up a result or treat a pending result as confirmed.

#### E5. Health case actions - `PATCH /api/health/cases`

Adding a note or monitoring update may be available to a record-authorised worker. Escalating, resolving, closing, reopening or reporting must follow `ACTIONS_NEEDING_MANAGER` and the existing case lifecycle. Keep these as separate actions, each with its own confirmation summary.

### F. Movements and transport

#### F1. Farm transfer - `POST/PATCH /api/farm-transfers`

**Access:** Agridata gate.  
**Dispatch required:** kind (BIRDS / FEED), date, positive quantity; optional external flag, counterpart, notes, flock for birds, unit, feed product/type.  
**Receive required:** transfer reference, date and received quantity; optional reason, flock / feed and notes.  
**Cancel required:** reference and reason.  
**Confirm return required:** reference, positive quantity and date.  
Do not treat a transfer as an ordinary within-farm house move.

#### F2. Transport event - `POST /api/transport-events`

**Required:** type and departure date/time. Accepted types: CHICK_DELIVERY, LIVE_BIRD_TO_PROCESSOR, LIVE_BIRD_MARKET, PROCESSED_MEAT, EGG_DELIVERY and OTHER.  
**Conditional for LIVE_BIRD_TO_PROCESSOR:** flock, linked slaughter event, arrival time, birds loaded and birds arriving alive. Dead-on-arrival count is reconciled against the slaughter event. Only one processor trip may be linked to a slaughter dispatch.  
**Optional:** arrival time, origin, destination, carrier, vehicle, driver name, crate count, loaded / arrived / dead-on-arrival counts where valid, distance, journey duration if arrival is not entered, ambient temperature, feed-withdrawal hours, water availability, welfare-check result, sanitation result and notes. When arrival is entered, journey duration is calculated.

#### F3. Transport expense - `POST /api/transport`

**Required:** date and purpose.  
**Optional:** flock, distance, fuel cost, other cost, actual cash, economic cost, allocation method and allocation percentage.  
Do not infer cost or distance from a message such as "went to the processor" without the user supplying it.

### G. Money and sales

#### G1. Expense - `POST /api/expenses`

**Role:** OWNER / MANAGER only.  
**Required:** date, category, description and positive amount in the farm currency.  
**Optional:** flock, supplier, economic-cost flag and allocation method where supported.  
**Rule:** capture the currency from the farm, not the sender's locale. Convert major currency units to integer minor units server-side. Confirm a summary before saving.

#### G2. Sale - `POST /api/sales`

**Role:** OWNER / MANAGER only.  
**Required:** sale date and at least one item. Each item requires positive quantity and non-negative unit price.  
**Item choice:** choose either an available inventory item (with stock) or a live-bird source flock where supported; do not accept user-typed internal IDs. Description defaults from the product where available.  
**Optional / conditional:** customer name, item description, batch / flock, inventory item, weight, amount received. A live-bird sale must use whole birds.  
**Lookup:** available stock, product, source flock and farm currency.  
**Derived:** line totals, sale total, paid / partial / unpaid status and inventory / bird ledger movement.  
**Rule:** owner / manager access, stock availability and treatment withdrawal checks remain authoritative. Require confirmation of each sale line and the amount received before saving.

#### G3. Other finance and procurement

Feed purchases are in C2. Transport expenses are in F3. Any bedding, utilities, recurring expenses or supplier invoices discovered in the final form sweep must be given their own typed capture schema. Do not map them into generic `Expense` records if the source form writes a different ledger.

### H. Tasks, suppliers and setup

#### H1. Task - `POST /api/tasks`

**Required:** title.  
**Optional:** description, due date, flock and priority (LOW / MODERATE / HIGH / URGENT; default MODERATE).  
**Rule:** completing or reassigning an existing task is a separate update, not an initial task capture.

#### H2. Supplier

Supplier reference form requires a name. Optional fields are category, phone, WhatsApp, email, business name, contact person, location, products supplied and notes. It uses `SETTINGS_ROLES`, not generic worker permission. An existing supplier with the same name is returned instead of duplicated. Confirm whether the user intended to select or update the existing supplier before creating or editing anything.

#### H3. New flock setup

**Role:** OWNER / MANAGER only.  
**Required:** flock name, positive whole-number initial bird count, and at least one of start date, hatch date or purchase date.  
**Optional:** production type (BROILER / LAYER), species (defaults CHICKEN), layer stage (defaults CHICK for layers), breed, strain, sex, hatchery, source lot, placement quality, placement notes, placement house, purchase date, age at purchase in weeks, supplier or new chick-dealer name, chick cost, target slaughter age (defaults 42 days), target live weight, expected slaughter setting and slaughter decision mode.  
**Lookup:** supplier must belong to this farm. Any default value or existing dealer match must be shown and confirmed. Flock creation also creates the initial bird-count record and, for layers, an initial layer-stage event. The current route does not accept a free-standing batch ID or house ID from WhatsApp.

**Not in first release:** creating a new flock, changing housing / pen configuration, feed measure definitions, staff roles, cameras, sensors, farm settings, password / 2FA and account configuration. These alter reference, security or access configuration rather than simply record a farm observation. Build separate manager/owner-only flows after dedicated audits.

## 4. Fields the bot must not ask twice

| Value | Correct behaviour |
|---|---|
| Farm ID / business ID | Resolve from the signed Oriya link on the Flockence server. Never ask or accept from the WhatsApp user. |
| User ID / role | Resolve the verified Oriya member to the Flockence user. Re-check membership and role on every write. |
| Flock ID / product ID / store ID | Fetch this farm's own options and return opaque option IDs behind friendly labels. |
| House | Display from the selected flock / ledger. Do not ask again unless the specific movement needs from/to houses. |
| Live birds | Read from Flockence ledger for selected date. |
| Live hens | Read from the same Flockence ledger for the egg collection date. |
| Feed stock and cost | Derive from the feed ledger and purchases. |
| Water consumption | Calculate from consecutive valid readings. |
| Egg saleable balance | Validate / calculate from the full egg-grade split. |
| Slaughtered count | Suggest from sent less rejected categories; user must confirm. |
| Withdrawal end date | Calculate in Flockence. It is never a user-entered override. |
| Amount conversions | Convert using the farm currency and saved unit / measure definitions. |

Remembered values are suggestions only. Amounts, physical measurements, counts and money must never be silently prefilled from a previous record.

## 5. Conversation contract

Every capture is a stateful, resumable conversation bound to:

- farm binding;
- authenticated Flockence user;
- exact WhatsApp account and sender identity;
- Flockence form ID and schema version;
- conversation / chat ID;
- unique capture ID and request ID;
- created and expiry times;
- answers and field provenance (typed, menu-selected, confirmed suggestion, server lookup);
- state: IN_PROGRESS, REVIEW_REQUIRED, CONFIRMED, SAVED, CANCELLED, EXPIRED or FAILED.

Rules:

1. Ask one field at a time in the Baileys route, but allow multi-field Flow screens in the official route.
2. Validate every answer against a strict typed schema as it arrives.
3. Provide Back, Skip when optional, Cancel and Help commands.
4. Show a complete read-back before saving, including date, flock, quantities and financial totals.
5. Require a deliberate confirmation. For any operation that changes stock, bird counts, money, treatment or withdrawal, require an explicit final Confirm action. A plain ambiguous acknowledgement is not enough.
6. Do not use an LLM as the parser for numeric IDs, money, counts, dates, medication names or status codes. Deterministic parsers and server lookups own these values.
7. An AI may explain a field or help the farmer find the right form, but it cannot fill or confirm a farm fact on the farmer's behalf.
8. If the user leaves and returns, resume only the same authorised draft after re-checking the identity and role. Drafts expire after a configured period; show expiry clearly.
9. Media evidence is optional and separately screened. A photo does not become a saved record just because it was sent.

## 6. Oriya-to-Flockence API boundary

Add purpose-specific signed integration endpoints. Do not expose Flockence browser cookies or a general-purpose service token to WhatsApp.

Proposed endpoints:

- `GET /api/integrations/oriya/whatsapp/options?formId=...`: returns the minimum farm-scoped options required by that form, plus the Flockence schema version and current role capabilities.
- `POST /api/integrations/oriya/whatsapp/captures`: validates and saves one confirmed capture, or returns a structured validation error.
- `GET /api/integrations/oriya/whatsapp/captures/:requestId`: retrieves the outcome for safe retry / reconciliation, not a general record search.

Requests are signed using the existing per-farm Oriya link secret and the existing five-minute HMAC protocol. The farm is derived from a verified business-to-farm binding; the user is mapped from a verified Oriya member identity to the existing Flockence user record. Neither `farmId`, `userId`, role nor a route path is trusted from the request body.

Suggested strict payload:

```json
{
  "protocol": 1,
  "requestId": "oriya-capture-<unique>",
  "businessId": "<verified Oriya business UUID>",
  "oriyaUserId": "<verified Oriya member UUID>",
  "captureId": "<unique conversation capture>",
  "formId": "daily_flock_check",
  "schemaVersion": 1,
  "occurredAt": "2026-12-08T10:15:00-04:00",
  "payload": {
    "batchId": "<opaque farm-scoped Flockence option>",
    "date": "2026-12-08",
    "diedCount": 0,
    "culledCount": 0
  }
}
```

That body is illustrative, not a complete endpoint schema. Each `formId` must have its own strict Zod schema and explicit handler. Unknown fields, unknown form IDs, cross-farm references and invalid role / pen access are rejected.

Preferred write implementation: refactor the existing route write logic into reusable server-side domain services and call those services from both the browser route and the signed capture route. Do not copy business rules into Oriya and do not create a second implementation of the flock, feed, inventory, egg or withdrawal ledgers.

Every request ID is idempotent. Persist its payload hash and final result under the farm boundary. A repeated matching request returns the first result. The same request ID with a different body returns a conflict. A timeout after the write is an unknown outcome until Flockence is queried by request ID; never blindly submit a second write.

## 7. Authentication and authorisation

- Link each WhatsApp sender to an actual Oriya member through the existing worker enrolment / exact identity mechanism, then map that member to a Flockence user through the verified farm binding.
- Reuse the existing code + PIN model for workers where applicable. Never trust a WhatsApp push name, a display name, a raw message's claimed phone number or a numeric-looking LID as identity.
- Re-check the current membership, Flockence role, product entitlement and pen access on every read and write.
- Enforce OWNER / MANAGER restrictions for slaughter, processing, treatment, sales, inventory receipt and reference-data changes.
- Enforce Agridata access for farm transfers and physical feed-stock reconciliation.
- If a member is removed, role changed, phone identity conflicts or PIN session expires, stop the workflow and do not save.
- Keep capture answers out of general AI prompts, public webhooks, ordinary diagnostic logs and analytics. Persist only under Flockence's existing privacy, retention and audit model.

## 8. Provider separation and kill switches

The adapters are separate from the capture engine. Suggested independent flags:

| Switch | Purpose |
|---|---|
| `FLOCKENCE_WHATSAPP_CAPTURE_ENABLED` | Global kill switch for all WhatsApp-to-Flockence record capture |
| `ORIYA_FLOCKENCE_CAPTURE_BAILEYS_ENABLED` | Baileys capture adapter only |
| `ORIYA_FLOCKENCE_CAPTURE_CLOUD_API_ENABLED` | Official Cloud API capture adapter only |

The first gate must be off by default. Each provider gate is also off by default. A farm may disable capture without disconnecting its ordinary WhatsApp chat. An administrator can turn one adapter off without uninstalling the other.

Per WhatsApp account, store a single active connector enum: `BAILEYS_LINKED_DEVICE` or `META_CLOUD_API`. Provider switching must be explicit, auditable and blocked while a capture is in progress. Do not run both providers as simultaneous writers to one number.

When removing a provider, disable its gate, stop its inbound handler and outbound sender, revoke credentials / sessions using that provider's documented process, remove provider-specific credentials, and retain Flockence farm records and audit history. Do not delete shared capture definitions or records.

## 9. Rollout and acceptance tests

1. Complete the remaining form-to-route audit and freeze a versioned capture schema for each enabled form.
2. Implement the Flockence signed endpoint and reusable service layer. Test farm binding, user mapping, role/pen checks, request replay and cross-farm rejection.
3. Implement the Oriya provider-neutral workflow state machine and the Baileys guided-chat adapter, initially on a test farm and test WhatsApp number.
4. Run Baileys in a visibly unofficial linked-device mode. Get legal review of the terms / account restriction risks before commercial use.
5. Add Cloud API onboarding, verified webhook handling, template management and Flow definitions as a separate adapter. Confirm the current Cloud API phone-number migration/coexistence options before switching a production number.
6. Pilot with read-only options first, then low-risk capture forms, then stock / finance / health after acceptance.

Release blockers:

- No data can cross farm boundaries.
- No sender can impersonate another Flockence member.
- A repeated request cannot create a second record.
- A mismatched idempotency key cannot silently return another record.
- An ambiguous result is reconciled before retry.
- Existing endpoint validation and ledger side effects remain intact.
- Existing manual forms continue to work.
- Worker, manager and owner tests prove the same access boundaries as the app.
- Baileys and Cloud API can each be independently disabled and the unused adapter can be removed without affecting the shared capture schemas or farm records.

## 10. Audit limits before enabling all forms

The current `docs/flockence-modernization/FORM_AUDIT.md` is the baseline for the December 3 form audit. The current source routes were also inspected for mortality, feed purchases, water readings, egg collection, bird movements, slaughter, processing, health observations, health cases, diagnostic tests, manure, tasks, transport, storage temperature, inventory and sales.

The following still need an exact latest-component-to-route field parity pass before their WhatsApp form is enabled: every sale-item variant, supplier maintenance, flock creation, any unreviewed transport UI details, and finance / equipment / biosecurity forms not in the baseline activity audit. The API endpoint list is broader than the current activity audit. A form must remain hidden until its required-field schema, permission and side effects have all been checked. Egg packing and layer-stage route requirements have since been checked directly in their current API handlers; retain component-level acceptance tests before turning those workflows on.

The December 3 audit also records two existing duplication hazards that must be surfaced before saving: mortality may be entered through more than one form on the same day, and daily feed-use can replace an existing same-day record. The WhatsApp workflow must query existing records and ask the user to review, not choose automatically between append, replace or correction. The current expense route is OWNER / MANAGER only. The layer stage, treatment, slaughter, processing, sale, inventory and new-flock routes also apply explicit role restrictions; supplier maintenance uses SETTINGS_ROLES.
