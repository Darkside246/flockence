import { prisma } from "@/lib/prisma";
import { currentFarmId } from "@/lib/farm-scope";
import { loadFlockLedger } from "@/lib/flock-ledger";
import { ageOn } from "@/lib/flock-insights";
import { FARM_TIME_ZONE, calendarDateInTimeZone } from "@/lib/poultry-metrics.mjs";
import { LAYOUT_KEY, checkLayout } from "@/lib/sensor-trigger-rules.mjs";
import { HEAT_ACTIONS, HEAT_SOURCE } from "@/lib/heat-stress.mjs";
import {
  HEAT_INDEX_SOURCE, STILL_AIR_MS, THVI_LIMITS, WET_BULB_SOURCE, birdFactors, broodingChecks, heatBriefingItems, heatWindows,
  learnPenOffset, nightSummary, pairReadings, penHours, skyFor, worstLevel, type PenFlock, type PenOffset,
  CHECK_MIN_HOURS, LEVELS, forecastCheck, measuredDayLevels, type HeatLevel,
} from "@/lib/heat-forecast-rules.mjs";
import type { FarmWeather, WeatherHour } from "@/lib/weather";

/**
 * The 48-hour heat forecast for each pen (lib/heat-forecast-rules.mjs has the rules). Reads only:
 *   the farm's latest hourly forecast (the weather timer fetches it every hour, lib/weather.ts),
 *   the pens (Settings "PEN::…" / "PENCFG::…"), the pen thermometers (Settings → Devices → Sensors and pens),
 *   21 days of thermometer and outside readings to learn how each pen differs from outside,
 *   the active flocks in each pen from the flock ledger, with age and latest live weight.
 * A pen with no thermometer still gets a forecast from the outside weather, marked as such.
 */

const DAY = 86_400_000;
const LEARN_DAYS = 21;
const SENSOR_NOW_MINUTES = 30;
/** Learned pen offsets change slowly: kept per farm for 3 hours, so the 10-minute alert round does not reread weeks of readings. */
const OFFSET_CACHE_MS = 3 * 3_600_000;
const offsetCache = new Map<string, { at: number; offsets: Map<string, PenOffset> }>();

const hourFormat = new Intl.DateTimeFormat("en-GB", { timeZone: FARM_TIME_ZONE, hour: "2-digit", hourCycle: "h23" });
const farmHourOf = (ms: number) => Number(hourFormat.format(new Date(ms)));
const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: FARM_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
/** "YYYY-MM-DD HH" on the farm's clock, the same shape as the start of a forecast hour's time. */
const farmHourKey = (ms: number) => `${dayFormat.format(new Date(ms))} ${String(farmHourOf(ms)).padStart(2, "0")}`;

/**
 * The sky (sunny or cloudy) when an outside reading was taken: the cloud cover of the same hour in the forecast stored
 * with that reading. Readings stored before cloud cover was kept have none, and still count for the all-weather offset.
 */
function skyAt(observedAt: Date, forecastJson: string) {
  try {
    const key = farmHourKey(observedAt.getTime());
    const hour = (JSON.parse(forecastJson) as WeatherHour[]).find((h) => typeof h?.time === "string" && h.time.slice(0, 13) === key);
    return hour ? skyFor(hour.cloudPercent ?? null, hour.uv ?? null, farmHourOf(observedAt.getTime())) : null;
  } catch { return null; }
}
function farmClock(now: Date) {
  const date = calendarDateInTimeZone(now, FARM_TIME_ZONE) ?? now.toISOString().slice(0, 10);
  const hour = farmHourOf(now.getTime());
  return { date, hour, fromHour: `${date} ${String(hour).padStart(2, "0")}` };
}

type Pen = { id: string; name: string; housingMode: string; areaM2: number | null };

async function loadPens(farmId: string): Promise<Pen[]> {
  const rows = await prisma.setting.findMany({
    where: { farmId, OR: [{ key: { startsWith: "PEN::" } }, { key: { startsWith: "PENCFG::" } }], NOT: { key: { contains: "::name::" } } },
    select: { id: true, key: true, value: true }, orderBy: { id: "asc" }, take: 400,
  });
  const pens: Pen[] = [];
  for (const row of rows) {
    if (row.key.split("::").length !== 3) continue;
    let v: Record<string, unknown>;
    try { v = JSON.parse(row.value); } catch { continue; }
    const name = typeof v.name === "string" ? v.name.trim() : "";
    if (!name || v.active === false) continue;
    const mode = typeof v.housingMode === "string" && ["OPEN_SIDED_HOT", "OPEN_SIDED_GOOD", "CONTROLLED"].includes(v.housingMode) ? v.housingMode : "OPEN_SIDED_HOT";
    const area = Math.max(0, Number(v.lengthM) || 0) * Math.max(0, Number(v.widthM) || 0);
    pens.push({ id: row.id, name, housingMode: mode, areaM2: area > 0 ? area : null });
  }
  return pens.sort((a, b) => a.name.localeCompare(b.name));
}

async function sensorsByPen(farmId: string, pens: Pen[]) {
  const row = await prisma.setting.findUnique({ where: { farmId_key: { farmId, key: LAYOUT_KEY } }, select: { value: true } });
  const map = new Map<string, string[]>();
  if (!row) return map;
  try {
    const checked = checkLayout(JSON.parse(row.value), new Set(pens.map((p) => p.id)));
    for (const [name, s] of Object.entries(checked.layout?.sensors ?? {}) as [string, { penId: string | null }][]) {
      if (s.penId) map.set(s.penId, [...(map.get(s.penId) ?? []), name]);
    }
  } catch { /* no layout */ }
  return map;
}

async function learnOffsets(farmId: string, sensors: Map<string, string[]>, now: Date) {
  const cached = offsetCache.get(farmId);
  if (cached && now.getTime() - cached.at < OFFSET_CACHE_MS) return cached.offsets;
  const offsets = new Map<string, PenOffset>();
  const names = [...new Set([...sensors.values()].flat())];
  if (names.length) {
    const since = new Date(now.getTime() - LEARN_DAYS * DAY);
    const [outside, readings] = await Promise.all([
      prisma.weatherSnapshot.findMany({ where: { farmId, observedAt: { gte: since } }, select: { observedAt: true, tempC: true, humidityPercent: true, forecastJson: true }, orderBy: { observedAt: "asc" }, take: 5000 }),
      prisma.thermometerReading.findMany({ where: { farmId, sensor: { in: names }, readAt: { gte: since } }, select: { sensor: true, readAt: true, temperatureC: true, humidityPercent: true }, take: 200_000 }),
    ]);
    const out = outside.map((o) => ({ at: o.observedAt.getTime(), c: Number(o.tempC), rh: Number(o.humidityPercent), sky: skyAt(o.observedAt, o.forecastJson) }));
    for (const [penId, own] of sensors) {
      const house = readings.filter((r) => own.includes(r.sensor)).map((r) => ({ at: r.readAt.getTime(), c: Number(r.temperatureC), rh: r.humidityPercent == null ? null : Number(r.humidityPercent) }));
      offsets.set(penId, learnPenOffset(pairReadings(house, out, farmHourOf)));
    }
  }
  offsetCache.set(farmId, { at: now.getTime(), offsets });
  return offsets;
}

/** Each pen's latest thermometer reading from the last 30 minutes; with several thermometers, the hottest (the cautious choice). */
async function sensorsNow(farmId: string, sensors: Map<string, string[]>, now: Date) {
  const names = [...new Set([...sensors.values()].flat())];
  const result = new Map<string, { c: number; rh: number | null; sensor: string; readAt: string }>();
  if (!names.length) return result;
  const rows = await prisma.thermometerReading.findMany({
    where: { farmId, sensor: { in: names }, readAt: { gte: new Date(now.getTime() - SENSOR_NOW_MINUTES * 60_000), lte: new Date(now.getTime() + 60_000) } },
    orderBy: { readAt: "desc" }, distinct: ["sensor"], select: { sensor: true, readAt: true, temperatureC: true, humidityPercent: true },
  });
  for (const [penId, own] of sensors) {
    const hottest = rows.filter((r) => own.includes(r.sensor)).sort((a, b) => Number(b.temperatureC) - Number(a.temperatureC))[0];
    if (hottest) result.set(penId, { c: Number(hottest.temperatureC), rh: hottest.humidityPercent == null ? null : Number(hottest.humidityPercent), sensor: hottest.sensor, readAt: hottest.readAt.toISOString() });
  }
  return result;
}

/** The active flocks in each pen (by name, from the flock ledger's split by house), with age and latest live weight. */
async function flocksByPen(farmId: string, now: Date) {
  const batches = await prisma.batch.findMany({
    where: { farmId, status: "ACTIVE" }, take: 100,
    select: { id: true, name: true, productionType: true, species: true, startDate: true, hatchDate: true },
  });
  const byPen = new Map<string, PenFlock[]>();
  for (const b of batches) {
    const [ledger, weight] = await Promise.all([
      prisma.$transaction((tx) => loadFlockLedger(tx, b.id)),
      prisma.weightRecord.findFirst({ where: { batchId: b.id, liveOrDressed: "LIVE" }, orderBy: [{ date: "desc" }, { createdAt: "desc" }], select: { avgWeightKg: true } }),
    ]);
    const houses = ledger?.balance.ok && Array.isArray(ledger.balance.houses) ? ledger.balance.houses as { name: string; birds: number }[] : [];
    const layer = b.productionType === "LAYER" || String(b.species).toUpperCase() === "LAYER";
    for (const h of houses) {
      if (!Number.isSafeInteger(h.birds) || h.birds <= 0) continue;
      const key = h.name.trim().toLowerCase();
      byPen.set(key, [...(byPen.get(key) ?? []), {
        name: b.name, productionType: layer ? "LAYER" : "BROILER", ageDays: ageOn(b, now), live: h.birds,
        weightKg: weight ? Number(weight.avgWeightKg) : null,
      }]);
    }
  }
  return byPen;
}

async function latestForecast(farmId: string): Promise<{ forecast: WeatherHour[]; fetchedAt: string } | null> {
  const snap = await prisma.weatherSnapshot.findFirst({ where: { farmId }, orderBy: { fetchedAt: "desc" }, select: { forecastJson: true, fetchedAt: true } });
  if (!snap) return null;
  try { return { forecast: JSON.parse(snap.forecastJson) as WeatherHour[], fetchedAt: snap.fetchedAt.toISOString() }; } catch { return null; }
}

const CHECK_DAYS = 14;
const checkCache = new Map<string, { at: number; checks: Map<string, ReturnType<typeof forecastCheck>> }>();

/** "YYYY-MM-DD HH" in farm time. */
const farmStamp = (d: Date) => `${calendarDateInTimeZone(d, FARM_TIME_ZONE) ?? d.toISOString().slice(0, 10)} ${String(farmHourOf(d.getTime())).padStart(2, "0")}`;

/**
 * For each pen with a thermometer: the last 14 farm days, the forecast as it stood at 06:00 (the latest stored
 * forecast fetched by then, which is what a morning message used) against what the pen's own thermometer measured.
 * Uses each pen's current learned offset, so it checks the method as it is today. Cached per farm for 3 hours.
 */
async function forecastChecks(farmId: string, pens: Pen[], sensors: Map<string, string[]>, offsets: Map<string, PenOffset>, now: Date) {
  const cached = checkCache.get(farmId);
  if (cached && now.getTime() - cached.at < OFFSET_CACHE_MS && now.getTime() >= cached.at) return cached.checks;
  const checks = new Map<string, ReturnType<typeof forecastCheck>>();
  const names = [...new Set([...sensors.values()].flat())];
  if (names.length) {
    const since = new Date(now.getTime() - (CHECK_DAYS + 1) * DAY);
    const [snaps, readings] = await Promise.all([
      prisma.weatherSnapshot.findMany({ where: { farmId, fetchedAt: { gte: new Date(since.getTime() - DAY), lte: now } }, select: { fetchedAt: true, forecastJson: true }, orderBy: { fetchedAt: "asc" }, take: 2000 }),
      prisma.thermometerReading.findMany({ where: { farmId, sensor: { in: names }, readAt: { gte: since, lte: now } }, select: { sensor: true, readAt: true, temperatureC: true, humidityPercent: true }, take: 150_000 }),
    ]);
    const stamped = snaps.map((x) => ({ stamp: farmStamp(x.fetchedAt), json: x.forecastJson }));
    const today = farmClock(now).date;
    const dates = [...new Set(readings.map((r) => farmStamp(r.readAt).slice(0, 10)))].filter((d) => d < today).sort().slice(-CHECK_DAYS);
    for (const pen of pens) {
      const own = sensors.get(pen.id);
      if (!own?.length) continue;
      const measured = measuredDayLevels(readings.filter((r) => own.includes(r.sensor)).map((r) => ({
        sensor: r.sensor, hour: farmStamp(r.readAt), c: Number(r.temperatureC), rh: r.humidityPercent == null ? null : Number(r.humidityPercent),
      })));
      const days = [];
      for (const date of dates) {
        if (!measured[date]) continue;
        const morning = [...stamped].reverse().find((x) => x.stamp <= `${date} 06`);
        if (!morning) continue;
        let forecast: WeatherHour[];
        try { forecast = JSON.parse(morning.json) as WeatherHour[]; } catch { continue; }
        const hours = penHours({ forecast, offset: offsets.get(pen.id) ?? null, fromHour: `${date} 00`, hours: 48 }).filter((h) => h.time.slice(0, 10) === date);
        if (hours.length < CHECK_MIN_HOURS) continue;
        const level = hours.reduce((w, h) => (h.level && LEVELS.indexOf(h.level) > LEVELS.indexOf(w) ? h.level : w), "OK" as HeatLevel);
        days.push({ date, forecast: level, measured: measured[date] });
      }
      checks.set(pen.id, forecastCheck(days));
    }
  }
  checkCache.set(farmId, { at: now.getTime(), checks });
  return checks;
}

export async function heatForecast(opts: { now?: Date; weather?: FarmWeather | null } = {}) {
  const now = opts.now ?? new Date();
  const farmId = currentFarmId();
  const clock = farmClock(now);
  const weather = opts.weather ? { forecast: opts.weather.forecast, fetchedAt: opts.weather.fetchedAt } : await latestForecast(farmId);
  const about = {
    index: HEAT_INDEX_SOURCE, wetBulb: WET_BULB_SOURCE, limits: THVI_LIMITS, airMs: STILL_AIR_MS,
    actions: HEAT_ACTIONS.map((a) => ({ ...a, source: `${HEAT_SOURCE}, ${a.page}` })),
  };
  if (!weather || !weather.forecast.length) return { ok: false as const, reason: "No weather forecast yet. Pin the farm's location in Settings so the forecast can be fetched.", about };
  const pens = await loadPens(farmId);
  if (!pens.length) return { ok: false as const, reason: "No pens saved yet. Add your pens on the Housing page to get a forecast for each one.", about };

  const sensors = await sensorsByPen(farmId, pens);
  const [offsets, current, flocks] = await Promise.all([learnOffsets(farmId, sensors, now), sensorsNow(farmId, sensors, now), flocksByPen(farmId, now)]);
  const checks = await forecastChecks(farmId, pens, sensors, offsets, now).catch(() => new Map<string, ReturnType<typeof forecastCheck>>());
  const result = pens.map((pen) => {
    const factors = birdFactors({ flocks: flocks.get(pen.name.toLowerCase()) ?? [], housingMode: pen.housingMode, areaM2: pen.areaM2 });
    const offset = offsets.get(pen.id) ?? null;
    const hours = penHours({ forecast: weather.forecast, offset, factors, fromHour: clock.fromHour, sensorNow: current.get(pen.id) ?? null });
    const windows = heatWindows(hours);
    const nights = factors.rated ? nightSummary(hours) : [];
    const brooding = broodingChecks(hours, flocks.get(pen.name.toLowerCase()) ?? []);
    return {
      id: pen.id, name: pen.name, housingMode: pen.housingMode,
      sensors: sensors.get(pen.id) ?? [], sensorNow: current.get(pen.id) ?? null,
      learned: offset ? { pairs: offset.pairs, allDay: offset.allDay, blocks: Object.keys(offset.blocks).length, sunnyMidday: offset.sky.SUNNY[4] ?? null, cloudyMidday: offset.sky.CLOUDY[4] ?? null } : null,
      flocks: flocks.get(pen.name.toLowerCase()) ?? [], factors, hours, windows, nights, brooding,
      level: factors.rated ? worstLevel(windows) : null,
      check: checks.get(pen.id) ?? null,
    };
  });
  // The weather is for the farm's own pinned location (Settings), never a country-wide figure.
  const place = opts.weather?.location.name
    ?? (await prisma.setting.findUnique({ where: { farmId_key: { farmId, key: "weather_location_name" } }, select: { value: true } }))?.value?.trim()
    ?? null;
  return { ok: true as const, generatedAt: now.toISOString(), weatherFetchedAt: weather.fetchedAt, location: place || "the farm's pinned location", today: clock.date, pens: result, about };
}

/** Briefing pen windows per farm for 10 minutes: the dashboard and the 10-minute alert round share one calculation. */
const BRIEFING_CACHE_MS = 10 * 60_000;
const briefingCache = new Map<string, { at: number; pens: { id: string; name: string; windows: ReturnType<typeof heatWindows>; nights: ReturnType<typeof nightSummary>; nowLevel: string | null }[] }>();

/** The farm's pens from the stored forecast, cached per farm for 10 minutes (shared by the briefing and the heat watch). */
async function cachedPens(now: Date) {
  const farmId = currentFarmId();
  let cached = briefingCache.get(farmId);
  if (!cached || now.getTime() - cached.at >= BRIEFING_CACHE_MS || now.getTime() < cached.at) {
    const f = await heatForecast({ now });
    cached = { at: now.getTime(), pens: f.ok ? f.pens.map((p) => ({ id: p.id, name: p.name, windows: p.windows, nights: p.nights, nowLevel: p.hours[0]?.level ?? null })) : [] };
    briefingCache.set(farmId, cached);
  }
  return cached.pens;
}

/**
 * The worst heat level any pen is forecast to be at this hour (null when unknown), for the camera heat watch.
 * Brooding pens have no level and are left out. Never throws.
 */
export async function heatLevelNow(now = new Date()): Promise<string | null> {
  try {
    const levels = (await cachedPens(now)).map((p) => p.nowLevel).filter((l): l is string => Boolean(l));
    const order = ["OK", "ALERT", "DANGER", "EMERGENCY"];
    return levels.length ? levels.reduce((w, l) => (order.indexOf(l) > order.indexOf(w) ? l : w), "OK") : null;
  } catch {
    return null;
  }
}

/** Briefing items (dashboard and farm alert emails) for danger or worse, from the stored forecast. Never throws. */
export async function heatBriefing(now = new Date()) {
  try {
    const pens = await cachedPens(now);
    const clock = farmClock(now);
    return heatBriefingItems(pens, { date: clock.date, hour: clock.hour });
  } catch {
    return [];
  }
}
