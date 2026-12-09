import { recordEggs } from "@/lib/egg-watch";
import { unlink } from "node:fs/promises";
import { heatFocus, heatIntervalMinutes, heatStatus } from "@/lib/heat-watch-rules.mjs";
import { heatLevelNow } from "@/lib/heat-forecast";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { currentFarmId, runAsFarm, runUnscoped } from "@/lib/farm-scope";
import { runRecordingChecks } from "@/lib/vision-recordings";
import { accountPreferences } from "@/lib/account-preferences";
import { assignedCameraPen } from "@/lib/vision-camera-pens";
import { pollSensorAccounts } from "@/lib/sensor-accounts";
import { penConditions } from "@/lib/sensor-triggers";
import { visionCameras, visionCamerasEnabled, visionLiveEnabled } from "@/lib/vision-camera";
import { AUTOMATIC_MEDIA_PREFIX, runVisionInspection, visionStorageDir } from "@/lib/vision-inspection";
import { shareInspectionWithOriya } from "@/lib/vision-oriya";
import { currentVisionPlan } from "@/lib/vision-plan";
import { monthUsage } from "@/lib/vision-usage";
import { calendarDateInTimeZone, FARM_TIME_ZONE } from "@/lib/poultry-metrics.mjs";
import {
  LEASE_MS, SCHEDULE_KEY, STATE_KEY, camerasToRun, overBudget, scheduleWithinPlan, clockInZone, inQuietHours, readSchedule, readState, recordAttempt,
  type Schedule, type ScheduleState,
} from "@/lib/vision-schedule-rules.mjs";

/**
 * Automatic camera vision (owner request, 2026-11-27). A systemd timer on the VPS calls the internal route every few
 * minutes; each call runs one round:
 *   for every farm that switched it on -> hold the farm (one round at a time) -> skip quiet hours -> inspect the cameras
 *   that are due (most overdue first, within the daily limit) -> remember each result -> delete automatic pictures
 *   older than the farm's keep-days.
 * A round reuses the same inspection as the "Check my flock" button, with the same pen-assignment checks.
 */

type StoredSchedule = Schedule & { updatedBy?: string; updatedAt?: string };

export async function loadSchedule(): Promise<{ schedule: Schedule | null; updatedBy: string | null; state: ScheduleState }> {
  const rows = await prisma.setting.findMany({ where: { farmId: currentFarmId(), key: { in: [SCHEDULE_KEY, STATE_KEY] } } });
  const raw = rows.find((r) => r.key === SCHEDULE_KEY)?.value;
  let updatedBy: string | null = null;
  try { const v = JSON.parse(raw ?? "null") as StoredSchedule | null; updatedBy = typeof v?.updatedBy === "string" ? v.updatedBy : null; } catch { /* unreadable */ }
  return { schedule: readSchedule(raw), updatedBy, state: readState(rows.find((r) => r.key === STATE_KEY)?.value) };
}

export async function saveSchedule(schedule: Schedule, userId: string) {
  const farmId = currentFarmId();
  const value = JSON.stringify({ ...schedule, updatedBy: userId, updatedAt: new Date().toISOString() } satisfies StoredSchedule);
  await prisma.$transaction(async (tx) => {
    const before = await tx.setting.findUnique({ where: { farmId_key: { farmId, key: SCHEDULE_KEY } }, select: { value: true } });
    await tx.setting.upsert({ where: { farmId_key: { farmId, key: SCHEDULE_KEY } }, create: { farmId, key: SCHEDULE_KEY, value }, update: { value } });
    await tx.auditLog.create({ data: {
      farmId, userId, action: "VISION_SCHEDULE_CHANGED", entity: "VisionSchedule", entityId: SCHEDULE_KEY,
      beforeJson: before?.value ?? null, afterJson: value,
    } });
  });
}

async function writeState(state: ScheduleState) {
  const farmId = currentFarmId();
  const value = JSON.stringify(state);
  await prisma.setting.upsert({ where: { farmId_key: { farmId, key: STATE_KEY } }, create: { farmId, key: STATE_KEY, value }, update: { value } });
}

/** Hold the farm for this round, or null when another round is still running. */
async function claimRound(now: Date): Promise<ScheduleState | null> {
  const farmId = currentFarmId();
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"vision-auto:" + farmId}, 0))::text`;
    const row = await tx.setting.findUnique({ where: { farmId_key: { farmId, key: STATE_KEY } }, select: { value: true } });
    const state = readState(row?.value);
    if (state.leaseUntil && Date.parse(state.leaseUntil) > now.getTime()) return null;
    state.leaseUntil = new Date(now.getTime() + LEASE_MS).toISOString();
    const value = JSON.stringify(state);
    await tx.setting.upsert({ where: { farmId_key: { farmId, key: STATE_KEY } }, create: { farmId, key: STATE_KEY, value }, update: { value } });
    return state;
  });
}

const safeKey = /^[A-Za-z0-9_-]+\.(jpg|png|webp|gif)$/;

/** Delete automatic pictures older than keep-days. The written result stays; only its picture goes. */
export async function pruneAutomaticPictures(keepDays: number, now: Date) {
  const cutoff = new Date(now.getTime() - keepDays * 86_400_000);
  const old = await prisma.visionMedia.findMany({
    where: { farmId: currentFarmId(), storageKey: { startsWith: AUTOMATIC_MEDIA_PREFIX }, createdAt: { lt: cutoff } },
    select: { id: true, storageKey: true }, take: 200, orderBy: { createdAt: "asc" },
  });
  const dir = visionStorageDir();
  let removed = 0;
  for (const media of old) {
    if (!safeKey.test(media.storageKey)) continue;
    await prisma.$transaction(async (tx) => {
      await tx.healthObservation.updateMany({ where: { farmId: currentFarmId(), visionMediaId: media.id }, data: { imageUrl: null } });
      await tx.visionMedia.delete({ where: { id: media.id } });
    });
    await unlink(path.join(dir, media.storageKey)).catch(() => undefined);
    removed++;
  }
  return removed;
}

export type FarmRoundResult = { farmId: string; ran: string[]; skipped?: string; pruned?: number };

/** The hottest house reading of the last 45 minutes and the outside temperature of the last 2 hours, then the watch. */
async function currentHeat(schedule: Schedule, clock: string, now: Date) {
  if (!schedule.heat?.enabled) return heatStatus(null, clock);
  const farmId = currentFarmId();
  const [house, outside] = await Promise.all([
    prisma.thermometerReading.aggregate({ where: { farmId, readAt: { gte: new Date(now.getTime() - 45 * 60_000), lte: now } }, _max: { temperatureC: true } }),
    prisma.weatherSnapshot.findFirst({ where: { farmId, observedAt: { gte: new Date(now.getTime() - 2 * 3600_000) } }, orderBy: { observedAt: "desc" }, select: { tempC: true } }),
  ]);
  const h = house._max.temperatureC == null ? null : Number(house._max.temperatureC);
  const o = outside?.tempC == null ? null : Number(outside.tempC);
  const level = schedule.heat.useForecast !== false ? await heatLevelNow(now) : null;
  return heatStatus(schedule.heat, clock, h, o, level);
}

/** One round for the current farm. */
export async function runFarmRound(saved: Schedule, updatedBy: string | null, now: Date): Promise<FarmRoundResult> {
  const farmId = currentFarmId();
  if (!visionCamerasEnabled()) return { farmId, ran: [], skipped: "cameras-off" };
  // The plan decides what may run: the saved schedule cut down to the plan's cameras, timing and daily limit, and
  // nothing once the month's vision spend reaches the plan's budget.
  const { limits } = await currentVisionPlan();
  const schedule = scheduleWithinPlan(saved, limits);
  if (!schedule) return { farmId, ran: [], skipped: "plan" };
  if (overBudget((await monthUsage(now)).costMicros, limits)) return { farmId, ran: [], skipped: "monthly-budget" };
  if (updatedBy && !(await accountPreferences(farmId, updatedBy)).allowVisionImages) return { farmId, ran: [], skipped: "image-sharing-off" };
  const clock = clockInZone(now, FARM_TIME_ZONE);
  const heat = await currentHeat(schedule, clock, now);
  // Quiet hours give way only to a hot spell (temperature trigger or the heat forecast): a hot night is when birds die unseen.
  if (inQuietHours(clock, schedule.quietStart, schedule.quietEnd) && !(heat.active && (heat.reason === "TEMPERATURE" || heat.reason === "FORECAST"))) return { farmId, ran: [], skipped: "quiet-hours" };
  const heatMinutes = heat.active && schedule.heat ? heatIntervalMinutes(schedule.heat, limits.minIntervalHours) : null;
  const capToday = heat.active && schedule.heat ? Math.min(schedule.dailyCap + schedule.heat.extraPerDay, limits.dailyCap) : schedule.dailyCap;

  const state = await claimRound(now);
  if (!state) return { farmId, ran: [], skipped: "round-running" };
  const today = calendarDateInTimeZone(now, FARM_TIME_ZONE) ?? now.toISOString().slice(0, 10);
  if (state.day !== today) { state.day = today; state.runsToday = 0; }
  const ran: string[] = [];
  try {
    const due = camerasToRun(schedule, state, now, today, heatMinutes, capToday);
    if (due.length) {
      const cameras = await visionCameras().catch(() => []);
      for (const entry of due) {
        const matching = cameras.filter((c) => c.name === entry.name);
        const camera = matching.length === 1 ? matching[0] : null;
        if (!camera) {
          state.cameras[entry.name] = recordAttempt(state.cameras[entry.name], now, { ok: false, error: "The camera was not found. It may be offline or renamed." });
          continue;
        }
        const pen = await assignedCameraPen(camera);
        if (!pen) {
          state.cameras[entry.name] = recordAttempt(state.cameras[entry.name], now, { ok: false, error: "Assign this camera to a pen on the Farm Vision page." });
          continue;
        }
        // Readings and picture together: read the sensors again if the last read is over a minute old, then tell the
        // check what this pen's sensors read at the moment of the picture.
        await pollSensorAccounts(false, new Date(), 1).catch(() => 0);
        const conditions = await penConditions(pen.id).catch(() => null);
        const focus = [heat.active ? heatFocus(heat) : null, conditions].filter(Boolean).join(" ");
        state.runsToday += 1;
        const result = await runVisionInspection({
          category: entry.category as never, batchId: null, notes: "", camera,
          video: entry.mode === "video" && visionLiveEnabled(), automatic: true,
          ...(focus ? { focus } : {}), heat: heat.active, eggs: entry.eggs === true,
        }).catch(() => ({ ok: false as const, status: 500, error: "The inspection failed unexpectedly." }));
        const line = recordAttempt(state.cameras[entry.name], new Date(), result.ok
          ? { ok: true, summary: result.analysis.summary, observationId: result.observation.id, severity: result.observation.severity }
          : { ok: false, error: result.error });
        if (result.ok) {
          line.birdsVisible = result.analysis.birdCount?.visible ?? null;
          if (result.panting) (line as typeof line & { panting?: unknown }).panting = result.panting;
          // Egg watch: eggs in view, and a message when they have waited two checks (lib/egg-watch-rules.mjs).
          if (entry.eggs && result.eggs != null) {
            (line as typeof line & { eggs?: number }).eggs = result.eggs;
            if (result.cracked) (line as typeof line & { cracked?: number }).cracked = result.cracked;
            await recordEggs(camera.name, result.pen?.name ?? null, result.eggs, result.capturedAt, schedule.eggWatch, result.cracked ?? null);
          }
          line.questions = [
            ...(result.analysis.stillBirds ?? []).map((b) => `Possible dead or down bird ${b.where}. Please check it.`),
            ...(result.analysis.questions ?? []),
          ].slice(0, 4);
          line.escalate = result.analysis.escalate;
          // Same frames to Oriya (no second camera wake): its count, alerts and the WhatsApp message to the farm.
          line.oriya = await shareInspectionWithOriya({ cameraName: camera.name, penName: result.pen?.name ?? null, frames: result.frames, capturedAt: result.capturedAt, video: result.video })
            .catch(() => ({ sent: false, reason: "FAILED" }));
        }
        if (heat.active) (line as typeof line & { heat?: string }).heat = heat.reason ?? undefined;
        state.cameras[entry.name] = line;
        ran.push(entry.name);
      }
    }
    // Saved recordings across the day: fill in the parts of the last 24 hours not yet checked, within the daily limit.
    const recorded = schedule.recordings && state.runsToday < schedule.dailyCap
      ? await runRecordingChecks(Object.keys(schedule.cameras), schedule.dailyCap - state.runsToday, now).catch(() => ({ ran: [] as string[], used: 0 }))
      : { ran: [] as string[], used: 0 };
    state.runsToday += recorded.used;
    ran.push(...recorded.ran);
    const pruned = await pruneAutomaticPictures(schedule.keepDays, now).catch(() => 0);
    return { farmId, ran, pruned };
  } finally {
    state.leaseUntil = "";
    state.lastRoundAt = now.toISOString();
    await writeState(state);
  }
}

/** Every farm that switched automatic inspections on. Called by the internal timer route. */
export async function runVisionRounds(now = new Date()) {
  const rows = await runUnscoped(() => prisma.setting.findMany({ where: { key: SCHEDULE_KEY }, select: { farmId: true, value: true } }));
  const results: (FarmRoundResult | { farmId: string; error: string })[] = [];
  for (const row of rows) {
    const schedule = readSchedule(row.value);
    if (!schedule?.enabled) continue;
    let updatedBy: string | null = null;
    try { const v = JSON.parse(row.value) as StoredSchedule; updatedBy = typeof v.updatedBy === "string" ? v.updatedBy : null; } catch { /* readSchedule already checked */ }
    results.push(await runAsFarm(row.farmId, () => runFarmRound(schedule, updatedBy, now))
      .catch(() => ({ farmId: row.farmId, error: "round failed" })));
  }
  return results;
}
