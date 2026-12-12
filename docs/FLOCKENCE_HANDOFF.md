# Flockence engineering handoff

_Updated December 12, 2026 (release 89c718e). Includes the VPS release notes and the data foundation, projection engine and setup guide handoff._

This handoff records the production release, what was verified, and where to resume. Use GitHub for source and the Spaceship VPS for deployment and staging. Production is [flockence.com](https://flockence.com). The Flockence repository is `Darkside246/flockence` and the deployment source is `main`. Keep work in Flockence. Changes to the Oriya repository, its deployment, and its Operator configuration are outside the current instructions. Use its existing contracts for compatibility checks.

## Production state

### Release 89c718e, December 12, 2026

- **Live release.** `/opt/flockence-release-89c718e/app`, `main` at `89c718e2409f8c368c1190eed0d0c6cd5e892918`. It adds PR #200 (birds marked on larger Farm Vision report photos) and PR #201, which combined PRs #177–#195: every version of daily checks, weights and eggs kept (a second save asks to add or edit), a retry key on every save that records a farm event, who saved each core record and how, unknowns never counted as zero, water points in litres, thermometer CSV import, climate year on year, the WhatsApp capture handover (off: `ORIYA_CAPTURE` unset), the setup guide, and the data foundation and projection engine design documents. It also has the review fixes on #201 (commit `0e3e05d`): a resent daily check is recognised by its retry key and adds nothing twice, an identical weighing is no conflict, a weighing added on the check stays within the live birds, and Feed used keeps its retry key.
- **Database.** The script ran `add-record-revisions.sql`, `add-submission-receipts.sql` and `add-record-source.sql` (all additive) and re-applied farm row security for the new tables `RecordRevision` and `SubmissionReceipt`. The "policy ... does not exist, skipping" notices are the script dropping policies before creating them, as expected for new tables.
- **Backup** `/var/backups/flockence-before-89c718e-20261212T205941Z.dump`. **Undo the app switch** (the database stays; the previous release keeps working with the added tables and columns): `sudo cp -p /var/backups/flockence-zz-release-before-89c718e.conf /etc/systemd/system/flockence.service.d/zz-release.conf && sudo systemctl daemon-reload && sudo systemctl restart flockence.service`. Keep `/opt/flockence-release-787180d` until the checks below pass.
- **How.** The operator ran `ops/release/switch-release.sh --check` and then the switch as `flockadmin`. The first readiness probe ran before the port opened (as in 2a7e80b); the script then reported running revision `89c718e` and HTTP 200 from https://flockence.com/login. The login page also answered 200 from outside. The bird counter was not changed (only its tests changed since 787180d), so `enable-detector.sh` was not needed.
- **Still to do.** Signed-in checks: a daily check saved twice for the same day asks to add or edit and never saves a second copy; eggs and a weight for a day that has them ask the same; report photos show the marked birds. Then the pending Ubuntu updates and the restart the server asks for, checking afterwards that `flockence`, `flockence-detector` and `postgresql` are active. The Ubuntu 26.04 upgrade is to be planned separately (provider snapshot first; PostgreSQL major version and the detector's Python environment both change).

### Release 787180d, December 9, 2026

- **Live release.** `/opt/flockence-release-787180d/app`, `main` at `787180da64d7605e8e3c38164321de0e571708c4`. It adds PR #198 (Heat watch in the app's own look) and PR #199 (bird size from the camera, phase 1: daily box sizes per camera, nothing shown). `1d6b590` was not released on its own.
- **Backup** `/var/backups/flockence-before-787180d-20261209T230257Z.dump`. **Undo:** `sudo cp -p /var/backups/flockence-zz-release-before-787180d.conf /etc/systemd/system/flockence.service.d/zz-release.conf && sudo systemctl daemon-reload && sudo systemctl restart flockence.service`.
- The script reported running revision `787180d` and HTTP 200 from https://flockence.com/login. The detector was not changed.
- **Still to do.** Signed-in check of Heat watch at phone and computer widths.

### Releases c6dbe91 and 9b0385c, and the bird counter, December 9, 2026

- **Release.** `/opt/flockence-release-9b0385c/app`, `main` at `9b0385c83e0ffd400cd04c08caa000d9af1cf2a6` (PR #197). Before it: `c6dbe91` (PR #196, backup `/var/backups/flockence-before-c6dbe91-20261209T204104Z.dump`) and `2a7e80b` (below). Backup before 9b0385c: `/var/backups/flockence-before-9b0385c-20261209T213703Z.dump`. Undo: `sudo cp -p /var/backups/flockence-zz-release-before-9b0385c.conf /etc/systemd/system/flockence.service.d/zz-release.conf && sudo systemctl daemon-reload && sudo systemctl restart flockence.service`.
- **Bird counter running.** `flockence-detector.service` on 127.0.0.1:8090, CPU only (no graphics card), installed by `ops/systemd/enable-detector.sh`. Code, models and Python are in `/opt/flockence-detector`; settings in `/etc/flockence/detector.env` (root:flockence 640). Models: birds-mix (sha256 1d3f97f9f4c6), panting (540a40db23df), eggs (efd7fed2c2a7), cracked eggs (cb34a91a7e12). The app's `.env` got `VISION_DETECTOR`, `DETECTOR_URL` and `DETECTOR_TOKEN` (backup `/var/backups/flockence-env-before-detector-20261209T211746Z`); the release script carries them into each new release.
- **Measured on the VPS.** A three-picture check takes 3.8 s with birds only and 5.9 s with all four models (13 s before PR #197). The models load in 14 s after a restart. The counter uses about 1.2 GB, and about 2.2 GB of the server stays free.
- **After a release that changes `services/detector`**, run `enable-detector.sh` again without a folder; it copies the code and keeps the token and the models.
- **Still to do.** The farm's switch on Farm Vision → Bird counter (owner), and signed-in checks of the new screens.

### Release 2a7e80b, December 9, 2026

- **Release.** `flockence.service` ran from `/opt/flockence-release-2a7e80b/app`, `main` at `2a7e80b1f675f26d1221f8f881d89d82313e15e5`. The previous release was `/opt/flockence-release-64222d1/app`; keep it until the new screens are checked, because the undo uses it.
- **What it adds.** PRs #182 (heat forecast for each pen), #186 (camera heat watch, per-farm hot hours, panting share, forecast check), #189 (egg watch and cracked eggs) and #194 (bird counter counts at the detector's cut-off, default 0.25). None of them changes the schema.
- **How.** The operator ran `ops/release/switch-release.sh` as `flockadmin`. Every SQL file reported only "already exists, skipping". The first readiness probe ran before the port opened; the script then reported running revision `2a7e80b` and HTTP 200 from https://flockence.com/login.
- **Backup.** `/var/backups/flockence-before-2a7e80b-20261209T203018Z.dump`.
- **Undo the app switch** (the database stays): `sudo cp -p /var/backups/flockence-zz-release-before-2a7e80b.conf /etc/systemd/system/flockence.service.d/zz-release.conf && sudo systemctl daemon-reload && sudo systemctl restart flockence.service`.
- **Checked from outside.** The login page loads on the new release. Signed-in checks of Farm Vision (hot-hours strip, egg watch settings) and the pen heat forecast are still to do.

### Outage and fix, December 8, 2026

- **Live release.** `flockence.service` runs from `/opt/flockence-release-64222d1/app`, which is PR #174 (Flockence 2.0 modernization). The journal shows it started on December 5 at 02:42 UTC and ran normally. Today the operator confirmed the working directory and the journal. The checkout's `git rev-parse` was not read today, so read it before the next release.
- **What happened.** On December 8, unattended-upgrades upgraded `postgresql-16`, `postgresql-client-16` and `libpq5`, starting at 06:10:58 UTC.
  - When the database was restarted, systemd stopped Flockence too. The operator's drop-in `flockence.service.d/local-postgresql.conf` said `Requires=postgresql@16-main.service`, and Requires passes a stop on to the dependent service.
  - The final stop came at 06:11:33 with exit status 143 (SIGTERM). `Restart=on-failure` does not cover a stop passed on from another unit, so the app stayed down.
  - Caddy answered https://flockence.com with HTTP 502 until the operator ran `systemctl start flockence` at about 12:20 UTC.
  - Disk (44%) and memory were fine. There were no SSH sessions at the time.
- **Fix applied by the operator (root, on the VPS).**
  - In `local-postgresql.conf`, `Requires=` was changed to `Wants=`; `After=` is unchanged. The original was saved to `/root/local-postgresql.conf.backup-2026-12-08`.
  - A new drop-in, `flockence.service.d/zzz-database.conf`, adds `Wants=postgresql@16-main.service` and `RestartSec=5`.
  - The check afterwards showed `Requires=system.slice -.mount sysinit.target` with no database, PostgreSQL under `Wants` and `After`, `RestartUSec=5s`, and the service `active`. Locally, `/login` answered 200, and so did https://flockence.com/login.
  - A blank `Requires=` in a later drop-in does not remove a dependency set in an earlier one; systemd cannot reset dependency lists that way. The line has to change in the file that sets it.
  - To undo: `cp -p /root/local-postgresql.conf.backup-2026-12-08 /etc/systemd/system/flockence.service.d/local-postgresql.conf && rm /etc/systemd/system/flockence.service.d/zzz-database.conf && systemctl daemon-reload`.
- **Startup helper.** The VPS had the older drop-in that `ops/systemd/enable-local-stack.sh` treats as "legacy". The current helper already writes `Wants=` with `Restart=always` and a `pg_isready` check.
  - Because `local-postgresql.conf` was edited by hand, it now matches neither the legacy nor the current version. Running the helper will stop with "A different startup policy is already installed".
  - To move to the helper's policy, first restore the backup above (the legacy file) and remove `zzz-database.conf`, then run the helper.
- **Oriya push cron (root crontab, line 24).** The job still ran `cd /opt/flockence-release-ca1d464/app && node scripts/oriya-push.mjs auto`, an old release.
  - The change reads the live folder each minute instead: `cd "$(systemctl show flockence -p WorkingDirectory --value)"`. The release script copies the `.env` files into each release, so the push script has its settings there.
  - Applied and confirmed on December 8: line 24 now starts `cd "$(systemctl show flockence -p WorkingDirectory --value)"`, and `/var/log/flockence-oriya.log` shows runs against `http://127.0.0.1:3002` answering `{"status":200,...}`. The backup is `/root/crontab-backup-2026-12-08` (undo: `crontab /root/crontab-backup-2026-12-08`).
- **Access.** SSH listens on port 22022; port 22 is closed. The agent's key is still refused (`Permission denied (publickey)`), so the operator runs server commands.
- **Firewall log.** `[UFW BLOCK]` lines are internet-wide port scans dropped by the firewall. They need no action.

- **Live application revision** `a30b4ab57332b3d94fae17136775bcdbe7e1d31a`, deployed November 27, 2026. It runs from `/opt/flockence-release-a30b4ab/app`. The prior live release was `33322ad` in `/opt/flockence-release-33322ad.ZErkKC/app`; keep that directory until the new release has been checked, because the undo uses it.
- **a30b4ab deployment** The operator ran `ops/release/switch-release.sh` ([guide](DEPLOY_RELEASE.md)).
  - `--check` reported the live release `33322ad` and the database `flockence_staging` on 127.0.0.1:5432. Despite its name, this is the production database. It found 0 of 4 new tables, farm row security off, settings in `.env`, and Farm Vision storage at `/var/lib/flockence/vision` outside the release.
  - The build succeeded. A verified backup was written to `/var/backups/flockence-before-a30b4ab-20261127T045339Z.dump` (136 KB).
  - The four additive SQL files applied without error.
  - The service restarted on the new release. The first readiness probe ran before the port opened, a later probe passed, and the running checkout was `a30b4ab`.
  - https://flockence.com/login answered 200. From outside, `/api/auth/oriya/status` (new in this release) answered `{"available":false}`.
  - Signed-in checks of the new screens are still to be done. Undo the app switch with `sudo rm /etc/systemd/system/flockence.service.d/zz-release.conf && sudo systemctl daemon-reload && sudo systemctl restart flockence.service`; the database additions stay.
- **33322ad deployment (previous)**
  The operator reported `ALTER TABLE` and `COMMIT`, then HTTP 200 from `/login` after one transient HTTP 502 during the restart. The script checked the running service process's working directory before printing the live revision.
- **Database rehearsal** A copy of the active local PostgreSQL database was restored into a temporary database. The supplied SQL added `public."HealthObservation"."visionAssessment"` and the check returned `jsonb:YES`. The temporary database was dropped afterward. This rehearsal validated the additive column. Full isolation rehearsal with the actual VPS authentication, restricted roles, and production-shaped data is still pending.
- **Backup** The deploy created a root-private custom PostgreSQL archive under `/var/backups/flockence-before-33322ad.*` and verified its table of contents. Store backup locations, keys, and access information in the VPS operations records.
- **Access** The shell available to the agent reached the VPS SSH service but was rejected with `Permission denied (publickey)`. The operator executed the rehearsal and switch from their VPS session. Regain authorized SSH access before attempting direct changes.
- **Prepared versus running** GitHub `main` may advance ahead of the deployed application. On the VPS, check the `flockence.service` working directory, live process, Git revision, and HTTPS response before reporting a deployment complete. Future systemd drop-ins must take precedence over existing release overrides.
- **Credentials and services** Resend, reCAPTCHA, Blink, and Oriya configuration on production were not confirmed end to end. The repository contains the startup helper for local PostgreSQL and the camera worker. Current VPS helper activation, camera worker revision and reboot recovery still need checking. The migration and app switch did not apply the optional PostgreSQL role-policy scripts.

## Work merged and checked

| Area | Available in the deployed app release | Remaining verification or work |
| --- | --- | --- |
| Release and onboarding | Guided farm setup, flock creation with initial counts and pen selection, and separated Free signup and invited/owner setup. Includes the PostgreSQL advisory lock fix, pinned dependencies and lockfile. | Verify public rollout using the configured sender, CAPTCHA and real email delivery. |
| Signup and email | Public Free signup issues an inbox confirmation link that expires after 30 minutes, and consumes it once when creating an isolated farm. Optional welcome email and password-reset email use Resend. | No recorded production challenge or email-delivery test. Existing invitation-code registration does not bind an invite to a mailbox. |
| Account abuse controls | Server-verified reCAPTCHA for public Free signup and, when configured, local sign-in, invited/owner setup, and password-reset requests. Same-origin JSON and size checks on account forms, per-network and account quotas, and team-change limits. Password reset completion uses its expiring recovery token and no-referrer policy. | Verify production settings and the trusted proxy's `X-Real-IP` header, then test challenge rejection, real login and email delivery. |
| Settings, themes and search | Grouped farm, account, plan and integration settings, existing themes and photography, compact pinned desktop search, and direct mobile Search. Platform status is restricted separately from ordinary farm roles. | Account name editing, saved email preferences a personal Farm Vision image-sharing control and local password changes are implemented. Alert/report delivery, account deletion and other privacy settings, billing lifecycle, per-pen permissions and field accessibility checks remain open. |
| Team management | Owners and managers can create expiring, single-use codes and manage allowed farm roles. Manager restrictions, audit logging and last-owner protection are in place. | Email-link delivery and simple registration have an implementation. Verify real Resend delivery, and complete the wider Farm Hand/Supervisor permission review. |
| Cameras | Provider selector, Blink login/MFA through a private worker, official Wyze sign-in link, and private farm gateway snapshots. Farm Vision records camera snapshots and applies saved, audited camera-to-pen assignments for connected Blink and network-worker cameras. | Wyze Bridge pairing and automatic discovery for selected cameras are implemented. Real hardware acceptance, and camera assignment support for gateway feeds where needed. Rename-safe Blink identity requires a worker version that emits the camera fingerprint. |
| Poultry vision | Permission-controlled private evidence, structured observations, historical snapshot comparisons, and bounded signed frame inputs. ChickenVerse benchmark tools are for research. | Continuous live inference, validated individual bird tracking and counts, heatmaps, behavior models, calibrated scoring, and real-farm model evaluation. Check dataset licensing before any commercial use. |
| Storage and devices | Farm-scoped export, private Blink archiving, supported sensor intake, and Flockence-side signed pen reports and temperature sharing. CI exercised restricted PostgreSQL runtime roles. | Production role rehearsal and activation, real sensor and camera operation, storage retention, wider export/restore acceptance, and live Oriya verification. |
| Offline and mobile | Encrypted browser outbox for mortality, live sample weights, daily egg collections, feed consumption, and farm-wide expenses. Reload and reconnect, idempotent writes and conflict retention are covered in CI. | Multi-lot offline sales, vaccination workflows, other attachment types, and recovery import. One-lot sale drafts can be confirmed online with live stock and withdrawal checks. Offline treatment recording updates the existing withdrawal holds on sync. Offline flock inspections support notes, readings and a private photo. Native Android/iOS packaging, SQLite, signing, and actual device testing remain open. |

### Release evidence

- [PR #19](https://github.com/Darkside246/flockence/pull/19) and [CI](https://github.com/Darkside246/flockence/actions/runs/45887367663) cover the consolidated launch work, onboarding, verified Free signup, and reCAPTCHA for signup.
- [PR #20](https://github.com/Darkside246/flockence/pull/20) and [CI](https://github.com/Darkside246/flockence/actions/runs/45888600869) cover account-form hardening.
- [PR #21](https://github.com/Darkside246/flockence/pull/21) and [CI](https://github.com/Darkside246/flockence/actions/runs/45895653337) cover camera assignment, mobile search, expanded offline records, and the restricted-role checks.
- [Full requirements audit](RELEASE_REQUIREMENTS_AUDIT.md) maps both development briefs to implemented, partial, and open items. The boundaries below guide implementation and release.

## Email team invitations and role limits

The user wants the farm administrator to select a role and enter an email. The recipient should click a single-use link, see which farm they are joining, enter their name and create their password. The farm and role are assigned by the invitation. The email invitation path now exists in code and needs live Resend acceptance before it is considered operational. Wider per-endpoint and per-pen permissions remain a separate review.

### Existing code and compatibility

- [Team screen](../app/team/page.tsx) and [Team API](../app/api/team/route.ts) handle the directory, invitation creation and role changes. Invitations are presently stored as farm-scoped settings with a token digest, role, expiration and actor. Manual codes remain compatible. The Team screen sends recipient-bound invitations and lists pending links, with an authorized revoke action.
- [Local signup](../app/api/auth/signup/route.ts) redeems current codes in the default-farm flow. An emailed invitation must resolve the authoritative target farm without trusting a farm ID supplied by the browser. Make the invited flow safe for non-default farms. Preserve active manual invitations and initial owner setup during rollout.
- [Free signup](../app/api/auth/free-signup/route.ts), [email proof](../lib/free-email-proof.ts), [mail](../lib/mail.ts), and [account form security](../lib/account-form-security.ts) provide existing patterns for possession of an inbox, delivery, throttle and origin checks. Keep joining a team distinct from creating a Free farm.
- [Farm access](../lib/current-user.ts), [Prisma schema](../prisma/schema.prisma) and [tenant scoping](../lib/farm-scope.ts) matter when resolving user identity. A user row currently has one farm and email is globally unique. Handle an email already in the system safely. Do not transfer an existing user, overwrite their password, or promise multi-farm membership without an explicit membership design.
- Keep the stored role values initially. Proposed labels are **Farm Hand** for `WORKER`, **Supervisor** for `MANAGER`, **Read Only** for `READ_ONLY`, and **Owner** for `OWNER`. These labels describe the intended rollout, not a completed review of every endpoint.

### Implementation and live acceptance requirements

1. Tie the invitation to the normalized recipient address, target farm, assigned role, inviter and expiry. Store a digest of an unpredictable token. Keep the raw token out of analytics, request logs and email click tracking.
2. Make opening the link safe for email security scanners. Only the explicit registration submission consumes the invite. Reuse the existing CAPTCHA, origin and rate-limit controls for public form submissions. Keep the recipient's address and role out of editable registration inputs.
3. Create the user, record credentials and consume the invitation atomically. Simultaneous redemption must produce at most one membership. Handle expiry, revocation, replay, delivery failures, and safe reissue. Keep errors for invalid public links generic.
4. Audit actual API coverage. Farm Hands need everyday logs within their farm. Supervisors manage farm operations and the lower roles they are authorized to manage. Read Only must reject writes, and access to sensitive data and exports requires explicit policy. Owners control privileged roles and sensitive settings. Preserve the last Owner requirement. Feature entitlements remain separate from farm roles.
5. Test delivery failures, email and farm binding, expiry, replay, concurrent attempts, unauthorized role changes, ordinary Free signup, existing code redemption, and isolation with the dedicated PostgreSQL tenant role. Test mail against a staging inbox and run the browser registration flow before enabling production delivery.

## Data foundation, projection engine and setup guide (December 8, 2026)

All of this is on GitHub as **draft PRs, not merged and not deployed**. None of it changes the schema, the database or the service configuration. Nothing here has been checked on flockence.com.

### Done (draft PRs)

| PR | What | Checks |
| --- | --- | --- |
| [#180](https://github.com/Darkside246/flockence/pull/180) | `docs/data-foundation/DATA_INVENTORY.md`: read-only audit of 73 models, the routes that write them, calculations, overwrite and duplicate risks, missing values stored as 0, free text, source tracking, and **12 prioritised fixes** (§7). | Documentation only. |
| [#181](https://github.com/Darkside246/flockence/pull/181) | `docs/projection-engine/DESIGN.md`: reference library, flock and house profile, feed, water and growth models, projection records that are never overwritten, the three levels, validation and build order (§9). The owner decisions are recorded in §10. `REFERENCE_VALUES.md` gains the checked Ross 308 and Ross 308 AP 2022 day-42 values and the Ross 2025 handbook water and weighing figures. | Documentation only. |
| [#183](https://github.com/Darkside246/flockence/pull/183) | Farmer setup guide. Each step says why and how, and is ticked against the farm's records. The email goes once per farm to owners at signup or on the first Oriya fetch (never to `@oriya.invalid`). WhatsApp goes through Oriya's signed pull, `POST /api/integrations/oriya/setup-guide` (`flockence.setup-guide.v1`). It also adds `GET`/`POST /api/setup-guide`, and the **Guide & help** page (`/guide`): the checklist plus searchable "How do I…" help. | `npm test` 679 passed; `tsc --noEmit` clean. |

**Owner decisions, December 8, 2026** (recorded in DESIGN.md §10):
- Breed is usually unknown. Keep it optional ("Not known"), and use the span of the held curves when it is missing.
- The reference library and projection tables are approved in principle; each schema change still needs a SQL plan.
- Ranges are 80 %.
- Wastage is set by the farmer and never assumed.
- Downloads of the reference guides are approved.
- The setup guide email stays on by default (9 December 2026).
- Database fixes approved (9 December 2026). Fix 1 approach: an append-only revision table plus an explicit Add or Edit choice on a second save.

### Pending: to build, in order

1. **Review the drafts:** #177 (WhatsApp capture contract), #178 (eggs: no silent overwrite), #180, #181 and #183.
2. **Inventory fix 9, no schema change.** Done as draft [PR #187](https://github.com/Darkside246/flockence/pull/187) (branch `fix/assumed-openings`), awaiting review. Feed store and feeder stock should start from the latest stock count, or say "from an assumed empty start". Bird-days and hen-day % should leave out days with an unknown bird count instead of counting them as zero (`lib/feed-ledger.ts:16-25,98`, `lib/layer-planning.mjs:79`, `lib/farm-engine.mjs:174,505,535`).
3. **Inventory fix 1:** done as draft [PR #188](https://github.com/Darkside246/flockence/pull/188), stacked on #178 (merge #178 first, then retarget #188 to `main`). It adds the append-only `RecordRevision` table, the additive SQL `ops/postgres/add-record-revisions.sql` (release step 14), and an Add or Edit choice on a second daily check or weighing. Tested on a throwaway PostgreSQL 18 database.
4. **Inventory fix 2:** done as draft [PR #191](https://github.com/Darkside246/flockence/pull/191), based on `main`. It adds the additive `SubmissionReceipt` table (`ops/postgres/add-submission-receipts.sql`) and makes a retry key required on every route that creates an event; Oriya alerts are kept once per check. At release, a page opened before the update has to be reloaded once. #188 and #191 both add item 14 to `DEPLOY_RELEASE.md`; whichever merges second renumbers its item to 15.
5. **Inventory fix 3:** done as draft [PR #192](https://github.com/Darkside246/flockence/pull/192), based on `main`. It adds `createdByUserId` and `channel` to the 16 core record tables, filled by the database layer from the signed-in person and how the entry came in; AI-read Quick log entries are `AI_PROPOSED_CONFIRMED`. The additive SQL is `ops/postgres/add-record-source.sql`. Old rows stay "not recorded" except where the channel is certain. #188, #191 and #192 each add item 14 to `DEPLOY_RELEASE.md`; renumber them on merge.
6. **Inventory fixes 4–8 and 10–12**, as listed in DATA_INVENTORY.md §7.
   - Also from #187: include farm-to-farm feed transfers in the feed store figure, as the stock-count reconciliation already does.
7. **Projection engine, one PR per step (DESIGN.md §9):**
   1. reference library tables, with no behaviour change;
   2. profile: breed and sex as codes, a `House` table, feed composition;
   3. a `Projection` table, then `feed-demand-1` at level 1 with a backtest;
   4. `water-demand-1`;
   5. `growth-ref-1` with `WeightSample`;
   6. level-2 adjustments, then level-3 calibration (at least 2 flocks, n0 = 3);
   7. scenarios replacing `lib/scenarios.ts`;
   8. risk, litter and processing models.
8. **Setup guide follow-ups:**
   - Oriya sends the guide when a farm is linked and on the "guide" command. This work is in the Oriya repository, outside these instructions.
   - Done in #183: the Guide & help page. Still to do: add help topics as new screens arrive, and show a link to the guide on the dashboard until set-up is complete.

### Pending: owner actions

- Download the Cobb 500 broiler performance guide in a browser (the site refused automated fetches) so its values can be checked.
- Send the CIMH permission email (rcc@cimh.edu.bb) about commercial use of the climate outlooks.
- Database fixes approved by the owner on 9 December 2026. Each still ships with its reviewed SQL plan in its PR.
- Find a source for water ratios by drinker type (Ross 2025 gives only 1.6–1.8 overall).

## Other open work and dependencies

- **Production RLS and rollout** Follow [Farm storage and isolation](FARM_STORAGE_AND_ISOLATION.md). Use an authorized restored database to verify login, ordinary writes, exports and cross-farm rejection with the actual runtime roles. An additive schema rehearsal is different from a role-policy rehearsal. Keep PostgreSQL credentials and backup material private.
- **Resend and CAPTCHA** Follow [Signup email setup](SIGNUP_EMAIL.md). The active release environment needs the correct domain-restricted sender key and a matching reCAPTCHA v2 or v3 key pair for the actual hostname. The live `33322ad` release uses v2. v3 requires deployment of the later implementation. Test password sign-in and password reset before opening public signup. Verify the real email link with click tracking disabled. Keep the operator's existing session during checks.
- **Camera readiness** Check the service startup and runtime configuration using [VPS startup](VPS_STARTUP_AND_EMAIL.md), [Camera Vision](CAMERA_VISION.md), and [gateway requirements](CAMERA_GATEWAY.md). Wyze Web View is a vendor login link. The separately paired private Wyze Bridge discovers enabled, approved cameras and publishes encrypted snapshots. Live account and camera setup still needs hardware verification.
- **Offline and native apps** Extend the current [offline architecture](SETTINGS_AND_OFFLINE.md) one record type at a time. Preserve encrypted drafts, original-account binding, duplicate prevention, and conflict review. Financial and inventory records need reconciliation rules. Keep a separate native test and distribution track using real Android/iOS devices.
- **Vision and Oriya** Review the [poultry intelligence research](POULTRY_INTELLIGENCE.md) before adding a licensed detector or live tracking. Validate across farm conditions before presenting results as operational signals. For [Oriya Operator](ORIYA_OPERATOR_PENS.md), use an already-authorized premium staging business and linked farm to verify pen lookup, updates, real reminder delivery and downgrade/cross-farm rejection. The Flockence HTTP tests are contract checks, not a WhatsApp end-to-end test.

## Main since the a30b4ab release (checked November 30, 2026)

GitHub `main` is at `566c580` (the merge of PR #59). It is ahead of the last confirmed live revision, `a30b4ab`, and
the live revision has not been re-checked since November 27. Read it from the VPS before deploying.

**Merged into main** (PRs #48 to #88, and #59):
- **Premium redesign** (#58, #60 to #69): every main screen.
- **Accounts and teams:**
  - two-factor sign-in (#80)
  - pen-level access for Farm Hands (#81)
  - farm-wide settings belong to the owner (#57)
  - self-service farm deletion (#78)
  - plans from Oriya and Farm Vision storage limits (#77)
  - a platform console (#82)
- **Email:** alert emails (#76), templates per category (#70), and Resend's refusal reasons (#73).
- **Cameras:**
  - Wyze sign-in and live view (#84, #86)
  - a one-command camera worker per farm (#79)
- **Farm Vision:**
  - reference library (#55)
  - biosecurity and people timeline (#54)
  - layers and eggs (#53)
  - checks of saved recordings (#52)
  - report first, settings in tabs (#75)
  - reports at a glance and a report explorer (#59)
  - accuracy labels (#85)
  - PIO count test and dataset licences (#87)
- **Bird counter:** built and switched off (#56), and moved to RF-DETR, Apache 2.0 (#88).
- **Other:** accessibility pass (#83), offline farm summary (#51), phone install (#49).

**Bird counter: where it stands**
- **Code:** the counter (`services/detector`) and its trainer (`scripts/train-bird-detector.py`) are on main.
  No model has been trained, so it stays off.
- **Guide:** [BIRD_COUNTER_TRAINING.md](BIRD_COUNTER_TRAINING.md) is the step-by-step:
  - export the farm's pictures
  - draw boxes on them in Roboflow
  - train on a DigitalOcean RTX 4000 Ada GPU Droplet ($0.76 an hour, checked November 30)
  - read the report
  - run the counter on the VPS as `flockence-detector.service`, and measure it against the Accuracy labels
- **Accuracy labels hold counts, not boxes.** They measure the counter but cannot train it, so the farm's pictures
  must be boxed first (step 2 of the guide).
- **Open PRs:**
  - [#89](https://github.com/Darkside246/flockence/pull/89) adds the Chicks4FreeID dataset (CC BY 4.0) to the trainer.
  - [#90](https://github.com/Darkside246/flockence/pull/90) counts with the farm's Roboflow workflow until the farm's
    own counter runs.
  - Neither has been tried against real data.
- **Next:** the owner boxes the pictures and runs the training. Record the real training time, cost and
  `report.json` figures in the guide, and the CPU count time on the VPS. If the VPS is too slow, retrain with
  `--size small`.

## Completion criteria for future handoffs

Record the exact GitHub commit, the exact live app revision, CI links and the scope of any stage or production test. List the user-facing behavior separately from provider or VPS configuration still required. Report temporary failures and the recovery outcome. Update this handoff when deployments or priorities change.


## Ported farm-record work (branch `port/local-work-2026-11`, November 26, 2026)

Farm-record features first built on a local branch (November 6–7), ported onto main at 8b9cfb9 as nine commits. Merged
as [PR #30](https://github.com/Darkside246/flockence/pull/30), with the recordings thumbnails ([PR #31](https://github.com/Darkside246/flockence/pull/31)) and the release script ([PR #32](https://github.com/Darkside246/flockence/pull/32)). Deployed in `a30b4ab` on November 27, 2026 (see Production state).

| Area | What it adds | Database (additive, `ops/postgres/`) |
| --- | --- | --- |
| Health cases | Open → monitoring → resolved → closed, reopen with a reason, dated case history, notifiable-disease flag until reported, end a treatment, record a test result. Withdrawal counts from the last dose. | `add-health-case-lifecycle.sql` (new `HealthCaseEvent`) |
| Flocks | Edit a flock's set-up, close an empty broiler flock, delete only after typing DELETE (never when food-traceability records exist). | none |
| Bird ledger | Dead birds counted first in the daily check; died, culled and missing; birds added or moved between houses; corrections with an audit entry; slaughter space check and live-weight estimate. | `add-bird-ledger.sql` (new `BirdMovement`) |
| Feed, water, eggs | Feed left, spilt and returned (eaten is worked out, never typed); water meter or tank readings; broken, household and hatching eggs; house at placement; dead-bird disposal; waste summary. | `add-feed-water-eggs.sql` (new `WaterReading`) |
| Suppliers and feed | Suppliers page and picker; the farm's own feed catalogue and measures; feed recorded by bag, kg, lb or scoop; Feed used card; "Today on your farm" briefing; dashboard section choices; faster dashboard totals. | `add-suppliers-feed-catalogue.sql` (new `FeedProduct`, `FeedProductSupplier`, `FeedMeasure`) |
| Sign-in | "Sign in with Oriya" shown only when this server is linked; a readable page instead of raw JSON; a plain message if the browser will not keep the sign-in. | none |

- **Farm isolation:** every new table is in `lib/farm-scope.ts` (FARM_MODELS and FOREIGN_KEYS) and in `ops/postgres/farm-rls.sql`.
- **Release order on the VPS:**
  1. Verified backup.
  2. The four SQL files above, in that order.
  3. Re-run the farm row-security script if its policies are active.
  4. Deploy the app.
- **Checked:** CI passed on PR #30, and on main at `bf7fefc` and `a30b4ab` (database, farm isolation, restricted roles, typecheck, production build, browser suites). Deployed November 27, 2026; signed-in checks on flockence.com still to do.
- **Not ported, because main covers it:**
  - pen orientation and profile fields (main's multi-pen housing)
  - the farm profile form (`/farm-setup`)
  - the farm "operation" setting
  - theme tokens and experience levels (main rebuilt the themes)
  - the moved menu and fold-away sections
  - the review-branch camera wall, Govee and daily-rounds work
  - the farm-Wi-Fi HTTPS helper (production has a domain)

## GitHub work since the last verified VPS release

The last operator-confirmed application release is `33322ad`. Establish the running Git SHA and worker version before choosing a release. The latest separately reported Blink check confirmed that the private worker returned HTTP 200, was signed in, had no verification code pending, and discovered six cameras. No real footage or end-to-end analysis result was supplied.

| Change | GitHub evidence | Check on the VPS |
| --- | --- | --- |
| Account challenge and browser protections | [PR #20](https://github.com/Darkside246/flockence/pull/20), [reCAPTCHA v3 PR #22](https://github.com/Darkside246/flockence/pull/22) | Test genuine signup and sign-in, rejected challenges, and Resend delivery using the live hostname. |
| Pen assignments and offline records | [PR #21](https://github.com/Darkside246/flockence/pull/21) | Verify permissions, stale assignments, and retries on a second device. |
| Team invitations, expenses and privacy controls | [PR #23](https://github.com/Darkside246/flockence/pull/23) | Test email delivery, expired and reused links, cross-farm denial, and each team role. |
| Offline inspections, private photos and local password changes | [PR #24](https://github.com/Darkside246/flockence/pull/24) | Check photo access, retries, and invalidation of prior sessions after a password change. |
| Private Wyze Bridge discovery | [PR #25](https://github.com/Darkside246/flockence/pull/25) | Pair a real bridge using a selected camera and check revocation and tenant boundaries. |
| Offline treatment entry and withdrawal controls | [PR #26](https://github.com/Darkside246/flockence/pull/26) | Verify replay and withdrawal holds with production-shaped records. |
| One-lot offline sale submission | [PR #27](https://github.com/Darkside246/flockence/pull/27) | Test reconnect confirmation and stock conflicts. Multi-lot sales still need coverage. |
| On-demand live video samples | [PR #28](https://github.com/Darkside246/flockence/pull/28), [camera-vision runbook](./CAMERA_VISION.md) | Verify real Blink and network feeds, concurrent Live View, and a saved comparison. Update app and worker together. |

[Earlier GitHub CI evidence](https://github.com/Darkside246/flockence/actions/runs/45926287374) applies to the revision shown on that run. Check CI for the revision being deployed.

## Owner request: automatic camera vision (November 27, 2026)

The owner wants Farm Vision (https://flockence.com/vision) to work from the farm cameras automatically, not only when
someone presses "Check my flock". This is the next feature to build. It extends checklist item 4 below.

**Requested:**
1. **Pull from the cameras.** Use the connected Blink and network cameras as inspection sources. Today this works
   one inspection at a time, by hand.
2. **Save the pictures.** Keep every captured image on the server, in private farm storage
   (`/var/lib/flockence/vision` on the VPS). Link each image to the camera and the pen that camera is assigned to.
   Blink clips are archived separately by the camera worker (`BLINK_ARCHIVE_CAMERAS`).
3. **Run on a timer.** On a schedule, wake each chosen camera, take a short live video sample (three ordered frames,
   as the manual "Short live video sample" does), and run the vision analysis. No one needs to be signed in.
4. **Automatic notes.** Record each result as a dated observation for that pen. Raise anything flagged for attention
   on the dashboard and in the farm's alerts.

**Design notes for the build:**
- **Per-farm switch and schedule.** Owners and managers turn it on per camera. The interval is chosen from a list
  (for example every 1, 2, 4 or 6 hours). Quiet hours, such as night, are skipped unless chosen.
- **Budget limits.** Each run costs an OpenAI request and wakes a Blink camera, which drains Blink batteries and
  counts against Blink's limits. Set a daily cap per camera and per farm, and show the expected cost per day.
- **One run at a time per camera.** If a run is still going or Live View is open, skip it; don't queue behind it.
  Retry a bounded number of times, then mark the camera "needs attention".
- **Where the timer runs.** Use a systemd timer on the VPS that calls a signed internal route, like
  `flockence-devices.timer`. It reuses the existing live-sample code (`captureVisionVideoSample`,
  `services/blink/video_sample.py`) and the assignment, pen and farm checks in `app/api/vision/route.ts`.
- **Keeping pictures.** Set a retention period (for example 30 days) and a storage cap, and show both in Settings.
- **Turning it off.** One switch stops the schedule. Stopping keeps past results.
- **Recordings.** Running vision on already-recorded clips (Cameras → Recordings) is a separate option. Sample frames
  from a chosen clip the same way the live sample does.

## Review checklist for Claude

Work from GitHub `main` and use the Spaceship VPS for staging. Audit the existing implementation before widening its scope. Record the revision reviewed, test evidence, defects, and remaining work in this document.

1. **Farm isolation and authorization.** Follow the farm scope from authentication to the database, files, camera worker and integration endpoints. Use a fresh restored staging database and the restricted runtime role. Test owner, supervisor, farm hand and read-only permissions, cross-farm IDs, worker tokens, media URLs, and exports. Check that root operations, migrations and backups run under separate credentials.
2. **Live capture.** Start with `app/api/vision/route.ts`, `lib/vision-camera.ts`, `services/blink/app.py` and `services/blink/video_sample.py`. Verify a changed assignment during capture is rejected, a used camera stops after timeout, an already open Live View survives, and a farm cannot sample another farm's device or read its preview. Review the reaper, logout and concurrent starts for races. Exercise malformed playlists, dropped frames and FFmpeg cleanup.
3. **Vision evidence.** Verify the worker returns three valid ordered JPEGs and that history records the pen, camera, capture mode and timestamp with one protected preview. Check compare handling for renamed cameras, different capture modes, missing evidence and low-visibility results. Validate any future tracking and scoring against labeled real farm footage. Include missed detections, occlusions, lighting and identity switches in the evaluation.
4. **Scheduled capture and Oriya.** Design durable, per-farm opt-in jobs with a capture budget, overlapping-run prevention, retry limits, retention and a clear way to stop the schedule. Use the existing Oriya contract for authorized summaries. Check Operator responses using a linked premium farm. Keep any source changes to Flockence.
5. **Release acceptance.** Read the live app SHA and worker version from the VPS. Rehearse backup and restore, check startup after reboot, and run real camera, email, CAPTCHA and mobile/offline checks before recording a feature as live. Keep tokens, camera credentials, farm media and customer records out of issues and handoff notes.
