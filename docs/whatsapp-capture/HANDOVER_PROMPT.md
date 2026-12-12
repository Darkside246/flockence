# Handover prompt: two-way WhatsApp farm records (Oriya Operator Mode ⇄ Flockence)

_Written 8 December 2026 from the owner's brief, a review of that brief against the live code of both repositories,
and the owner's decisions of the same day. The same file is copied into the Oriya repository at
`docs/implementation/FLOCKENCE_OPERATOR_MODE_CAPTURE_HANDOVER.md`. Progress is tracked in
`docs/whatsapp-capture/PROGRESS.md` (Flockence) and `docs/implementation/FLOCKENCE_OPERATOR_MODE_CAPTURE_LEDGER.md`
(Oriya)._

## 1. Goal

A farmer or worker can **record** farm activity and **ask about** their farm through WhatsApp, in plain words, with
Oriya's Operator Mode as the only way in. Information travels both ways:

- **Recording:** "3 died in House A, put out 2 bags, 950 eggs, 30 cracked" becomes checked, confirmed Flockence
  records, with nothing typed twice.
- **Knowing:** "How many birds in House A?", "How much feed is left?", a morning briefing, warnings, and a nudge
  when today's check is missing. Every answer comes from Flockence's own calculated figures and says how fresh it is.

Flockence keeps the farm records, checks, permissions, ledgers and calculations. Oriya keeps the conversation.

## 2. Owner decisions (8 December 2026)

1. **Claude does the work in both repositories.** A small, additive Flockence change is allowed. It adds signed
   capture routes, a draft store and published form definitions, and changes no existing record or route.
   Nothing is merged, deployed or migrated on a server without the owner's yes for that step.
2. **Team members use the farm's one WhatsApp number.** No team member gets their own Baileys connection. When a
   team member is added, their **name and WhatsApp number** are recorded. Every message from that number is then
   attributed to that person. A team member does not need an Oriya login: a crew member can be linked by name and
   number alone.
3. **Buttons must work on Baileys without risking the number.** Use native WhatsApp **polls** (one choice) for menus,
   with numbered text replies always accepted. Do not inject business or "bot" nodes to force
   `nativeFlowMessage`/`interactiveMessage` buttons (section 7).
4. **First release covers the five daily records** (daily flock check, mortality, egg collection, feed usage, water
   reading), plus questions, the morning briefing and missing-record nudges. Slaughter, health, treatments and money
   follow once the first release is proven on a real farm.

## 3. What already exists (verified 8 December 2026)

**Flockence (`Darkside246/flockence`, `main` 79588ef, live release 64222d1)**
- Signed Oriya link: `lib/oriya-link.mjs` `verifyOriyaSignature` (5-minute window over the exact body) and
  `lib/oriya.ts` `claimOriyaRequestId` (replay protection). Routes under `app/api/integrations/oriya/`: `provision`,
  `connection`, `resolve`, `pen-report`, `insights`, `warnings`, `push`, `camera-frames`. **None of them creates a
  farm record.**
- Retry keys (`submissionId`) on `mortality`, `daily-flock-check`, `feed`, `feed-usage`, `water-readings`,
  `bird-movements`, `slaughter`, `expenses` and `farm-transfers`.
- **Quick log** (`app/api/quick-log/route.ts`, `lib/quick-log-rules.mjs`): turns a note into *proposed* records and
  never writes; the person saves each through the normal route.
- Morning briefing helper (`lib/farm-briefing.ts`), early warnings (sent by Oriya), same-day records notice (#154),
  each farm's operation type (`FARM_PROFILE_V1`), the formula registry and the ledgers (Flockence 2.0, #174).
- Flockence `User` requires a unique email. A WhatsApp-only worker therefore lives in Oriya, not as a Flockence
  login. Attribution goes in the record's audit entry: `AuditLog.afterJson` with
  `via: "oriya-whatsapp"` and the worker's name.
- **No draft, prefill or form-definition interface exists.**

**Oriya (`Darkside246/WhatchatAI`, development branch `build/property-operations-os` b58221c)**
- `services/agricultureWorkerLinkService.ts` and `services/operator/farmWorkerWhatsAppService.ts`: a worker's own
  WhatsApp number is linked to the business's one connected number with a one-time code and a PIN.
  - Addresses are exact (rule 1209).
  - It is decided before the Sentinel, customer AI, webhooks or storage see the message.
  - Each message rechecks the link, the member, the business and the product.
  - The output is drafts only.
  - **Today a link needs an Oriya member (`userId`).**
- `services/agricultureCrewService.ts`: crew "with or without an Oriya account", with names and phones encrypted
  (migration 1550).
- Polls: sent by `queue/workers/outboundDispatchWorker.ts` (`payload.kind === 'poll'`). Votes are decrypted by the
  library with the kept `messageSecret` and recorded by `recordPollVote` from `messages.update` in
  `services/whatsappTenantConnection.ts`.
- Baileys is pinned to `github:doryani-ai/Baileys#4f263f0e`. Replacing Baileys is forbidden (Oriya `CLAUDE.md`).
- `agricultureFlockenceLedgerService.ts` (Oriya "as the one source of truth for the live count") is **legacy**:
  Flockence no longer calls it. Capture must never read or write Oriya's count. Flockence's ledger is the authority.
- Oriya CI is not running (GitHub billing). Run the focused vitest configs locally and report the exact commands.
- Next free Oriya migration: check `src/db/migrations/` (1670 on 4 December 2026). Never renumber a pushed one.

## 4. Architecture

```
Worker's WhatsApp ──► farm's one Baileys number ──► Oriya ingestion
   ──► worker classification (exact address, before any AI)          [existing]
   ──► Operator Mode capture skill (conversation state only)         [new, Oriya]
   ──► signed Flockence capture API                                  [new, Flockence]
         forms  · propose · drafts · check · save · ask
   ──► the same code the app forms use (ledgers, checks, retry keys) [existing, reused]
```

**Flockence owns:** form definitions, drafts (farm-scoped, under row security), checks, the change preview,
duplicate detection, saving and answers to questions. **Oriya owns:** who is talking, the conversation, polls and
text, which question comes next, and a pointer to the draft.

Because drafts live in Flockence, "Continue in Flockence" simply opens the draft in the app and "My unfinished
records" is the same list on WhatsApp and in the app. Nothing travels in a link.

## 5. Flockence capture API (signed, farm-scoped, on every plan)

All routes sit under `app/api/integrations/oriya/capture/` and follow `pen-report`:
- `x-flockence-farm` header, strict zod body, `purpose` literal
- `verifyOriyaSignature`, `claimOriyaRequestId`, rate limit
- `runAsFarm`, `Cache-Control: private, no-store`

Every request names the **actor**: `{ kind: "OWNER" | "MEMBER" | "CREW", ref, name, role }`. Flockence checks the
role against the same rules as the app (OWNER, MANAGER, WORKER, VIEWER, pen limits) and refuses VIEWER writes.

| Route | Does | Writes? |
|---|---|---|
| `capture/forms` | The published definitions for enabled forms: id, version, fields (REQUIRED / OPTIONAL / LOOKUP / DERIVED), units, ranges, choices (this farm's flocks, houses, feeds by friendly name), conditional questions, plain-words prompts. | No |
| `capture/propose` | A free-text note goes through Quick log's rules reader and comes back as proposed records plus the questions still open. | No |
| `capture/check` | Takes a filled form. Returns field errors, the **change preview** (for example "House A 1,000 → 997 birds"), the derived values, and possible duplicates (same flock, form and date). | No |
| `capture/drafts` | Create, read, list, update, cancel. Drafts are bound to farm, actor, form and version, expire, and never count as records. | Draft only |
| `capture/save` | Runs `check` again, then calls the **same shared function** the app route uses, with `submissionId` = the draft's id. Returns the record id and the audit id. A repeat returns the first result. | Yes |
| `capture/ask` | A fixed list of questions: birds by flock or house, feed left and cover days, eggs today or this week, losses this week, water today, withdrawal status, what's missing today. Each answer carries `asOf` and `recordedBy`. | No |

**Rules:**
- Where an app route's logic is inline, move it into a shared function first. The app route and `capture/save`
  must call the same code. Do not copy it.
- Dates are in the farm's time zone. Ask about entries made after midnight. When a message arrives late, the date
  the farmer stated wins.
- Units: bags use the feed product's `defaultBagKg`. Never assume 50 kg; if the bag weight is unknown, ask.
- Never save a calculated value as an observation. A suggested value is shown and confirmed, never assumed.
- Before saving, re-check the duplicate. If one exists, show it and ask: add to it, correct it, or cancel. Never
  pick for the farmer.
- Feature switch `ORIYA_CAPTURE` defaults to off. When it's off, every capture route answers 404.
- The draft table is additive SQL in `ops/postgres/`, under row security like every farm table. The owner applies it.

## 6. Oriya Operator Mode capture skill

**Who is talking**
- Use the existing worker link. **Extend it so a link can point to a crew member** (name and number, no Oriya
  login) as well as to a member.
- The owner adds a team member with a name and a WhatsApp number, and chooses the role the person records with in
  Flockence (WORKER by default, MANAGER, or OWNER).
- Keep the one-time code, the PIN and every rule-1209 address check.
- Removing a crew member or a member revokes the link at once.
- A message from an unlinked number never enters capture.
- If the owner's own Operator Mode chat records, the actor is OWNER.

**Conversation**
1. Understand the intent: record, ask, continue, or "show unfinished". Deterministic matching comes first; the AI is
   used only for a free-text note, and only to propose.
2. Recording, fast path: send the note to `capture/propose`, then ask only for what is missing.
3. Recording, guided path: when the farmer says "flock check", ask the form's questions one at a time.
4. Show the summary with Flockence's change preview, get an explicit **YES**, then `capture/save`. Report "saved"
   only when Flockence returns the record id.
5. Controls are always accepted as words or numbers: SKIP (optional fields only), SAVE (keep the draft), REVIEW,
   EDIT n, BACK, FINISH, CANCEL (draft only; never a saved record), HELP, and "show unfinished".
6. Saved records and drafts always look different. A draft never says "recorded".

**Asking:** match the question to one of `capture/ask`'s questions, send Flockence's answer with its "as of" time,
and never compute a farm figure in Oriya or in the AI.

**Nudges and briefing:** the existing Operator Mode reminders send "No flock check for House A today; reply 1 to
start". The morning briefing uses `lib/farm-briefing.ts` through `capture/ask`. Both are off unless the owner turns
them on for the farm.

**Who can see what:** a worker sees only their own drafts. The owner and managers can list them all.

**Takeover:** a human takeover always wins. Capture messages are never processed a second time by the customer AI.
Groups are ignored.

## 7. Menus on Baileys: polls, never forced buttons

- **Why not force buttons:** the published workarounds inject the `biz`/`interactive`/`native_flow`/`bot` binary
  nodes and wrap the message in `viewOnceMessage`. That imitates WhatsApp's official Business API client from an
  unofficial one. It breaks whenever WhatsApp changes the rendering, and makes the number look like a spoofed client:
  the very ban risk the owner wants to avoid. It also needs edits to the Baileys send path, which Oriya's rules
  forbid.
- **Use instead:**
  - **A poll with one choice** for any pick from 2–12 options, such as the flock, the record type, YES / EDIT /
    CANCEL, or SAVE / CONTINUE. Polls are an ordinary consumer feature, render on every current phone, and Oriya
    already sends them and reads the votes.
  - **Numbered text** ("reply 1, 2 or 3") alongside every poll, always accepted.
  - **Free numbers and words** for counts and amounts.
- **Poll rules:**
  - Option titles must be unique on the poll; append the house if two flocks share a name.
  - A vote is matched to the open question by the poll's message id. A vote on an old poll is ignored, with a
    reply saying so.
  - More than 12 options becomes pages or a typed search.
- **Safe sending:**
  - Reply only to messages the worker sent (no cold messages), and only within the conversation.
  - At most one poll per question.
  - Nudges only to linked team members who opted in, and at most once per record type per day.
  - Use the existing outbound queue and its rate limits.
- **Cloud API later:** the same form definitions are rendered as reply buttons (up to 3), lists (up to 10 rows in
  total, titles up to 24 characters) and Flows. There is one capture core. Each adapter has its own switch, all off
  by default: `ORIYA_FLOCKENCE_OPERATOR_CAPTURE_ENABLED`, `ORIYA_FLOCKENCE_CAPTURE_BAILEYS_ENABLED`,
  `ORIYA_FLOCKENCE_CAPTURE_CLOUD_API_ENABLED`. Never run Baileys and Cloud API on the same number at once.

## 8. Accuracy and safety rules

- No AI may invent a count, measurement, price, cause, treatment or withdrawal time. Numbers, dates, units, money
  and choices are parsed by code. The farmer's original words are kept beside every interpreted value and shown on
  REVIEW.
- Every save re-checks: the link is active, the person is still a member or crew member, the role, pen access, the
  farm link, the plan and the switch.
- Only typed, deterministic capture actions write. An AI tool call is never treated as an authorised write.
- Private farm records stay out of general AI prompts. The AI gets only the current question and the farmer's
  message.
- Drafts expire after 7 days by default; deletion is recorded. Saved records follow Flockence's existing rules.
- If the save result is unknown (for example a timeout), look it up by the draft id before retrying. Never create
  a second record because an acknowledgement was lost.
- **Eggs: one collection per flock per day.** When one is already recorded, `capture/check` lists `mode` as missing
  and returns a `question` with the numbers ("180 already recorded. Are these 120 extra (day total 300), or the
  corrected total for the whole day (120)?"). Oriya sends that as a two-option poll and never picks for the farmer.
  ADD sums every count, keeps the existing size split and puts the new saleable eggs under Ungraded; REPLACE warns
  that the size split is lost.
  - At save (slice 2), ADD is worked out again inside the flock lock from the record as it is then, not from the
    preview, so two workers adding at once both count.
  - `existingRecord.version` (the record's `updatedAt`) is sent back with the save. If the record changed since the
    check, the farmer sees the new day total again before it is saved.
  - ADD is not safe to repeat, so the retry key must be claimed in the same transaction as the update.
- Plan level (owner, 30 November 2026): WhatsApp recording and look-ups are free on **every plan, including Free**. The capture routes therefore have no `premiumFeatureResponse` gate. Pen reports, `/pen check` and the Vision daily report stay on Standard/Premium. Oriya Operator Mode is premium today, so these capture commands need a free tier in Oriya.

## 9. Order of work

| Slice | Where | What | Done when |
|---|---|---|---|
| 0 | both | Audit and this handover; progress files | written and pushed |
| 1 | Flockence | `capture/forms` and `capture/check` for the five daily forms, switch off by default, tests | CI green |
| 2 | Flockence | shared save functions, `capture/save` with retry keys and audit attribution, tests including duplicates and replay | CI green |
| 3 | Flockence | draft table (additive SQL, row security), `capture/drafts`, "unfinished records" in the app | CI green; SQL waits for the owner |
| 4 | Flockence | `capture/propose` (Quick log rules) and `capture/ask` | CI green |
| 5 | Oriya | crew-member links (name and number), the capture state machine, the Flockence client, polls with numbered text | focused vitest passes |
| 6 | Oriya | asking, nudges, briefing, "show unfinished" | focused vitest passes |
| 7 | both | rehearsal on a test farm and a test number, with the owner | owner sign-off |
| 8 | Oriya | Cloud API adapter | separate approval |

## 10. Definition of done (first release)

- A linked team member records the five daily records by note or by guided questions, confirms, and the records
  appear in Flockence, attributed to them, exactly once.
- Drafts can be paused, resumed, edited and cancelled; WhatsApp and the app show the same unfinished list; no draft
  is mistaken for a record.
- Questions are answered from Flockence's figures with an "as of" time.
- Farm isolation, roles and pen limits hold. Every write is checked again at save time. Replay and duplicate tests
  pass.
- All switches are off by default. Nothing is deployed or migrated without the owner.
