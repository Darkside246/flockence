# Rollback (Phase 14, directive §79)

Updated 2026-12-04 for **PR #174**, which brings all the modernization work (#136–#173 and sessions 5–6) into `main` in one merge. Nothing is deployed without the owner's approval (D-01), and the owner runs every server command. Before running anything, re-read the live service's working directory, as AGENTS.md requires:

```bash
sudo systemctl show flockence --no-pager -p User -p Group -p WorkingDirectory -p ExecStart
```

## 1. What a rollback has to undo

| Area | Change in #174 | Effect on rollback |
|---|---|---|
| Database schema | **None.** Nothing under `prisma/` or `ops/postgres/` changes. | Nothing to undo. Do not run any SQL to "roll back". |
| Dependencies | **None.** `package.json` and `package-lock.json` are unchanged. | Nothing to undo. |
| Settings files | One optional variable in `.env.example`: `QUICK_LOG_AI` (empty = off). | Leave it unset; the old release ignores it. |
| Service configuration | None. The release script writes the usual `zz-release.conf` drop-in. | The script's undo restores the previous drop-in (section 2). |
| Stored data written by the new release | Uses the existing tables and columns only (details in section 3). | The old release reads every row the new one writes. No clean-up is needed. |

Because the schema is unchanged, **rolling back is an application switch only**. The database backup that the release script takes is a safety net, not part of the normal rollback.

## 2. How to roll back

**A. The new release does not start or does not answer.** `ops/release/switch-release.sh` checks `/login` on the internal port and the running revision after the restart. If either fails, it restores the previous drop-in and restarts the old release by itself (docs/DEPLOY_RELEASE.md, "When it stops"). Nothing else to do; record what happened.

**B. The new release runs, but the owner wants the old one back.** Use the one-line undo command the script prints at the end of the switch (it points `flockence.service` back at the previous release directory). Keep the previous release directory until the new release has been checked on https://flockence.com, because the undo uses it. If the printed line is lost, the equivalent steps are:

1. Read which release is live now: `sudo systemctl show flockence --no-pager -p WorkingDirectory`.
2. Point `/etc/systemd/system/flockence.service.d/zz-release.conf` back at the previous release's `WorkingDirectory` and start command (the previous values are in the release's `--check` output and in docs/FLOCKENCE_HANDOFF.md).
3. `sudo systemctl daemon-reload && sudo systemctl restart flockence`.
4. Check: `sudo -u flockence -H git -C <previous WorkingDirectory> rev-parse HEAD` shows the old revision, and https://flockence.com loads and signs in.

**C. Undo the code on GitHub** (so the next deploy does not bring it back): revert the merge commit of #174 on `main` with a new PR (`git revert -m 1 <merge sha>`). Do not force-push `main`.

**Do not** restore the pre-release database dump to roll back. It would throw away every record the farms entered after the release. Restore it only if data were damaged, which nothing in this release does.

## 3. Records the new release writes, and how the old release reads them

| Behaviour (decision) | What the new release stores | Old release after a rollback |
|---|---|---|
| Daily flock check adds feed and never overwrites it (D-18, #157) | A daily check's feed is a new `FeedUsage` row with id `daily-feed:<submission id>`; a resend of the same check is recognised and not added twice. | Reads the rows normally. Its own daily check goes back to replacing the record for the same flock, date and feed, as before. |
| Egg collection live hens from the flock records (D-17, #156) | `EggCollection.liveHens` is the ledger figure for that date instead of the typed one. | Same column, a better value; nothing to change. |
| Expense retry key (KI-12, #148) | An expense saved online with a retry key has the id `expense:<submission id>`. | Ids are opaque strings; reads and edits work. |
| Layer planning ages (§43, session 5) | One `Setting` row per farm, key `LAYER_PLANNING_V1` (end of lay, start of lay, lead time). | Ignored. Harmless if left. |
| Each farm sees its own operation type (§39, session 5) | Nothing new: it reads the existing `FARM_PROFILE_V1` setting, which Farm setup writes as before. | Unchanged. |
| Overview open and closed sections, theme choice, feed unit | Kept in the browser (`localStorage`), per person. | Ignored. |
| Quick log (#137) | Proposals are saved through the existing record routes, only after the person confirms. With `QUICK_LOG_AI` empty, no model call is made. | The records are ordinary records. |

No release step changes or deletes an existing farm record.

## 4. Checks after a rollback

- https://flockence.com loads and signs in; the overview shows the farm's figures.
- A daily check and an egg collection save.
- Record the rolled-back revision, the reason and the time in docs/FLOCKENCE_HANDOFF.md and in PROGRESS_LOG.md.

## 5. Earlier note kept

| PR / slice | Code rollback | Data or schema effect | Notes |
|---|---|---|---|
| Phase 0 foundation (docs, formula registry, livability and uniformity functions) | Revert the merge commit; redeploy the previous revision. | None: no schema change, no stored value changes. Livability is computed on read. | Only visible effect: a flock whose losses exceed the birds joined (impossible under the ledger) shows a blank livability instead of a negative one. |
