# Camera inspections in Farm Vision

Set `FLOCKENCE_CAMERA_VISION=on` in the Flockence service environment
after verifying the correct farm camera worker. Configure the existing
`OPENAI_API_KEY` and a vision-capable `VISION_MODEL`. In Farm Vision,
an owner or manager with camera access can select a Blink or network
camera from that farm, authorize sending one image, and request an
inspection. Leave the option disabled to keep the existing upload flow.
This path uses the same private farm-scoped worker as the Cameras page.
Camera addresses and vendor credentials stay with that worker.

The inspection asks for a new snapshot and stores the findings and
requested camera name in the farm's health history. The configured
vision provider receives the image and any inspection context entered
by the user. Use camera angles that avoid people and sensitive areas.
Camera images are kept in the private vision media storage for
authorized farm accounts.

[ChickenVerse](https://github.com/amirivojdan/ChickenVerse) describes
ChickenDet for detection and segmentation, and ChickenAct for behavior
recognition. Its dataset is released under CC BY-NC-SA 4.0. The normal camera inspection path uses Flockence's existing image
analysis provider. The research tools below consume only official
research downloads and locally generated predictions.

## Test ChickenVerse in Flockence

Use a separate noncommercial research deployment and private data directory
on the VPS. Download both ZIP files from the versioned Zenodo record. The
release is about 5.9 GB. Generate the aggregate report as the service user
with a restrictive file creation mask.

```bash
umask 077
python3 scripts/chickenverse-research.py --dataset-dir /path/to/private/chickenverse --report /path/to/private/chickenverse/report.json
```

The script matches both archives against Zenodo's published checksums
and inventories the files without extracting them. For metrics, train or
run the upstream models in a separate research process. Pass the held-out
COCO annotations and model predictions using `--detection` and
`--segmentation` (requires `pycocotools`). For behavior, pass
`--behavior-predictions` with columns `clip,held_out_prefix,y_true,y_pred`
covering the five held-out farms. The evaluator checks prefix consistency,
unique clips and fold coverage. Keep train/test separation in the model
training process. The published behavior pipeline tracks birds to form
individual clips. Its behavior annotations alone do not supply trajectories
for scoring live tracking.

Set `CHICKENVERSE_RESEARCH=on`, `CHICKENVERSE_RESEARCH_FARM_ID` to the
research farm ID, and `CHICKENVERSE_RESEARCH_REPORT` to the private JSON file.
The configured research farm owner can view the aggregate report in Farm
Vision. This report path is separate from camera capture and never reads
customer camera footage, camera tokens, or production records.

## Assign a farm camera to a pen

In Farm Vision, an authorized owner or manager can choose a connected camera,
select a pen and save the camera assignment. Future inspections use the
assignment even when the request omits the pen. Remove or change the mapping
when a camera moves. Prior inspections retain the pen recorded at the time.

Updated Blink workers supply a device fingerprint that survives a camera
rename. Older workers and locally configured network sources use the
configured camera name. Check and reassign those mappings after a rename or
replacement. Farm identity comes from the session, and assignment changes
are recorded in the farm audit log.


## Sample live video from an assigned camera

On the VPS, deploy the application and the matching private Blink or network-camera worker together. Set `FLOCKENCE_CAMERA_VISION=on` and `FLOCKENCE_LIVE_CAMERA_VISION=on` in the application environment. Farm Vision also needs its server-side model key and a plan and account that allow image analysis.

1. Open **Cameras** and verify Live View plays for the device. Then select that camera in **Farm Vision** and save its pen assignment.
2. Select **Short live video sample**, review the image-sharing consent, and run the inspection. The worker starts a stream as needed and samples three ordered frames from distinct segments. If Live View is already running, the worker samples new segments while leaving that stream available.
3. Verify that Vision history shows the assigned pen and labels the entry as a video sample. Repeat the inspection with the same camera and compare the two results. A comparison requires the same pen, camera and capture mode.

The model receives three JPEG frames. The app retains one private preview and the structured inspection. It does not retain the sampled video. Samples report what is visible and can miss activity between frames. Scheduled video jobs, persistent bird tracks, and validated scores need further implementation and field testing. Keep sampling disabled until a real camera passes the steps above.

## Recordings screen (2026-11-27)

- **Layout:** Cameras, Recordings shows each clip as a small thumbnail, about 2 x 1.5 inches (192 x 144 CSS pixels) on a computer and two per row on a phone.
- **Player:** the chosen clip plays in a player pinned under the top bar while the list scrolls. It has Previous, Next and Close, and an optional "play the next clip automatically" (remembered on that device).
- **Styles:** `app/camera-recordings.css`.
- **Vision:** Farm Vision does not read recorded clips. It analyses a fresh still from a camera, or three ordered frames sampled from live video (`captureVisionVideoSample`). Analysing a recorded clip would be a separate feature.

## Automatic inspections (2026-11-27)

Farm Vision can check the cameras by itself. On **https://flockence.com/vision**, an owner or manager uses
**Automatic inspections**:
- one switch, which includes every camera that has a pen
- per camera: how often (every hour to once a day) and the type (a short live video, or a single picture, which uses
  less battery)
- under **More options**: quiet hours (default 19:00–05:30), the most checks a day (default 24) and how long automatic
  pictures are kept (default 30 days)

**What happens each round** (a server timer every 10 minutes):
- Only farms that switched this on, with Premium and cameras enabled, are checked. Quiet hours are skipped, and one
  round runs per farm at a time.
- Due cameras are checked most overdue first: at most 4 per round, within the daily limit.
- Each camera must be assigned to a pen. The live sample is the same one the "Check my flock" button takes (three
  ordered frames), with the same pen checks.
- The model is told the flock in that pen (the flock placed in the pen, or the farm's only active flock): its age,
  breed, recorded live birds, deaths in the last day and week, the latest daily check (temperature, humidity,
  ammonia, litter, panting) and the local time.
- It returns its usual findings, plus an approximate count of the birds in view (never the flock total) and up to
  three questions when it is not sure.
- The result is saved as a health observation ("Farm Vision automatic inspection"). It appears in Vision history
  and in "Today on your farm" on the dashboard, problems first.
- **Oriya:** when the farm is linked to Oriya and the camera is one it shares (`ORIYA_CAMERAS`), the same frames go to
  Oriya's `flock-snapshots` link. The camera is not woken twice. Oriya's count and alerts come back as health
  observations, and Oriya sends the WhatsApp message when its `FLOCK_ALERTS_WHATSAPP` is on. No camera name or
  address is sent.
- **Failures:** after 3 in a row, the camera shows "Needs attention" with the reason.
- **Clean-up:** automatic pictures older than the keep-days are deleted. Their written results stay. Manual
  inspections are never deleted.

**Server setup, once, after deploying:**

```bash
sudo bash "$(systemctl show flockence.service -p WorkingDirectory --value)/ops/systemd/enable-vision-rounds.sh" --cameras-on
```

The script:
- creates `VISION_ROUNDS_TOKEN` in the app's `.env`, after backing the file up
- switches on `FLOCKENCE_CAMERA_VISION` and `FLOCKENCE_LIVE_CAMERA_VISION` (with `--cameras-on`)
- restarts Flockence only when `.env` changed
- installs `flockence-vision-rounds.timer` and runs one round

The timer always uses the live release directory, so a release switch needs no change. To stop it:
`sudo systemctl disable --now flockence-vision-rounds.timer`. Analysis needs `OPENAI_API_KEY`.

**Cost:** each check is one model request and wakes a Blink camera. The page shows the expected checks per day.

## Choosing the vision model, and plan limits (2026-11-27)

### Which AI looks at the pictures

`lib/vision-provider.ts` sends every inspection (manual and automatic) to one provider. Switching changes cost and
quality only: every provider gets the same prompt and pictures, and its answer is checked against the same schema.

| Setting | Meaning |
| --- | --- |
| `ANTHROPIC_API_KEY` | Uses Claude directly (the default when this key is set). |
| `OPENROUTER_API_KEY` | Uses OpenRouter: one key and one bill for many companies' models. The default model is `anthropic/claude-haiku-5.5`; any OpenRouter model id with image input works in `VISION_MODEL`, for example `anthropic/claude-sonnet-5.5`. OpenRouter reports what each request cost, and that charged amount is what Flockence records. Out of credits shows as "The OpenRouter account is out of credits". |
| `OPENAI_API_KEY` | Uses OpenAI, when no Claude key is set or `VISION_PROVIDER=openai`. |
| `VISION_PROVIDER` | `anthropic`, `openrouter` or `openai`, to choose explicitly. Otherwise the first key set is used, in that order. |
| `VISION_MODEL` | The routine model. Empty means `claude-haiku-5-5` (Anthropic), `anthropic/claude-haiku-5.5` (OpenRouter) or `gpt-5.6-luna` (OpenAI). A name in the wrong form for the chosen provider is ignored. |
| `VISION_EFFORT` | Claude and OpenRouter: `low` (default), `medium` or `high`. Routine farm pictures need little reasoning. |
| `VISION_ESCALATE_MODEL` | Optional, same provider, for example `claude-sonnet-5-5`. Only pictures the routine model rated high, urgent or "escalate" are looked at again by this model, and its answer is kept. Off unless set. |
| `VISION_PRICES` | Optional JSON `{"model": [input $, output $ per million tokens]}`, for a model not in the built-in list or a changed price. |

Built-in list prices, US dollars per million tokens (input / output):
- `claude-haiku-5-5`: 0.10 / 0.50
- `claude-sonnet-5-5`: 2 / 10
- `claude-opus-5-5`: 4 / 20

A typical inspection (three 512-pixel frames, the farm context, the answer and its reasoning) is about 2,500 tokens
in and 1,500 out. That is roughly $0.001 on Claude Haiku 5.5 and $0.02 on Claude Sonnet 5.5. Check the real
figures: every call's tokens and cost are recorded per farm per month (`VISION_USAGE::YYYY-MM`) and shown on the Farm
Vision page.

Before choosing a model for good, compare it on 20–30 saved pictures (good, problem and dark ones), and pick the
cheapest one whose counts and findings hold up.

### Plan limits

The plan follows the farm's membership:
- **Free** farms are Free.
- **Premium** farms are Premium.
- Farms from before Premium was enforced count as **Standard**.
- Farms listed in `VISION_PREMIUM_FARMS` (comma-separated farm ids, for example the owner's own `default-farm`) get Premium vision limits.

| Plan | Automatic checks | Cameras | Most often | Automatic checks a day | Manual inspections a month | Monthly vision budget |
| --- | --- | --- | --- | --- | --- | --- |
| Free | no | 0 | – | 0 | 0 | $0 |
| Standard | yes | 1 | every 6 hours | 3 | 30 | $1 |
| Premium | yes | 8 | every hour | 24 | 300 | $10 |

Change any number without code, for example `VISION_PLAN_LIMITS='{"STANDARD":{"dailyCap":4},"PREMIUM":{"monthlyBudgetUsd":20}}'`.

The limits are enforced on the server in three places:
- **Saving a schedule:** over the plan is refused in plain words, and the daily cap is lowered to fit.
- **Every automatic round:** the saved schedule is cut down to the plan, and rounds stop for the month once the farm's
  vision cost reaches its budget.
- **Every "Check my flock":** the monthly allowance of manual inspections applies.

The Farm Vision page shows the plan, what it includes, and the month's use.

## Photos from phones (2026-11-27)

- **Smaller uploads.** The phone shrinks a photo to 2576 px on the long side (the most current Claude vision models
  see) as a quality-0.9 JPEG before sending (`lib/photo-shrink.ts`, `lib/photo-size.mjs`).
- **Answer at once, check in the background.** The page sends `Prefer: respond-async` and an `Idempotency-Key`. The
  server reads the photo, answers 202 straight away and runs the check; the phone asks
  `GET /api/vision/status?id=…` every few seconds. Leaving the page is fine: the result is saved to the history.
- **Never twice.** A retry with the same id shares the running check or gets the saved one, so a photo is analysed,
  saved and charged once (`lib/vision-upload-requests.ts`). Finished replies are kept in the service for an hour. If
  the service restarts mid-check, the status is "unknown" and the phone sends the photo again; nothing was saved.
- **No signal.** A photo (not a live camera check) taken with no signal is kept on the phone in IndexedDB
  (`flockence-vision-queue`, per user and farm, dropped after 7 days) and sent with the same id when the phone is back
  online or the Farm Vision page is opened. Shown as "N photos saved on this phone" with a Send now button.
- Saved photos are also sent with Flockence closed, as soon as the signal returns: the service worker handles a
  Background Sync (`public/sw.js`, `public/vision-sync.js`) on Android and Chrome. iPhones do not support it, so there
  they go when Flockence is next opened. A photo is only sent while the person who took it is signed in.

## Daily email report (Vision Intelligence phase 1c, 2026-11-27)

- Once a day, each farm's owners and managers who ticked **Farm reports** on their Account page get an email with the
  last 24 hours: the overall condition, what to do first, areas needing attention, areas not seen, their flock records
  (age, live count, deaths, feed) and what the cameras covered, with a link to Cameras → Vision.
- Every plan, Free included. Settings are in Cameras → Vision → Daily email report: on or off (default on) and the
  hour, farm time (default 07:00, America/Barbados for all farms today).
- It is sent by the automatic camera round (`flockence-vision-rounds.timer`, every 10 minutes), from the chosen hour
  until the end of the farm's day. No extra set-up beyond that timer and Resend (`RESEND_API_KEY`, `RESEND_FROM`).
- Each person gets it at most once a day: who has been sent is recorded per farm and day
  (`VISION_DAILY_REPORT_STATE`), and Resend's Idempotency-Key covers a crash between sending and recording. A failed
  send is retried on the next round, for that person only. A missed day is never sent late.
- A day with no pictures and nothing open sends nothing.
- Code: `lib/vision-daily-report.ts`, `lib/vision-daily-report-rules.mjs`, `app/api/vision/daily-report`,
  `components/vision-daily-report.tsx`.

## Alerts (Vision Intelligence phase 1c, 2026-11-27)

- After an inspection records its findings, serious ones (HIGH and CRITICAL) are emailed straight away to owners and
  managers who ticked **Farm alerts** on their Account page. The rest wait for the daily report.
- Grouped by incident (the 48-hour finding groups): one problem seen in many pictures is one alert. It is sent again
  only when it gets worse (HIGH to CRITICAL), or as a reminder if it is still seen after its cooldown (CRITICAL 4 hours,
  HIGH 12 hours), at most twice. One inspection's alerts go in one email.
- At most 6 alert emails per farm per hour; more are held and shown in the daily report.
- If no email could be sent, the alert is tried again by the next inspection that sees the problem.
- Cameras → Vision shows the last alerts and who gets alert emails, so alerts are visible without email.
- Oriya / WhatsApp: automatic checks of cameras shared with Oriya (`ORIYA_CAMERAS`) already go to Oriya, which sends its
  own WhatsApp alerts. Sending these Vision alerts to Oriya needs a new message type on Oriya's side (Phase 7).
- Code: `lib/vision-alert-rules.mjs`, `lib/vision-alerts.ts`, `app/api/vision/alerts`, `components/vision-alerts.tsx`.

## Free farms (2026-11-27)

- Free farms get photo checks by hand (10 a month by default; `VISION_PLAN_LIMITS='{"FREE":{"manualPerMonth":N}}'`),
  findings, reports, the pen timeline, alerts and the daily email. Camera checks, the automatic schedule and the camera
  pages stay Premium.
- The Farm Vision page (now in the menu, under Control) shows the reports for every plan and how many photo checks are
  left this month. The daily email links there (`/vision#reports`).

## Pen layout advice (Vision Intelligence plan section 5, 2026-11-27)

- The Farm Vision page has a **Pen layout** section for each pen: floor area and stocking density (from the pen's saved
  size, the flock's live birds and its latest live weight), feeders, drinkers and heaters recorded against what the
  cameras saw, and ranked changes, each naming its guidance (Ross, Cobb, or the cameras over the last 7 days).
- Vision now reports, for pen pictures, how much of the pen is in view, the feeders, drinkers, heaters and fans it can
  count, where birds crowd and which areas they avoid (`layout` in the answer and in the saved assessment).
- Equipment counts from the cameras are used only from pictures that show (most of) the pen; one crowded picture is not
  treated as a layout problem (it must repeat). Vision never measures the pen from pictures and never changes the
  records; the size comes from the Pens page or farm setup.
- Code: `lib/pen-layout-rules.mjs`, `lib/pen-layout.ts`, `app/api/vision/layout`, `components/pen-layout.tsx`.

## What Vision knows about the farm (2026-11-27)

- Every check is sent the farm's own records, in sections, with the ones that matter most for the kind of check first
  (a feed check leads with feed, a dead-bird check with deaths and health): flock (type, breed, age, placed and live),
  deaths (24 hours and 7 days, and the week's percentage), feed put out (and grams per bird), water (and litres per kg
  of feed), the latest live weight, house conditions (daily check and sensors), open health cases and treatments in
  withdrawal, eggs for layers (laying %, floor and cracked eggs), the pen (size, stocking kg/m², recorded equipment)
  and open Vision findings for the pen. Only recorded facts; missing ones are left out.
- The Farm Vision page shows them under the form as **What Vision already knows**, refreshed as the type, batch or pen
  changes. The note box is now "Anything the records do not show?".
- Oriya's Operator Mode pen report (`/api/integrations/oriya/pen-report`) keeps its data fields and adds `formatted`:
  a title, a status line, sections (latest check, open findings, the farm records above, earlier checks) and ready-made
  Markdown with bold headings and bullet points. The pen list has a `formatted` version too.
- Code: `lib/vision-context.ts`, `lib/vision-context-rules.mjs`, `lib/oriya-pen-report-format.mjs`,
  `app/api/vision/context`, `components/vision-known.tsx`.

## Recording checks across the day (Vision Intelligence phase 3, 2026-11-27)

- On the automatic schedule, **Also check saved recordings across the day**. Each round then fills in the parts of the
  farm's last 24 hours (night 00–05, morning 05–11, midday 11–15, afternoon 15–19, evening 19–24) not yet checked: one
  saved clip per camera per part, the one nearest the middle of that part, oldest part first, at most 2 per round,
  within the same daily limit as the live checks.
- The camera service takes three frames from the clip, near its start, middle and end (`POST /clips/frames`,
  `services/blink/clip_frames.py`). It only reads Blink cloud clip paths or files inside its own recordings and archive
  folders.
- The inspection is filed at the time the clip was **filmed** (capture mode `RECORDING` with `clipAt`), so reports and
  the pen timeline place it in the right part of the day. It is not forwarded to Oriya (it is not live).
- Parts of the day with no recording are listed on the schedule card. An unreadable clip is skipped, not retried
  forever. Clip times are the camera's or Blink's; a camera clock that is wrong shifts which part a clip falls in.
- Code: `lib/vision-recording-rules.mjs`, `lib/vision-recordings.ts`, `services/blink/clip_frames.py`.

## Layers and eggs (Vision Intelligence phase 4, 2026-11-27)

- For laying hens Vision's answer includes `eggs`: eggs it can count in nest boxes and on the floor, where the floor
  eggs are, and whether nest boxes are open. Saved with the inspection.
- Floor eggs seen become a **Floor eggs** finding (medium), grouped like other findings, with an action (collect more
  often; check nest boxes are open, clean, dim and enough; record floor eggs in the collection).
- Reports gain an **Eggs (layers)** area, only for scopes with a layer flock or floor-egg findings, and an Eggs section:
  eggs and floor eggs from the collection records beside how many layer-house pictures showed floor eggs.
- **Counts from pictures stay hidden** until an owner or manager switches on "Show egg counts from pictures" (after
  comparing a few days of Vision's counts with the collections). Until then Vision only says floor eggs were seen, and
  where. Egg records are never changed by Vision. Setting: `VISION_EGG_COUNTS` per farm, `app/api/vision/eggs`.

## People and biosecurity (Vision Intelligence phase 5, 2026-11-27)

- **Animals and pests** are always checked: rats or mice, wild birds, dogs, cats or other animals in or at the house,
  with where. They become an **Animals or pests in the house** finding (wild birds HIGH, as an avian influenza risk;
  others MEDIUM), under a new report area **Biosecurity and pests**, with an action.
- **People, privacy first.** Vision is told never to describe or identify anyone (no faces, names, age, gender, skin,
  hair or clothing colour; no matching across pictures). It may only say how many people are in view, the work being
  done, and whether boots and coveralls can be seen.
- The **people timeline is off by default**; only the owner can switch it on (Cameras → Vision → People and privacy;
  audited). While off, nothing about people is saved. While on, reports show each day's first and last time people were
  seen, in how many pictures, the work done, and pictures where boots or coveralls were not seen.
- **Retention:** people data is removed from saved inspections after the chosen period (7–90 days, default 30) by the
  automatic round; switching the timeline off removes it at once. The rest of each inspection stays.
- Code: `lib/vision-people.ts`, `app/api/vision/people`, `components/vision-people.tsx`.

## Reference library: the farm's own guides (Vision Intelligence phase 6, 2026-11-27)

`lib/reference-library.mjs` holds values read from the guides the owner has, each with its source:

| Source | Used for |
|---|---|
| Cobb Broiler Management Guide (Cobb-Vantress, 2020) | air temperature by age (days 0–20) and house humidity; temperature by stocking density for grown birds; litter moisture below 35%; ammonia below 25 ppm and CO₂ below 3,000 ppm; above 28 kg/m² watch closely, never above 42; 45–65 birds per 33 cm feeder pan; 12 birds per high-flow or 10 per low-flow nipple; light at least 25 lux at the start, later 5–10 lux |
| Philip Thomas, "Poultry Rearing" (Caribbean, 2017) | brooding schedule from 32–33 °C in week 1 down about 2 °C a week to 20–21 °C; at least 1.5 sq ft per bird in naturally ventilated houses (1.7–1.8 in hot months); litter 3–4 inches; one 1-gallon fountain per 100 chicks; crumble to day 28, then pellets |
| J. R. Gehlot, "Preservation and maintenance of eggs" | collect 3–4 times a day; hold at about 15 °C and 70–80% humidity; pack broad end up |

Not held yet, so not used: Ross handbooks, Hy-Line layer guides, WOAH codes. Add each as a new source with its own
values when the guide is available.

Every Vision check now gets two more sections: **Your records against your guides** (OK or Check, for the recorded
house temperature and humidity, ammonia, stocking density, floor space per bird and litter) and **What your guides say
for this age**. The Farm Vision page shows them under "What Vision already knows", and the model judges the birds'
behaviour against the right target for their age.

## Bird counter (Vision Intelligence phase 2, 2026-11-27): built, switched off

- A separate detector service (`services/detector`, FastAPI + an RF-DETR model, Apache 2.0) finds each bird in a picture
  and returns boxes. It runs on its own machine (ideally with a graphics card), so counting scales apart from the web
  app.
- **Training:** train it with `scripts/train-bird-detector.py` on PIO (CC BY 4.0) and the farm's own labelled pictures. ChickenVerse is added only with `--chickenverse-commercial-licence`, once the authors' written permission is in hand.
- **Crowded pens:** the model is built to find up to 1,000 birds in one picture (`--max-birds`).
- **Report:** gives each dataset's credit and the count error on the held-out pictures.
- **Why RF-DETR:** it replaced ultralytics YOLO on 28 Nov 2026, because YOLO is AGPL-3.0. Only the Apache 2.0 sizes, Nano to Large, are used.
- **Off until set up.** It runs only when the server has `VISION_DETECTOR=on`, `DETECTOR_URL` (https, or http on this
  machine) and `DETECTOR_TOKEN` (32+ characters), and the owner has switched it on for the farm (Cameras → Vision →
  Bird counter).
- When on, each check sends its picture(s) to the counter first: the exact count becomes the inspection's bird count
  (marked "Counted by the bird counter"), and birds that stayed in the same place across video or recording frames
  while others moved are named to the model to look at closely. The result is saved with the inspection (`detector`).
- At most 4 requests at once and 12 seconds each; if the counter is busy, slow, down or answers badly, the check goes
  on exactly as before.

The full step-by-step, from labelling the farm's pictures to running the counter on the VPS, is in
[BIRD_COUNTER_TRAINING.md](BIRD_COUNTER_TRAINING.md). In short, on the detector machine:

```sh
pip install -r services/detector/requirements.txt
# PIO's data.rar unpacked so /data/pio/data holds images/<split> and labels/<split>
python3 scripts/train-bird-detector.py --out runs/birds --dataset PIO=yolo:/data/pio/data --epochs 60
DETECTOR_TOKEN=<secret> DETECTOR_WEIGHTS=runs/birds/train/checkpoint_best_total.pth uvicorn app:app --app-dir services/detector --host 127.0.0.1 --port 8090
```

then on the Flockence server add `VISION_DETECTOR=on`, `DETECTOR_URL` and the same `DETECTOR_TOKEN` to the settings.

### Until then: a Roboflow workflow as the counter (28 Nov 2026)

The farm's own Roboflow workflow can count birds before the farm's detector is trained. Set it only in the server `.env`, never in chat or a file in the repository:

```
VISION_DETECTOR=on
ROBOFLOW_API_KEY=<from Roboflow: Settings → API keys>
ROBOFLOW_WORKSPACE=<workspace name in the workflow URL>
ROBOFLOW_WORKFLOW_ID=<workflow id in the workflow URL>
ROBOFLOW_CLASSES=chicken
```

Then restart, and switch it on for the farm under Cameras → Vision → Bird counter.

- **How it calls Roboflow:** each picture is one `POST https://serverless.roboflow.com/<workspace>/workflows/<id>` with the picture and `classes`, matching the workflow's `classes` parameter. Up to 3 pictures go side by side, each with a 12-second limit.
- **Reading the answer:** the predictions are read from whichever workflow output holds `image` and `predictions`, so any detection or zero-shot workflow works.
- **Privacy:** pictures go to Roboflow's servers.
- **Cost:** each picture counts against the Roboflow account's usage.
- **Which counter is used:** the farm's own detector (`DETECTOR_URL`) is used instead whenever it is set.
- **If Roboflow fails:** an error or unreadable answer means the check carries on without a count, as with the detector.

## Quick-to-read reports and closer bird counts (2026-11-27)

- **At a glance** (`components/vision-glance.tsx`, `lib/vision-glance-rules.mjs`): after a check, and in the report
  explorer, a status, one short line, then one line per area: Birds, Behaviour and spread, Visible health, Feed and
  water, Litter, Heat and air, Equipment, each **OK**, **Check**, **Urgent** or **Not seen**; then the top three things
  to do and a **Full report** link. Built from what each inspection saved, so older reports show it too.
- **Report explorer** (`/vision/reports`): the list on the left (picture, when, camera or pen, status, birds), filtered
  by camera or pen and status; the chosen report on the right (picture, at a glance, the full report). On a phone the
  list comes first. `/vision/reports?id=…` opens one report. The Farm Vision page shows the last 8 checks, each opening
  there.
- **Grid count:** the model counts the picture as a 3 x 3 grid (birds whose body centre is in each cell, partly hidden
  birds included, each once) and the nine cells are added up, which is steadier than one guess for the whole picture.
- **Each camera learns from real counts:** under a camera check, "Real number of birds in the pen" + **Teach this
  camera** keeps (Vision's count, the real count) for that camera, the last 10. From 2 counts on, that camera's counts
  are scaled to the pen with the middle ratio (between 1.0 and 2.0), shown as "about 80 in view · about 93 in the pen
  (this camera usually shows 86% of the birds, from 2 of your counts) · 96 in your records". Records are never changed.

## Heat watch (Dec 2026)

In the tropics the hottest hours and hot days are when broilers suffer heat stress. The heat watch makes automatic
Farm Vision check the scheduled cameras more often then, and makes each of those checks look for heat stress
(`lib/heat-watch-rules.mjs`; settings under Farm Vision › Automatic checks › Heat watch).

- **When it's active:**
  - **Hot hours:** a daily window in farm time, whatever the temperature. The default is 09:00 to 16:00: the owner's
    pen thermometers (July to October 2026) put alert-level hours at about 09:00 to 16:00, peaking at 12:00–13:00.
    Each farm sets its own on a 24-hour strip (tap the first hot hour, then the last). The strip is shaded by how
    often each hour reached heat alert in that farm's own pens over the last 30 days (`farmHotHours` in
    `lib/heat-hours.ts`, cached per farm, never shared). After a week of readings it offers "Use my thermometers",
    with the hours that got hot on at least 30% of days. The median across a farm's thermometers is used, so a brooder
    thermometer (hot on purpose) does not make every hour look hot. On the owner's files this gave 09:00–17:00 for
    September, 09:00–16:00 for October and 10:00–15:00 for another pen in July–August.
  - **Check every:** six buttons (15, 20, 30, 60, 90 or 120 minutes).
  - **Temperature trigger:** whenever it reaches the set temperature, at any time of day. The temperature is the
    hottest house reading in the last 45 minutes (connected sensors), the outside temperature in the last 2 hours
    (weather at the farm's pinned location), or the hotter of the two.
  - **Heat forecast (on by default):** whenever a pen's heat forecast (`docs/HEAT_FORECAST.md`) rates the current
    hour alert or worse, day or night. Brooding pens are not rated, so they don't trigger it.
- **What changes while active:**
  - Each scheduled camera is due every *Check every* minutes (15, 20, 30, 60, 90 or 120; 20 by default, a short video
    each time for a video camera), never faster than the plan's minimum interval.
  - The daily limit rises by *Extra heat checks a day*, never above the plan's daily limit.
  - A hot spell (the temperature trigger or the heat forecast) also checks during quiet hours, because a hot night is
    when birds die unseen. Hot hours alone don't.
  - Each check gets a server-written heat focus: the temperature and why the check is happening, and what to look for.
    That means panting, wings held out, crowding at walls, drinkers and fans, birds lying flat, few at the feeders and
    birds not moving, plus whether drinkers have water and fans are working. The focus is separate from the farmer's
    note, which stays untrusted text.
  - The camera's last result records that it was a heat check.
- **Off by default.** Each check is a paid analysis and wakes a Blink camera, which uses its battery; the settings show
  roughly how many extra checks the hot hours add.


## The last 10 snaps of each camera (Dec 2026)

When the bird counter is on, every live camera check keeps the counter's boxes for that camera
(`lib/vision-snap-rules.mjs`, stored per farm by `lib/vision-snaps.ts`). The newest 10 are kept: each new check pushes
out the oldest, and snaps more than 12 hours old are dropped. At 20-minute heat checks, 10 snaps cover about
3 hours 20 minutes. Only boxes are kept, never pictures; pictures follow the farm's own keep-pictures setting. Saved
recordings are left out, because they are from another time of day.

Each check is then told about two things:

- **A bird in exactly the same place for an hour or more,** in at least 3 snaps in a row, while other birds moved.
  The check looks closely and lists any that look dead or down. If almost nothing moved (a whole pen resting in the
  heat, or the same picture again), stillness says nothing and nothing is flagged.
- **Fewer birds in view than earlier:** the newest count is at least 20% and at least 5 birds below the median of the
  earlier snaps. The check says whether birds are crowding out of sight (fans, water, walls) or are missing.

Neither is a finding on its own. They point the check at what to look at, and the check's answer (with the farmer's
review) decides.

## Temperature-triggered camera checks and clips

Settings → Devices → **Sensors and pens** lists every thermometer Flockence has heard from (Govee, SensorPush,
SwitchBot or the readings API). For each one the owner can:

- tick whether the dashboard's **Pen sensors** card shows it (and whether temperature and/or humidity are shown);
- put it in a **pen**;
- set **Too hot °C** and **Too cold °C** (only once it has a pen), and whether the camera should **record a clip**.

Every 10 minutes (`flockence-vision-rounds.timer`), straight after the sensors are read, `lib/sensor-triggers.ts`
looks at readings no older than 20 minutes. A pen past its limit gets:

1. a Farm Vision check of that pen's own camera(s) (at most two), focused on heat or cold stress, shared with Oriya
   (which sends the WhatsApp alert);
2. then, if ticked, a **record clip** request to each Blink camera (`POST /cameras/{name}/record` on the camera
   service, the same as the Blink app's record button). The clip lasts as long as that camera's clip length in the
   Blink app. It is collected with the other Blink clips, and kept in Flockence only if the camera is listed in
   `BLINK_ARCHIVE_CAMERAS` on the camera service. Wyze and network cameras cannot be told to record; they get the
   picture check only.

One trigger per pen per round; a cooldown per pen and direction (15 minutes to 4 hours, default 30) and a daily limit
(default 12) stop a long hot spell from repeating. The camera service also refuses a second record request for the
same camera within a minute. Nothing is woken when cameras are switched off, when the person who saved the limits
has turned picture analysis off, or when the month's Vision budget is spent; the event is still listed in Settings
with the reason.

Updating the camera service (it runs from its own copy, not the website's release directory). Copy **every**
`services/blink/*.py` file from the new release, never `app.py` alone: `app.py` imports the other modules
(`video_sample.py`, `clip_frames.py`, …), and an older copy without them fails to start with `ModuleNotFoundError`
(this happened on 2 December 2026). `flockadmin` cannot list the service folder, so the backup glob runs inside
`sudo sh -c`. Python packages only need reinstalling if `services/blink/requirements.txt` changed.

```bash
dir=$(systemctl show flockence-blink.service -p WorkingDirectory --value); echo "camera service: $dir"
sudo sh -c 'mkdir -p "$1/../backup-$2" && cp -p "$1"/*.py "$1/../backup-$2/"' _ "$dir" <short>
sudo install -m 0644 -o flockence -g flockence /opt/flockence-release-<short>/app/services/blink/*.py "$dir/"
sudo systemctl reset-failed flockence-blink.service; sudo systemctl restart flockence-blink.service
sleep 8; systemctl is-active flockence-blink.service; sudo journalctl -u flockence-blink.service --no-pager -n 5
```

Undo: `sudo sh -c 'cp -p "$1/../backup-$2"/*.py "$1/"' _ "$dir" <short>` and restart the service.

## Running the bird counter and the panting model (Dec 2026)

`services/detector` runs both models. A CPU is enough at one check every 20 minutes (a few seconds a picture); a
graphics card only makes it faster. The trained files are kept off GitHub, on the owner's computer under
`D:\Flockence\models\` (`birds-mix-2026-12-09` and `panting-2026-12-09`, each a `checkpoint_best_total.pth` with its
`report.json`).

On the machine that runs it (the owner deploys; never with the training key):

```
pip install torch --index-url https://download.pytorch.org/whl/cpu   # CPU-only machine
pip install -r services/detector/requirements.txt
DETECTOR_TOKEN=<32+ random characters> \
DETECTOR_WEIGHTS=/path/birds-mix-2026-12-09/checkpoint_best_total.pth \
PANTING_WEIGHTS=/path/panting-2026-12-09/checkpoint_best_total.pth \
EGG_WEIGHTS=/path/eggs-2026-12-09/checkpoint_best_total.pth \
CRACKED_WEIGHTS=/path/cracked-eggs-2026-12-09/checkpoint_best_total.pth \
uvicorn app:app --host 127.0.0.1 --port 8090
```

The web app then needs `VISION_DETECTOR=on`, `DETECTOR_URL` (http on the same machine, https otherwise) and the same
`DETECTOR_TOKEN`, and the farm's own detector switch on Farm Vision.

### On the flockence.com VPS (owner, 9 Dec 2026)

No graphics card is needed. `ops/systemd/enable-detector.sh` sets it up on the VPS's CPU:

1. From the owner's computer, copy the four model folders (about 550 MB):
   `scp -P 22022 -r D:\Flockence\models\birds-mix-2026-12-09 D:\Flockence\models\panting-2026-12-09 D:\Flockence\models\eggs-2026-12-09 D:\Flockence\models\cracked-eggs-2026-12-09 flockadmin@flockence.com:models/`
2. On the VPS as `flockadmin`, run the script from the live release, giving it that folder:
   `sudo bash "$(systemctl show flockence.service -p WorkingDirectory --value)/ops/systemd/enable-detector.sh" /home/flockadmin/models`
3. It stops without changing anything when fewer than 1500 MB of memory or 3000 MB of disk are free. Otherwise it:
   - puts code, models and a CPU-only Python in `/opt/flockence-detector`;
   - writes the token and model paths to `/etc/flockence/detector.env` (root and `flockence` only);
   - installs `flockence-detector.service` on 127.0.0.1:8090, at lower priority than the site, with at most 1.5 CPUs
     and a 2.2 GB memory ceiling;
   - loads the four models once and times a three-picture check, birds only and with all four models (the app waits
     12 s for birds only, 6 s more on heat checks and 10 s more on egg cameras). Measured on the VPS, 9 Dec 2026:
     3.8 s birds only, 13 s with all four when every model ran on all three pictures. The panting, egg and
     cracked-egg models now run once, on the picture with the most birds, and cracked eggs only when eggs are in
     view. The counter used 1651 MB with about 2 GB of the server still free;
   - adds `VISION_DETECTOR`, `DETECTOR_URL` and `DETECTOR_TOKEN` to the app's `.env`, backing it up first, and
     restarts the site only if that changed.
4. Switch the counter on for the farm on Farm Vision. Then `rm -r ~/models` (the script keeps its own copy).

Run it again after a release that changes `services/detector`; it keeps the token and the models. Stop it with
`sudo systemctl disable --now flockence-detector.service`.

- **Bird cut-off 0.25** (`DETECTOR_MIN_SCORE`, owner, 9 Dec 2026): on two hand-checked pictures from the farm's own
  pen camera it found 67 of 69 and 53 of 63 visible birds (91%) with 3 false boxes, against 79% and 1 false box at
  0.40. The birds still missed are hidden behind feeders, posts and the fan. (On public held-out pictures 0.40 was
  better: 5.5% miss on PIO and 3.8% on ChickenVerse.) The service reports its cut-off and the app counts at it, so
  this is the one place to change it. The camera sees about two thirds of a pen of 100 at a time; the estimate
  learnt from real counts covers the rest.
- **Panting cut-off 0.40** (`PANTING_MIN_SCORE`): the best on held-out pictures (3.1% miss, 95% of pictures exactly
  right; 4.0% at 0.25). Still check it on the farm's own heat pictures.
- The panting model runs only on heat checks (the request says `panting: true`), so ordinary checks cost no more.
- Every score so far is on public pictures. Before relying on either model, compare its counts with hand counts on
  30 to 50 of the farm's own pictures.

## Egg watch: eggs waiting to be picked up (owner, 9 Dec 2026)

Each camera in Automatic inspections has a **Watch for eggs** switch, for cameras that can see where hens lay (open
nests or the floor; eggs inside covered nest boxes cannot be seen). On those cameras' automatic checks the detector
also runs the egg model (`EGG_WEIGHTS`, model `eggs-2026-12-09`, cut-off 0.40: 1.4% miss on held-out pictures) and
the number of eggs in view is shown on the camera's line and told to the vision check.

When to send a message (`lib/egg-watch-rules.mjs`, state per camera in its own Setting row, per farm):

- eggs at or above the farm's number (**Message at**: 1, 3, 6, 10, 15 or 20; default 6) in **two checks in a row**;
- **one reminder** if they are still there after **Remind after** (1 to 8 hours; default 2), then nothing more;
- when the count falls to a third of that number or fewer, the eggs count as picked up and the next lot can send a
  message again; a gap of over 6 hours between checks starts again.

Messages go by email to owners and managers with "Farm alerts" ticked, and to the Farm Vision alert log. WhatsApp
waits for Oriya's vision message type, as for other vision alerts.

**Cracked eggs** (`CRACKED_WEIGHTS`, model `cracked-eggs-2026-12-09`, cut-off 0.50): run with the egg model; the message
adds "N may be cracked". On the set's 100 untouched test pictures it found all 40 broken eggs with no false ones at
every cut-off from 0.25 to 0.70, but those pictures are numbered frames from a few photo sessions of egg trays, so it
is an easy test: treat it as a hint to look until it is checked on the farm's own pictures, and expect it to see cracks
best close up (trays), not from a pen camera far away.

Limits: the egg model was trained on public pictures of eggs. It needs the bird counter (detector service) running with `EGG_WEIGHTS`; without it the
switch does nothing. Check it on the farm's own camera pictures before relying on it. How often eggs are seen depends
on how often the camera is checked (its interval, or the heat watch's).

## Bird size from the camera: phase 1, collecting (owner, 9 Dec 2026)

The owner asked whether the cameras could estimate average weight. The models only find birds; they do not weigh them.
The plan is a growth trend calibrated to the farm's own scale weighings, in three phases. Phase 1 only collects.

- After each live check with the bird counter, `lib/bird-size.ts` keeps the day's box sizes per camera in a Setting row
  (`BIRD_SIZE_V1:<hash of the camera name>`, per farm). It stores numbers only, never pictures, keeps 120 days, and
  shows nothing.
- `lib/bird-size-rules.mjs` measures only birds that are clean enough:
  - the counter is at least 0.5 sure;
  - the box is not cut off by the picture's edge;
  - the box does not overlap another bird.
- The camera is angled and wide-lens, so near birds look bigger. Sizes are therefore kept separately for each part of a
  3 x 3 grid of the picture and only compared within the same part. A part counts in a check only with 3 or more
  clean birds.
- Only daytime checks are used, 07:00 to 17:59 farm time, because more birds stand then.
- **Phase 2 (calibrate)**:
  - pick each camera's steadiest part;
  - pair its daily size with the farm's weighings (WeightRecord), and fit weight against area^1.5 after 3 or more
    weighings over 2 or more weeks;
  - test the fit on the next weighing before showing "about N kg (±M)".
- **Phase 3 (alerts)**: say when growth flattens for three days or more.

Expect a trend, not a scale: perhaps within 10 to 15% on an angled camera. Each new flock, or a moved camera, starts its
calibration again.


## Reviewing a report photo

Open **Farm Vision → Reports**. Orange boxes flag approximate locations of birds to check in person, including birds the analysis flags as possibly dead or unable to move. **Show all detected birds** adds the detector's green boxes. Every box shown belongs to the saved photo, even when the overall count came from a different frame. Use **Enlarge photo** to inspect the same marks at a larger size, or **Open original photo** to view the saved image without overlays. New live and recording samples preserve up to 1920 pixels on the long edge without enlarging smaller camera frames. Older photos keep their original resolution and can only show coordinates that were stored at the time.
