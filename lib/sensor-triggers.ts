import { prisma } from "@/lib/prisma";
import { pollSensorAccounts } from "@/lib/sensor-accounts";
import { currentFarmId, runAsFarm, runUnscoped } from "@/lib/farm-scope";
import { accountPreferences } from "@/lib/account-preferences";
import { camerasWithPens } from "@/lib/vision-camera-pens";
import { recordCameraClip, visionCameras, visionCamerasEnabled, visionLiveEnabled, type VisionCamera } from "@/lib/vision-camera";
import { runVisionInspection } from "@/lib/vision-inspection";
import { shareInspectionWithOriya } from "@/lib/vision-oriya";
import { visionPens } from "@/lib/vision-pens";
import { currentVisionPlan } from "@/lib/vision-plan";
import { monthUsage } from "@/lib/vision-usage";
import { overBudget } from "@/lib/vision-schedule-rules.mjs";
import { calendarDateInTimeZone, FARM_TIME_ZONE } from "@/lib/poultry-metrics.mjs";
import {
  checkLayout, dueTriggers, emptyLayout, LAYOUT_KEY, markFired, readingStatus, readState, STATE_KEY, triggerFocus,
  type Layout, type TriggerState,
} from "@/lib/sensor-trigger-rules.mjs";

/**
 * Pen sensors (Settings → Devices → Sensors and pens): which readings the dashboard shows, which pen each sensor is in,
 * and the temperature limits that wake that pen's camera. Every 10 minutes (the vision round timer), after the sensors
 * are read: a pen whose sensor is past its limit gets a Farm Vision check of its own camera (an alert through Oriya,
 * including WhatsApp), then, if chosen, the camera records a clip at the Blink app's clip length. A cooldown per pen and
 * a daily limit stop a long hot spell from repeating; the farm's Vision plan, monthly budget and picture-sharing choice
 * still apply.
 */

type Stored = Layout & { updatedBy?: string; updatedAt?: string };

async function readSetting(key: string) {
  return (await prisma.setting.findUnique({ where: { farmId_key: { farmId: currentFarmId(), key } }, select: { value: true } }))?.value ?? null;
}
async function writeSetting(key: string, value: string) {
  const farmId = currentFarmId();
  await prisma.setting.upsert({ where: { farmId_key: { farmId, key } }, create: { farmId, key, value }, update: { value } });
}

export async function loadLayout(): Promise<Stored> {
  const text = await readSetting(LAYOUT_KEY);
  if (!text) return emptyLayout();
  try {
    const raw = JSON.parse(text) as Stored;
    const checked = checkLayout(raw, new Set(Object.values(raw.sensors ?? {}).map((s) => s?.penId).filter(Boolean) as string[]));
    return checked.layout ? { ...checked.layout, updatedBy: raw.updatedBy, updatedAt: raw.updatedAt } : emptyLayout();
  } catch { return emptyLayout(); }
}

export async function saveLayout(input: unknown, userId: string) {
  const pens = await visionPens();
  const checked = checkLayout(input, new Set(pens.map((p) => p.id)));
  if (!checked.layout) return { error: checked.error };
  const stored: Stored = { ...checked.layout, updatedBy: userId, updatedAt: new Date().toISOString() };
  await writeSetting(LAYOUT_KEY, JSON.stringify(stored));
  return { layout: checked.layout };
}

/** Every sensor heard from in the last 7 days, with its latest reading. */
async function latestReadings(days = 7) {
  const rows = await prisma.thermometerReading.findMany({
    where: { farmId: currentFarmId(), readAt: { gte: new Date(Date.now() - days * 86_400_000) } },
    orderBy: { readAt: "desc" }, distinct: ["sensor"],
    select: { sensor: true, readAt: true, temperatureC: true, humidityPercent: true, source: true },
  });
  return rows.map((r) => ({ sensor: r.sensor, readAt: r.readAt, temperatureC: Number(r.temperatureC), humidityPercent: r.humidityPercent == null ? null : Number(r.humidityPercent), source: r.source }));
}

/** Settings view: every sensor, the farm's pens (and how many cameras each has), the layout and recent triggers. */
export async function sensorSettings() {
  const [layout, readings, pens, stateText, cameras] = await Promise.all([
    loadLayout(), latestReadings(), visionPens(), readSetting(STATE_KEY), visionCamerasEnabled() ? visionCameras().catch(() => []) : Promise.resolve([]),
  ]);
  const withPens = await camerasWithPens(cameras).catch(() => []);
  const camerasByPen = new Map<string, string[]>();
  for (const c of withPens) if (c.pen) camerasByPen.set(c.pen.id, [...(camerasByPen.get(c.pen.id) ?? []), `${c.name}${c.source === "blink" ? "" : " (pictures only)"}`]);
  const names = [...new Set([...readings.map((r) => r.sensor), ...Object.keys(layout.sensors)])].sort((a, b) => a.localeCompare(b));
  return {
    layout: { show: layout.show, cooldownMinutes: layout.cooldownMinutes, dailyLimit: layout.dailyLimit },
    sensors: names.map((name) => {
      const r = readings.find((x) => x.sensor === name) ?? null;
      const rule = layout.sensors[name] ?? { show: true, penId: null, highC: null, lowC: null, record: true };
      return { name, ...rule, latest: r ? { readAt: r.readAt.toISOString(), temperatureC: r.temperatureC, humidityPercent: r.humidityPercent, source: r.source } : null, status: readingStatus(r?.temperatureC ?? null, rule) };
    }),
    pens: pens.map((p) => ({ id: p.id, name: p.name, cameras: camerasByPen.get(p.id) ?? [] })),
    events: readState(stateText).events.slice(0, 15),
    camerasOn: visionCamerasEnabled(),
  };
}

/** Dashboard card: the ticked sensors' latest readings (temperature and/or humidity as chosen), with pen and status. */
export async function sensorBoard() {
  const [layout, readings, pens] = await Promise.all([loadLayout(), latestReadings(2), visionPens()]);
  const penName = new Map(pens.map((p) => [p.id, p.name]));
  return {
    show: layout.show,
    sensors: readings
      .filter((r) => layout.sensors[r.sensor]?.show !== false)
      .map((r) => {
        const rule = layout.sensors[r.sensor] ?? null;
        return { name: r.sensor, pen: rule?.penId ? penName.get(rule.penId) ?? null : null, readAt: r.readAt.toISOString(),
          temperatureC: layout.show.temperature ? r.temperatureC : null, humidityPercent: layout.show.humidity ? r.humidityPercent : null,
          status: readingStatus(r.temperatureC, rule), highC: rule?.highC ?? null, lowC: rule?.lowC ?? null };
      })
      .sort((a, b) => (a.pen ?? "~").localeCompare(b.pen ?? "~") || a.name.localeCompare(b.name)),
  };
}

/**
 * What a camera capture is told about its pen's conditions: the latest reading of each sensor in that pen, if read in
 * the last 15 minutes. Read just before the capture (see the vision round), so picture and readings belong together.
 */
export async function penConditions(penId: string, now = new Date()): Promise<string | null> {
  const layout = await loadLayout();
  const names = Object.entries(layout.sensors).filter(([, s]) => s.penId === penId).map(([name]) => name);
  if (!names.length) return null;
  const rows = await prisma.thermometerReading.findMany({
    where: { farmId: currentFarmId(), sensor: { in: names }, readAt: { gte: new Date(now.getTime() - 15 * 60_000), lte: new Date(now.getTime() + 60_000) } },
    orderBy: { readAt: "desc" }, distinct: ["sensor"], select: { sensor: true, readAt: true, temperatureC: true, humidityPercent: true },
  });
  if (!rows.length) return null;
  const parts = rows.map((r) => {
    const minutes = Math.max(0, Math.round((now.getTime() - r.readAt.getTime()) / 60_000));
    return `${r.sensor} ${Number(r.temperatureC).toFixed(1)} °C${r.humidityPercent == null ? "" : `, ${Math.round(Number(r.humidityPercent))}% humidity`} (${minutes ? `${minutes} min` : "under a minute"} before this picture)`;
  });
  return `Pen sensor readings at the time of this picture: ${parts.join("; ")}. Say whether the birds' behaviour fits these conditions.`;
}

/** The Read now button: every connected sensor account, straight away (the route limits it to once a minute per farm). */
export async function readSensorsNow() {
  return { stored: await pollSensorAccounts(true).catch(() => 0) };
}

type Outcome = { checked: number; recorded: number; cameras: string[]; note: string | null };

/** Acts on one pen: its own cameras (at most two), a Farm Vision check each, then a clip from each Blink camera. */
async function actOnPen(cameras: VisionCamera[], focus: string, penName: string | null, record: boolean): Promise<Outcome> {
  const out: Outcome = { checked: 0, recorded: 0, cameras: [], note: null };
  const notes: string[] = [];
  for (const camera of cameras.slice(0, 2)) {
    out.cameras.push(camera.name);
    const result = await runVisionInspection({ category: "PEN" as never, batchId: null, notes: "", camera, video: camera.source === "blink" && visionLiveEnabled(), automatic: true, focus })
      .catch(() => ({ ok: false as const, status: 500, error: "The check failed unexpectedly." }));
    if (result.ok) {
      out.checked += 1;
      await shareInspectionWithOriya({ cameraName: camera.name, penName, frames: result.frames, capturedAt: result.capturedAt, video: result.video }).catch(() => null);
    } else notes.push(`${camera.name}: ${result.error}`);
    // After the check, so the camera is not asked to record while it is still sending the check's pictures.
    if (record) {
      const clip = await recordCameraClip(camera);
      if (clip.recording) { out.recorded += 1; if (!clip.archived) notes.push(`${camera.name}: recording, but this camera is not in BLINK_ARCHIVE_CAMERAS, so the clip stays in Blink only.`); }
      else if (camera.source === "blink") notes.push(`${camera.name}: ${clip.reason}`);
    }
  }
  if (!cameras.length) notes.push("No camera is assigned to this pen (Farm Vision → camera → pen).");
  out.note = notes.length ? notes.join(" ").slice(0, 500) : null;
  return out;
}

/** One farm: any pens past their limits right now. */
export async function runSensorTriggers(now = new Date()) {
  const farmId = currentFarmId();
  const layout = await loadLayout();
  if (!Object.values(layout.sensors).some((s) => s.penId && (s.highC !== null || s.lowC !== null))) return { farmId, fired: 0 };
  const latest = new Map((await latestReadings(1)).map((r) => [r.sensor, { temperatureC: r.temperatureC, readAt: r.readAt }]));
  const state: TriggerState = readState(await readSetting(STATE_KEY));
  const today = calendarDateInTimeZone(now, FARM_TIME_ZONE) ?? now.toISOString().slice(0, 10);
  const due = dueTriggers({ latest, layout, state, now, today });
  if (!due.length) return { farmId, fired: 0 };

  // Cameras may run only when they are switched on, the person who set the limits allows pictures to be analysed, and
  // the Vision plan's monthly budget is not spent. Otherwise the event is still recorded, with the reason.
  let blocked: string | null = null;
  if (!visionCamerasEnabled()) blocked = "Cameras are switched off on this server.";
  else if (layout.updatedBy && !(await accountPreferences(farmId, layout.updatedBy)).allowVisionImages) blocked = "Picture analysis is switched off in the account preferences of the person who set these limits.";
  else if (overBudget((await monthUsage(now)).costMicros, (await currentVisionPlan()).limits)) blocked = "This month's Farm Vision budget is used up.";

  const [pens, cameras] = await Promise.all([visionPens(), blocked ? Promise.resolve([]) : visionCameras().catch(() => [])]);
  const penName = new Map(pens.map((p) => [p.id, p.name]));
  const withPens = blocked ? [] : await camerasWithPens(cameras);
  const outcomes = [];
  for (const t of due) {
    const name = penName.get(t.penId) ?? null;
    const own = withPens.filter((c) => c.pen?.id === t.penId).map((c) => cameras.find((x) => x.name === c.name)).filter(Boolean) as VisionCamera[];
    const result = blocked ? { checked: 0, recorded: 0, cameras: [], note: blocked } : await actOnPen(own, triggerFocus(t, name), name, t.record);
    outcomes.push({ ...t, penName: name, ...result });
  }
  await writeSetting(STATE_KEY, JSON.stringify(markFired(state, today, outcomes, now)));
  return { farmId, fired: outcomes.length };
}

/** Every farm with pen limits set. Called by the vision round timer, after the sensors are read. */
export async function runAllSensorTriggers(now = new Date()) {
  const rows = await runUnscoped(() => prisma.setting.findMany({ where: { key: LAYOUT_KEY }, select: { farmId: true } }));
  const results = [];
  for (const row of rows) results.push(await runAsFarm(row.farmId, () => runSensorTriggers(now)).catch(() => ({ farmId: row.farmId, fired: 0, error: "failed" })));
  return { farms: results.length, fired: results.reduce((n, r) => n + r.fired, 0) };
}
