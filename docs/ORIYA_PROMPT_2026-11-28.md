# Prompt for the Oriya side (28 Nov 2026)

Paste everything below the line into a Claude Code session opened in the **Oriya** repository.

---

You are working in the Oriya repository. Flockence (repo Darkside246/flockence, live at flockence.com) is the poultry farm app that Oriya bills for and links to. Flockence is already built for the three items below and is waiting on Oriya. Read `docs/notes/FLOCKENCE_ORIYA_BRAIN_API_2026-11-01.md` and the existing Flockence link code in this repo first, and reuse the signing helpers and Operator Mode plumbing already here. Change nothing outside these three items. Use a branch and a pull request, write tests for each item, and do not deploy.

## 1. Entitlement answer: add `plan`

Flockence asks Oriya which plan a farm is on.

- **Request:** `POST /api/public/flockence/entitlement`.
- **Body:** exactly `{"purpose":"flockence.entitlement.v1","farmId":"<flockence farm id>","businessId":"<oriya business id>"}`.
- **Headers:**
  - `X-Oriya-Timestamp`: Unix seconds.
  - `X-Oriya-Signature`: `v1=<hex HMAC-SHA256(FLOCKENCE_PLATFORM_SECRET, "v1:<timestamp>:<exact raw body>")>`.
- **Answer today:** `{"premium": true|false}`.
- **Change:** also return `plan`, one of `"FREE" | "STANDARD" | "PREMIUM"`. Keep `premium` for older Flockence versions: true for STANDARD and PREMIUM, false for FREE.
  - Example: `{"premium": true, "plan": "STANDARD"}`.
- **Mapping:** take it from the business's real billing plan, and define it in one place. A business with no Flockence plan, or a lapsed one, is `FREE`.
- **Speed:** Flockence waits at most 3 seconds and treats any error as "plan could not be verified". Keep the endpoint fast, with no outside calls.
- **Tests:**
  - each plan maps correctly
  - a bad signature or a timestamp more than 5 minutes off is refused
  - an unknown business is refused
  - the old `premium` field is still present

## 2. Vision daily report and on-request pen checks over WhatsApp (Vision phase 7)

Alerts already flow through `POST /api/public/farm/chicken-op/flock-snapshots`, and `/pen report` already works in Operator Mode. Add two things, with these exact contracts so Flockence can build its side to match.

### 2a. Flockence → Oriya: the daily report

- **Request:** `POST /api/public/farm/chicken-op/vision-reports`.
  - Signed the same way as `flock-snapshots`: the `X-Oriya-Key` link key id, `X-Oriya-Timestamp`, and `X-Oriya-Signature` with the farm's link secret.
- **Body (strict schema; refuse unknown fields):**

```json
{
  "type": "VISION_DAILY_REPORT",
  "eventId": "vision-report-<farmId>-<YYYY-MM-DD>",
  "farmDate": "2026-11-28",
  "occurredAt": "2026-11-28T07:00:00-04:00",
  "title": "Farm Vision report, 28 Nov",
  "status": "GOOD | ATTENTION | WARNING | CRITICAL | INSUFFICIENT_DATA",
  "summary": "one or two sentences, at most 400 characters",
  "markdown": "WhatsApp-ready text with *bold* headings and - bullets, at most 3500 characters",
  "counts": { "checks": 12, "openFindings": 3, "critical": 0 },
  "link": "https://flockence.com/vision"
}
```

- **Duplicates:** `eventId` is one-use. If the same `eventId` comes again, answer 200 with the earlier result and send nothing twice.
- **Sending:** send `markdown` over WhatsApp to the business's owners and managers who have Operator Mode enabled, using the existing Operator Mode delivery. Respect quiet hours and opt-outs.
- **Answers:**
  - 201 `{"sent": true|false, "recipients": <number>}`
  - 400 for a bad body
  - 401 for a bad signature
  - 409 for a business not on STANDARD or PREMIUM
- **Size:** keep only the report text and counts. No pictures are sent in this message.

### 2b. Oriya → Flockence: "check pen 1 now"

- **New command:** `/pen check <pen>` in Operator Mode. It asks Flockence to run a fresh camera check of that pen and replies with the result.
- **Request:** Oriya calls `POST {FLOCKENCE_URL}/api/integrations/oriya/vision-check`. Sign it exactly like the existing `pen-report` call, using the same key, headers and `requestId` format `oriya-<uuid>`.
- **Body:** `{"purpose":"flockence.vision-check.v1","farmId":"<id>","requestId":"oriya-<uuid>","pen":"Pen 1"}`.
- **What Flockence answers:**
  - **200:** the same `formatted` shape as `pen-report`, from the new check: `title`, `status`, `sections`, `markdown`.
  - **404:** the pen is unknown.
  - **409:** the pen has no camera.
  - **429:** the farm's daily Vision limit is reached.
  - **503:** the camera did not answer.
- Allow up to 90 seconds for the answer, and show "Checking Pen 1…" while waiting.
- Limit it to 6 checks per business per hour.
- Reply with the `markdown` text only. Never forward a picture or a camera name.

### Tests for item 2

- schema accept and refuse
- duplicate `eventId`
- plan gate
- the WhatsApp text stays within its length limit
- `/pen check` sends a correctly signed request and handles each Flockence status with a plain message

Add a short section to `docs/notes/FLOCKENCE_ORIYA_BRAIN_API_2026-11-01.md` with both contracts.

## 3. What the Flockence server needs from Oriya

The Flockence server has no Oriya link yet, and its operator has to set these in its `.env`. Do not put any secret in the pull request, a log or chat. Instead:

1. Make sure Oriya's admin screen for the business (Farm settings → Chicken Op link, or wherever it lives now) can create or show:
   - the link key id and secret (`ORIYA_LINK_KEY_ID`, `ORIYA_LINK_SECRET`)
   - the platform secret (`ORIYA_PLATFORM_SECRET` on Flockence, `FLOCKENCE_PLATFORM_SECRET` on Oriya)

   Each secret is shown once, with a copy button.
2. Confirm Oriya's public address for Flockence's `ORIYA_URL` (expected `https://oriya.si`).
3. Write a one-page checklist in `docs/notes/` for the operator. It covers:
   - which values to copy into Flockence's server `.env`: `ORIYA_URL`, `ORIYA_LINK_KEY_ID`, `ORIYA_LINK_SECRET`, `ORIYA_PLATFORM_SECRET`, `ORIYA_HOUSE`
   - `ORIYA_CAMERAS`, as `code=Flockence camera name` pairs. Oriya only ever sees the code.
   - which values go on Oriya: `FLOCKENCE_URL=https://flockence.com`, `FLOCKENCE_PLATFORM_SECRET`
   - how to test the link end to end once both are set

When done, report:
- the PR link
- the exact field names and status codes you implemented, in case anything differs from the above
- anything Flockence must change to match
