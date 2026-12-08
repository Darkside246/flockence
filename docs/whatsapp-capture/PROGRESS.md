# WhatsApp capture: progress (Flockence side)

The plan is in [HANDOVER_PROMPT.md](HANDOVER_PROMPT.md). The Oriya side is tracked in Oriya's
`docs/implementation/FLOCKENCE_OPERATOR_MODE_CAPTURE_LEDGER.md`. Statuses: NOT STARTED, IN PROGRESS, BLOCKED,
TESTING, VERIFIED. VERIFIED needs recorded evidence.

| Slice | What | Status | Evidence |
|---|---|---|---|
| 0 | Audit and handover | VERIFIED | handover section 3, checked against `main` 79588ef and Oriya b58221c on 2026-12-08 |
| 1a | `capture/forms` and `capture/check` for mortality and feed usage | TESTING | `tests/capture-forms.test.mjs` 10/10, full `npm test` 680/680, typecheck clean, locally on 2026-12-08; CI on the PR |
| 1b | Egg collection, water reading and daily flock check definitions and checks | NOT STARTED | |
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
