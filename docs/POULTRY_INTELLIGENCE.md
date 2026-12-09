# Flockence and Oriya poultry intelligence

## Audit scope

Flockence review starts from `524e222` in [PR #12](https://github.com/Darkside246/flockence/pull/12), stacked on the archive and database work in [PR #11](https://github.com/Darkside246/flockence/pull/11). Neither draft is evidence of a live deployment. Flockence owns the farm, health, production, camera and evidence records. Continue using its server-side farm context, camera workers, private media, and database controls. The domestic camera path already supports Blink and RTSP snapshots and HLS live view. Edge gateway ingestion supports authenticated uploads. Scheduled Blink archival and the restricted database runtime are in the stacked drafts.

The Oriya integration branch `build/property-operations-os` matched GitHub revision `54aa129b` during this audit. The default branch `main` pointed at `a8c8512` and did not contain the same integration. The reviewed service takes per-farm signed checks and bounded Blink frame batches, uses Oriya’s AI gateway with the business ID for vision, discards raw frames after analysis, and retains encrypted check payloads. The integration tests cover wrong signatures, replay, image screening and strict inputs. Flockence remains the source of truth for operational records. The current contract does not expose the new assessment model to Oriya. Preserve the existing routes and add a separate versioned capability with tool permissions and metering when both repos can be tested together. [Flockence integration contract](https://github.com/Darkside246/flockence/blob/feature/camera-farm-vision/docs/ORIYA_LINK.md)

The ChickenOp Executive Summary was referenced in the brief but did not accompany it. I reviewed the attached PoultryFI paper using its published version. [PoultryFI paper](https://arxiv.org/html/2510.15757v1)

## Repository comparison

| Source | Verified in source | What Flockence can use | Limits and reuse decision |
| --- | --- | --- | --- |
| Poultry Farming Management System | PHP management screens and a MariaDB export with accounts, sales, eggs, feed and operational ledgers | Group the existing daily-round inputs into a faster mobile workflow | The repository has no clearly identified application license. Keep Flockence’s existing farm-scoped model and avoid importing this schema or code. [Database structure](https://github.com/Musanza/Poultry-farming-management-system/blob/main/pofarms/database/pofarms_db.sql) |
| OvoMatrix showcase | Static JavaScript simulates barn telemetry and grid failover. The source tree contains the showcase and protocol descriptions | Design a sensor state model with last-seen timestamps, persistent outages and acknowledgement | Public showcase is MIT and does not contain the edge control implementation. Validate any hardware integration independently and keep automatic actuation outside this scope. [Simulator source](https://github.com/ellsimohammed8-prog/OvoMatrix-v8.2-Showcase/blob/main/assets/js/interactive-demo.js) |
| ChickenSim | NetLogo agents model feeding, drinking, hunger and movement in a configurable environment | Prototype feeder and drinker planning scenarios and compare layouts under explicit assumptions | MIT. Simulation is useful for scenario testing and does not provide labeled camera footage. Represent results as simulated estimates. [NetLogo source](https://github.com/amirivojdan/ChickenSim/blob/main/ChickenSim.nlogo) |
| Farmers Connect | Supabase Edge Function has AI quotas and text streaming. SQL migrations and security tests exercise tenant boundaries. Feed calculations have unit tests | Use consent and scoped context for AI, improve low-bandwidth entry, and add farm-safe reminders | The repository does not show a clear application license. The mobile-first flow informs Flockence UX. Build offline sync with its own idempotency and conflict handling. [AI endpoint](https://github.com/ndereba2business-glitch/farmers_connect/blob/main/supabase/functions/clucky/index.ts) · [Database tests](https://github.com/ndereba2business-glitch/farmers_connect/blob/main/supabase/tests/security.sql) |
| Agrimetrics | MySQL queries calculate financial and operational scorecards, and one query uses relative FCR and mortality thresholds. The dataset is synthetic | Build cohort comparisons at equivalent ages from Flockence’s recorded batches and label missing or weak baseline data | MIT. A chosen sample-relative cutoff is a prototype heuristic. Fit and validate thresholds by farm, production type and age before alerting. [Analysis SQL](https://github.com/e-arotiba/agrimetrics/blob/main/sql/02_analysis_queries.sql) |
| ChickenVerse | Detection and segmentation notebooks use ChickenDet. ChickenAct includes both farm-held-out and random-split evaluation code | Keep the existing noncommercial research evaluation, measure performance by held-out farm, and track accuracy with camera, age, lighting and occlusion slices | Dataset is CC BY-NC-SA 4.0. Research datasets and derivative weights stay separate from customer deployments unless cleared. Action clips are distinct from frame-level trajectories. [Benchmark source and release terms](https://github.com/amirivojdan/ChickenVerse) |
| PoultryFI | Paper describes separate camera-placement, synchronized sensing, alerting, forecasting and egg-counting modules | Start with evidence quality and synchronized observations. Evaluate a camera layout and an egg-counting station locally before expanding | Results are reported for the paper’s deployment conditions. Separate replication by farm and hardware from the supporting design research. [Methods and limitations](https://arxiv.org/html/2510.15757v1#S6) |

## First implementation slice

Flockence stores a versioned snapshot assessment on the existing health observation and links it to the existing private photo. It records the configured model, acquisition source, inspection focus, visible findings, evidence and checks. Each category starts as unobserved. A warning or critical finding stays visible when other categories lack evidence. Results are model observations for human review. There is no numerical risk score in this slice.

The historical comparison endpoint uses the signed-in farm. It requires two versioned assessments with the same recorded camera name and provider, model, inspection focus and batch. It compares categories with evidence in both records. Recorded names are all the current worker contract supplies. A stable camera identity, fixed in the camera-to-pen assignment, is required before treating camera replacement or relocation as longitudinally equivalent. Existing observations remain readable. Older entries have no structured categories to compare.

The nullable `HealthObservation.visionAssessment` field inherits existing PostgreSQL row security. Follow the [production database baseline procedure](./PRODUCTION_DATABASE_MIGRATION_BASELINE.md). Review and apply `ops/postgres/add-vision-assessment.sql` against a restored staging database before attempting a deployment. Verify row grants, older observations, signed-in camera capture, report export and both sides of any future Oriya change. The CI schema push is only for a disposable database.

## Controlled implementation order

| Phase | Deliverable | Completion evidence |
| --- | --- | --- |
| 1. Source and architecture review | This matrix, camera and data boundaries, known blockers | Review the missing ChickenOp summary and verify live service revisions before claiming live coverage |
| 2. Assessment foundation | Versioned evidence and matched snapshot comparison first, then stable camera and pen assignment, reviewed labels and model registry | Cross-farm role tests, authorized writes, repeatable retrieval, migration rehearsal and human review of representative footage |
| 3. Live video | Sampling through private camera workers, device health, isolated inference, frame quality, per-view detection, tracking and activity summaries | Held-out farm evaluation, count error, precision, recall, F1, false alarms, tracking ID switches, lighting and occlusion results |
| 4. Environmental evidence | Normalize timestamp, units, sensor location, freshness and device quality. Pilot MQTT and supported RS485 gateways before wider rollout | Verified timestamps, missed readings, power and sensor state, replay and outage handling |
| 5. Oriya tools | Read-only condition, history, camera status, environmental readings and alerts first. Add snapshot requests, reports and task creation with explicit bounded permissions | Signed contract tests, per-tool entitlement and usage, cross-tenant rejection, task audit with human approval and replay checks |
| 6. Forecasts | Recorded batch benchmarks, growth and FCR first. Add feed, water, cost and profit projections after cohort validation | At-age comparisons, out-of-time validation and documented assumptions and uncertainty |
| 7. Release | Mobile entry and offline retries, performance and retention, alert deduplication, recovery and deployment | Authorized VPS staging smoke tests, database restore rehearsal, live device validation and verified plan boundaries |

A future scoring model needs reviewed reference data by age, strain, housing, stocking density and production type. Build camera and sensor trust separately before joining observations. Keep evidence, model estimates and recommendations distinct. Avoid sending continuous feeds to a language model or inferring ammonia, humidity, water quality or disease from images. Any private footage used beyond the original inspection requires explicit permission and a review workflow.

## Climate over time (started 9 December 2026)

Performance has a **Climate over time** card, built on the thermometer readings Flockence keeps (they are never
deleted). It is a start, so patterns over seasons and years can be seen and built on.

- **Month by month, year on year, per thermometer:** day high (warmest hour, averaged), night low (coolest hour of
  18:00 to 06:00), hot hours a day (32 °C or more) and humidity. Each month sits beside the same month in other
  years, with the change from the year before. A day needs 18 hours of readings and a night 9. Up to 3 years back.
- **Warm nights and the day after (whole farm):** nights grouped as under 27, 27 to 29, 29 to 31 and 31 °C and over
  (tropical values: the owner's pens averaged 26 to 32 °C at night, July to October 2026), each against the next
  day's losses per 1,000 birds (analysis area, FlockDayFact) and eggs per 100 hens (egg collections). The night's
  temperature is the median across thermometers each hour, so a brooder does not decide it. A group needs 5 nights
  with records to show a figure. The card says plainly these show what happened together, not cause.
- Readings are averaged per hour in PostgreSQL in the farm's time zone (`lib/climate-history.ts`); the rules are pure
  (`lib/climate-history.mjs`, tested). Cached per farm for 6 hours, never shared between farms. Owners and managers.
- **Next:** pen by pen (thermometer to pen from the sensor layout, losses by house), and the heat index in place of
  the plain 32 °C once the heat forecast (PR #182) is in.
