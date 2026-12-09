// Heat watch (owner's request, Dec 2026): in the tropics the hottest hours (often 11:00 to 14:00) and hot days are when
// birds suffer heat stress. While the watch is on, automatic Farm Vision checks the scheduled cameras more often and
// asks specifically about heat stress. Pure, so the rules are tested without cameras or a database.
//   Hot hours: a daily window (farm time) when checks run more often whatever the temperature.
//   Temperature trigger: whenever the house (or outside) reaches the set temperature, checks run more often, also
//   outside the hot hours, and even in quiet hours, because a hot night is when birds die unseen.
//   Heat forecast (owner, 9 Dec 2026): when a pen's forecast (lib/heat-forecast.ts) puts this hour at alert or worse,
//   the watch is on too, day or night. The owner's thermometers (July-October 2026) put alert hours at about 09:00 to
//   16:00, so those are the default hot hours, and checks can run every 20 minutes (a short video each time).

import { heatIndex, levelFor } from "./heat-forecast-rules.mjs";

export const HEAT_INTERVAL_MINUTES = [15, 20, 30, 60, 90, 120];
export const HEAT_DEFAULTS = Object.freeze({ enabled: false, hotStart: "09:00", hotEnd: "16:00", triggerC: 30, source: "EITHER", useForecast: true, everyMinutes: 20, extraPerDay: 24 });
/** Forecast levels that switch the watch on. */
export const FORECAST_LEVELS = ["ALERT", "DANGER", "EMERGENCY"];
const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The heat-watch part of a schedule, checked. Returns { ok, heat } or { ok: false, error }. */
export function normaliseHeatWatch(input) {
  if (input == null) return { ok: true, heat: { ...HEAT_DEFAULTS } };
  if (typeof input !== "object") return { ok: false, error: "Heat watch settings are not valid." };
  const enabled = input.enabled === true;
  const hotStart = input.hotStart ? String(input.hotStart) : "";
  const hotEnd = input.hotEnd ? String(input.hotEnd) : "";
  if ((hotStart || hotEnd) && (!hhmm.test(hotStart) || !hhmm.test(hotEnd) || hotStart === hotEnd)) return { ok: false, error: "Hot hours need a start and an end time (HH:MM), or neither." };
  const triggerC = input.triggerC === "" || input.triggerC == null ? null : Number(input.triggerC);
  if (triggerC !== null && (!Number.isFinite(triggerC) || triggerC < 20 || triggerC > 45)) return { ok: false, error: "The temperature trigger must be between 20 and 45 °C, or empty." };
  const useForecast = input.useForecast !== false;
  if (enabled && !hotStart && triggerC === null && !useForecast) return { ok: false, error: "Set hot hours, a temperature trigger or the heat forecast." };
  const source = ["HOUSE", "OUTSIDE", "EITHER"].includes(input.source) ? input.source : "EITHER";
  const everyMinutes = Number(input.everyMinutes ?? HEAT_DEFAULTS.everyMinutes);
  if (!HEAT_INTERVAL_MINUTES.includes(everyMinutes)) return { ok: false, error: "Choose how often to check in the heat." };
  const extraPerDay = Number(input.extraPerDay ?? HEAT_DEFAULTS.extraPerDay);
  if (!Number.isInteger(extraPerDay) || extraPerDay < 0 || extraPerDay > 72) return { ok: false, error: "Extra heat checks a day must be 0 to 72." };
  return { ok: true, heat: { enabled, hotStart, hotEnd, triggerC, source, useForecast, everyMinutes, extraPerDay } };
}

const inWindow = (clock, start, end) => (start < end ? clock >= start && clock < end : clock >= start || clock < end);

/**
 * Is the heat watch active now, and why?
 * house: the hottest current house reading (°C) or null; outside: the current outside temperature or null;
 * forecastLevel: the worst level a pen is forecast to be at this hour (lib/heat-forecast.ts), or null.
 * Returns { active, reason: "TEMPERATURE" | "FORECAST" | "HOT_HOURS" | null, tempC, where, level }.
 */
export function heatStatus(heat, clock, house = null, outside = null, forecastLevel = null) {
  if (!heat?.enabled) return { active: false, reason: null, tempC: null, where: null, level: null };
  const candidates = [
    ...(heat.source !== "OUTSIDE" && house != null ? [["house", house]] : []),
    ...(heat.source !== "HOUSE" && outside != null ? [["outside", outside]] : []),
  ];
  const hottest = candidates.sort((a, b) => b[1] - a[1])[0] ?? null;
  const level = heat.useForecast !== false && FORECAST_LEVELS.includes(forecastLevel) ? forecastLevel : null;
  const tempC = hottest?.[1] ?? null, where = hottest?.[0] ?? null;
  if (heat.triggerC != null && hottest && hottest[1] >= heat.triggerC) return { active: true, reason: "TEMPERATURE", tempC, where, level };
  if (level) return { active: true, reason: "FORECAST", tempC, where, level };
  if (heat.hotStart && heat.hotEnd && inWindow(clock, heat.hotStart, heat.hotEnd)) return { active: true, reason: "HOT_HOURS", tempC, where, level };
  return { active: false, reason: null, tempC, where, level };
}

/** The interval while the heat watch is active, never faster than the plan allows. */
export function heatIntervalMinutes(heat, minIntervalHours = 0) {
  return Math.max(heat.everyMinutes, Math.round(minIntervalHours * 60));
}

/** What the Vision check is asked to look for while the heat watch is active. Written by the server, not the farmer. */
export function heatFocus(status) {
  const temp = status.tempC != null ? ` It is ${status.tempC} °C ${status.where === "house" ? "in the house" : "outside"} now.` : "";
  const when = status.reason === "TEMPERATURE" ? "a hot spell" : status.reason === "FORECAST" ? `an hour the heat forecast rates ${String(status.level).toLowerCase()} for a pen` : "the hottest hours of the day";
  return `Heat watch:${temp} This check is during ${when}. Look closely for heat stress: birds panting with open beaks, wings held away from the body, birds spread along the walls or crowding at drinkers and fans, birds lying flat with legs stretched out, few birds at the feeders, and any bird not moving. Say how many birds show these signs and where, whether drinkers have water and fans or curtains are working, and whether this needs action now.`;
}

/** Roughly how many extra checks a day the watch adds, for the settings screen (cameras × hot-hours slots, capped). */
export function heatChecksPerDay(heat, cameras, minIntervalHours = 0) {
  if (!heat?.enabled || !heat.hotStart || !heat.hotEnd) return 0;
  const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  let window = toMin(heat.hotEnd) - toMin(heat.hotStart);
  if (window <= 0) window += 24 * 60;
  return Math.min(heat.extraPerDay, Math.floor(window / heatIntervalMinutes(heat, minIntervalHours)) * cameras);
}

/** Days of thermometer readings needed before the farm's own hot hours are suggested. */
export const SUGGEST_MIN_DAYS = 7;
/** An hour of the day counts as hot when it reached alert on at least this share of days. */
export const SUGGEST_HOT_SHARE = 0.3;

/**
 * The farm's own hot hours from its thermometers, so each farm's heat watch fits its own climate (a 09:00 heat on one
 * side of a country may be 11:00 on the other). readings: [{ sensor, hour: "YYYY-MM-DD HH" in farm time, c, rh }].
 * Each sensor's readings are averaged per hour, then the median across sensors is used, so one brooder thermometer
 * (hot on purpose) does not make every hour look hot. Returns { days, shareByHour: 24 shares 0..1, hotStart, hotEnd }
 * (hotStart null when no hour qualifies), or null with fewer than SUGGEST_MIN_DAYS days of readings.
 */
export function suggestHotHours(readings, { minDays = SUGGEST_MIN_DAYS, share = SUGGEST_HOT_SHARE } = {}) {
  const bySensorHour = new Map();
  for (const r of readings ?? []) {
    const c = Number(r?.c), rh = r?.rh == null ? null : Number(r.rh);
    if (typeof r?.hour !== "string" || !/^\d{4}-\d{2}-\d{2} \d{2}$/.test(r.hour) || !Number.isFinite(c) || rh == null || !Number.isFinite(rh)) continue;
    const key = `${r.sensor}|${r.hour}`;
    const acc = bySensorHour.get(key) ?? { hour: r.hour, c: 0, rh: 0, n: 0 };
    acc.c += c; acc.rh += rh; acc.n += 1;
    bySensorHour.set(key, acc);
  }
  const byHour = new Map();
  for (const a of bySensorHour.values()) {
    const list = byHour.get(a.hour) ?? [];
    list.push(heatIndex(a.c / a.n, a.rh / a.n));
    byHour.set(a.hour, list);
  }
  const hot = Array.from({ length: 24 }, () => ({ hot: 0, seen: 0 }));
  const days = new Set();
  for (const [hour, list] of byHour) {
    const sorted = list.filter((v) => v != null).sort((a, b) => a - b);
    if (!sorted.length) continue;
    const median = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
    const h = Number(hour.slice(11, 13));
    days.add(hour.slice(0, 10));
    hot[h].seen += 1;
    if (levelFor(median) !== "OK") hot[h].hot += 1;
  }
  if (days.size < minDays) return null;
  const shareByHour = hot.map((x) => (x.seen ? Math.round((x.hot / x.seen) * 100) / 100 : 0));
  let best = null, start = null;
  for (let h = 0; h <= 24; h++) {
    if (h < 24 && shareByHour[h] >= share) { if (start === null) start = h; continue; }
    if (start !== null && (!best || h - start > best[1] - best[0])) best = [start, h];
    start = null;
  }
  const clock = (h) => `${String(h % 24).padStart(2, "0")}:00`;
  return { days: days.size, shareByHour, hotStart: best ? clock(best[0]) : null, hotEnd: best ? clock(best[1]) : null };
}
