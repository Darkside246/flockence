# Flockence pen reports in Oriya

Use an authenticated WhatsApp Operator Mode session for the linked Oriya
business on the premium Flockence plan. In Farm Vision, a farm owner or
manager can select an existing pen before saving a camera or uploaded
inspection. Camera inspections use the saved farm camera assignment when available. Past unassigned inspections stay unassigned.

| Command | Result |
| --- | --- |
| `/pens` | List active pens and their references |
| `/pen report Pen 1` | Latest recorded assessment, its date, visible findings and checks |
| `/pen updates Pen 1` | Up to three inspections recorded for that pen |
| `/pen remind Pen 1 \| tomorrow at 8am` | Schedule a WhatsApp reminder in the business’s timezone |

Use a pen reference when more than one has the same name. These commands
fetch only the active business's linked farm at the time of the request.
The report labels the latest active batch health-check data as farm context.
It does not attribute those measurements to the selected pen. Missing
readings and inspections stay missing. Replies carry no camera addresses,
images, credentials or customer data. Oriya formats the recorded values
without sending the report to another AI provider. Reminders store a generic
request to check the pen. They use the existing Operator Mode reminder
delivery service and do not embed historical inspection findings.

For staging, deploy the matching Flockence and Oriya changes and rehearse
the existing assessment SQL from PR #13 against a restored database.
Configure the existing Oriya connection for the correct HTTPS Flockence
host and use a premium staging business with a ready farm link and an
authorized WhatsApp Operator Mode session. Verify a real reminder and a
downgraded business before production rollout.

## Early warnings on WhatsApp (Operator Mode)

Flockence works out early warnings from each active flock's daily records:
- water down 20% or more on the days before
- losses at twice the week's average or more
- feed put out down 25% or more
- a 32 °C day with losses above the week's average

The same warnings go by email to owners and supervisors who ticked **Farm alerts** on their Account page. Flockence does not send WhatsApp itself. Oriya fetches the warnings with the existing signed farm link and sends them from the authorised Operator Mode session.

`POST /api/integrations/oriya/warnings`
- **Headers:** `x-flockence-farm`, `x-oriya-timestamp` and `x-oriya-signature`, as for the pen report.
- **Body:**

  ```json
  { "purpose": "flockence.farm-warnings.v1", "farmId": "<farm>", "requestId": "oriya-<uuid>", "sent": ["WATER_DROP:<flock>:2026-12-01"] }
  ```

  `sent` holds the warning ids Oriya has already delivered; only new warnings come back.
- **Reply:**

  ```json
  { "version": 1, "kind": "FARM_WARNINGS", "preparedAt": "...", "warnings": [{ "id", "flock", "kind", "day", "severity": "CHECK|URGENT", "text", "why" }], "stillOpen": 0, "formatted": "..." }
  ```

  `formatted` is the ready WhatsApp text, urgent first. It is empty when there is nothing new.
- **Which warnings:** only warnings about the last two days. The analysis area is rebuilt when it is older than six hours.
- **Limits and plans:** 15 requests a minute per farm, with the same replay protection as the pen report. Free on every plan.

**Suggested Oriya side** (not yet built in Oriya):
- An Operator Mode command, `/warnings`.
- An optional check every 30–60 minutes that sends `formatted` when it is not empty, and remembers the ids it sent.
- Respect the business's quiet hours, except for `URGENT`.

## Setup guide on WhatsApp (Operator Mode)

`POST /api/integrations/oriya/setup-guide` gives Oriya the linked farm's setup guide: what to set up and record to get
the most out of Flockence, why each step matters and how to do it, ticked against the farm's own records. Flockence
does not send WhatsApp itself; Oriya sends `formatted` from the authorised Operator Mode session.

- Body: `{ "purpose": "flockence.setup-guide.v1", "farmId": "<farm>", "requestId": "oriya-<uuid>" }`, signed like the
  warnings route (`x-flockence-farm`, `x-oriya-timestamp`, `x-oriya-signature`). 10 requests a minute per farm; each
  `requestId` is accepted once.
- Reply: `{ version: 1, kind: "SETUP_GUIDE", preparedAt, guide, emailed, formatted }`. `guide.steps[].done` is `true`,
  `false`, or `null` when the step waits for a flock to be on the farm. `guide.next` is the three steps to do next.
- The first request also emails the guide once to the farm's owners who have a real email address (`emailed` says how
  many). Oriya sign-ins with an `@oriya.invalid` placeholder are never mailed. If no owner can be mailed yet, a later
  request or sign-up tries again.
- Suggested Oriya side (not built here): fetch and send the guide once when a farm is linked, and again when the farmer
  sends "guide". The steps and wording live in `lib/setup-guide-rules.mjs`.
