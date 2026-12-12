# WhatsApp capture: progress (Flockence side)

The plan is in [HANDOVER_PROMPT.md](HANDOVER_PROMPT.md). The Oriya side is tracked in Oriya's
`docs/implementation/FLOCKENCE_OPERATOR_MODE_CAPTURE_LEDGER.md`. Statuses: NOT STARTED, IN PROGRESS, BLOCKED,
TESTING, VERIFIED. VERIFIED needs recorded evidence.

| Slice | What | Status | Evidence |
|---|---|---|---|
| 0 | Audit and handover | VERIFIED | handover section 3, checked against `main` 79588ef and Oriya b58221c on 2026-12-08 |
| 1a | `capture/forms` and `capture/check` for mortality and feed usage | TESTING | `tests/capture-forms.test.mjs` 10/10, full `npm test` 680/680, typecheck clean, locally on 2026-12-08; CI on the PR |
| 1b | Egg collection and water reading definitions and checks | TESTING | `tests/capture-forms.test.mjs` 16/16, full `npm test` 686/686, typecheck clean, locally on 2026-12-08; CI on the PR |
| 1c | Daily flock check definition and check | NOT STARTED | |
| 2 | Shared save functions, `capture/save` | NOT STARTED | |
| 3 | Draft table, `capture/drafts`, unfinished list in the app | NOT STARTED | |
| 4 | `capture/propose`, `capture/ask` | NOT STARTED | |

## Log

- **2026-12-08:** handover written; branch `feat/whatsapp-capture-contract` from `main` 79588ef. No deployment.
- **2026-12-08, slice 1a:**
  - **Files:** `lib/capture-forms.mjs` (published definitions and the answer check, no database), `lib/oriya-capture.ts`
    (switch, signature, request id, rate limit, farm scope, actor role, farm choices), and the routes `capture/forms`
    and `capture/check`.
  - Neither route writes, and a test proves it.
  - `check` returns the change preview: birds before and after from the flock ledger, and kg from the feed conversion.
    It also returns records already on that day.
  - A bag with no known weight is asked about, never guessed.
  - Off unless `ORIYA_CAPTURE=on`. No premium gate, because WhatsApp recording is free on every plan.
  - VIEWER is already refused. Pen limits for MEMBER actors are applied in slice 2, at save time.
- **2026-12-08, slice 1b:**
  - **Eggs (`egg-collection` v1):** layer flocks only. The farmer gives the total and any dirty, cracked, broken,
    floor, rejected, house or hatching eggs; a skipped kind counts as 0 and the prompt says so. Saleable eggs are the
    remainder and are saved as Ungraded (the size split stays in the app).
  - `check` uses the egg route's own rules: the Laying stage on that day, live hens from the flock ledger, and
    `validateEggCollectionInput`. It warns about a medicine withdrawal and about more than two eggs a hen.
  - **Found:** saving a second collection for the same flock and day REPLACES the first, size split included.
  - **Solved:** a new `mode` answer (ADD or REPLACE, no default). When the day already has a collection, `check` lists
    `mode` as missing and returns a two-option `question` with both day totals. ADD (`addEggsToDay`) sums every count,
    keeps the size split and puts the new saleable eggs under Ungraded; the result passes `validateEggCollectionInput`.
    Save-time rules for slice 2 are in handover section 8. Tests 16/16, full `npm test` 686/686, typecheck clean.
  - **Water (`water-reading` v1):** the farm's meters and tanks are offered by name (a new name is allowed); top-ups
    and other use only for a tank; the reading time needs its time zone and cannot be in the future. `check` previews
    the litres used since the last reading, with the app's arithmetic, and readings within an hour of the same time.
