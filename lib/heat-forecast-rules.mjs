// Heat forecast for each pen (owner's request, 8 Dec 2026: "look for heat stress and determine it before it happens").
// Pure, so it is tested without weather, sensors or a database (lib/heat-forecast.ts loads the data).
//
//   1. Weather: the farm's hourly forecast (temperature and humidity), already fetched every hour (lib/weather.ts).
//   2. The pen: how much hotter and more humid the pen runs than outside, by time of day and by sunny or cloudy sky
//      (cloud cover, because a roof in full sun heats the pen), learned from that pen's own
//      thermometer readings set beside the outside weather at the same time. A pen without a thermometer still gets a
//      forecast from the outside weather alone, and says so.
//   3. The heat index: Tao & Xin's temperature-humidity-velocity index (THVI) for broilers, from house temperature,
//      humidity and air speed, with the published thresholds for normal, alert, danger and emergency.
//   4. The birds: age, live weight and kg/m² from the flock records. Brooding chicks are not rated (the index was not
//      made for them); a pen above its hot-climate stocking maximum or with heavy broilers in an open-sided house is
//      raised one level (Ross 2025 p. 98, the same rules as the heat-stress guidance).
// Nothing here is invented: every threshold names its source, and what is not known is said to be not known.

import { OPEN_SIDED_BROODING_ENDS_DAY, OPEN_SIDED_MAX_LIVE_KG } from "./heat-stress.mjs";
import { STOCKING_CEILING_KG_M2 } from "./pen-layout-rules.mjs";
import { cobbTargetC } from "./reference-library.mjs";

export const HEAT_INDEX_SOURCE =
  "Tao & Xin (2003), Acute synergistic effects of air temperature, humidity, and velocity on homeostasis of market-size broilers, Transactions of the ASAE 46(2): 491–497";
export const WET_BULB_SOURCE = "Stull (2011), Wet-bulb temperature from relative humidity and air temperature, J. Appl. Meteor. Climatol. 50: 2267–2269";

/**
 * THVI limits (°C) for exposures of about two hours, from the paper's abstract: normal up to about 34, alert up to 37,
 * danger up to 38, emergency above 38. These match core body temperature rises of 1.0, 2.5 and 4.0 °C. The 2-hour
 * limits are used, not the 90-minute ones (35/38/40), because a tropical afternoon lasts hours, not minutes.
 */
export const THVI_LIMITS = Object.freeze({ ALERT: 34, DANGER: 37, EMERGENCY: 38 });
export const LEVELS = Object.freeze(["OK", "ALERT", "DANGER", "EMERGENCY"]);
/** Air speeds the index was measured at (m/s). Bird-level air speed is not known, so still air (the most cautious) is the default. */
export const STILL_AIR_MS = 0.2;
export const MAX_TESTED_AIR_MS = 1.2;
/** A pen's offset for a 3-hour block of the day needs this many paired readings; the all-day offset needs MIN_ALL_DAY. */
export const MIN_BLOCK_PAIRS = 3;
export const MIN_ALL_DAY_PAIRS = 6;
/** A thermometer reading and an outside reading count as the same time when no more than this many minutes apart. */
export const PAIR_WITHIN_MINUTES = 40;

const num = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const round1 = (x) => Math.round(x * 10) / 10;
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Wet-bulb temperature (°C) from air temperature (°C) and relative humidity (%), Stull 2011 (within about 1 °C for 5–99 % RH). */
export function wetBulbC(tempC, rh) {
  const t = num(tempC), h = num(rh);
  if (t == null || h == null) return null;
  const r = Math.min(99, Math.max(5, h));
  return t * Math.atan(0.151977 * Math.sqrt(r + 8.313659)) + Math.atan(t + r) - Math.atan(r - 1.676331)
    + 0.00391838 * r ** 1.5 * Math.atan(0.023101 * r) - 4.686035;
}

/** Tao & Xin THVI = (0.85 × dry bulb + 0.15 × wet bulb) × V^-0.058, air speed V in m/s kept to the tested 0.2–1.2. */
export function heatIndex(tempC, rh, airMs = STILL_AIR_MS) {
  const t = num(tempC), wb = wetBulbC(tempC, rh);
  if (t == null || wb == null) return null;
  const v = Math.min(MAX_TESTED_AIR_MS, Math.max(STILL_AIR_MS, num(airMs) ?? STILL_AIR_MS));
  return round1((0.85 * t + 0.15 * wb) * v ** -0.058);
}

export function levelFor(index) {
  if (index == null) return null;
  if (index > THVI_LIMITS.EMERGENCY) return "EMERGENCY";
  if (index > THVI_LIMITS.DANGER) return "DANGER";
  if (index > THVI_LIMITS.ALERT) return "ALERT";
  return "OK";
}

const block = (hour) => Math.floor(hour / 3);

/**
 * Cloud cover up to this (%) counts as a sunny hour. WMO cloud amounts: up to 4 oktas (half the sky) is "few" or
 * "scattered" cloud and the sun mostly reaches the roof; 5 oktas or more is "broken" or "overcast".
 */
export const SUNNY_MAX_CLOUD = 50;

/**
 * SUNNY or CLOUDY for a daytime hour (07:00-18:00 farm time, and not when the UV index says the sun is down), or null
 * at night or when the cloud cover is not known: the sun only heats the roof by day.
 */
export function skyFor(cloudPercent, uv, hour) {
  const c = num(cloudPercent);
  if (c == null || !(hour >= 7 && hour < 18)) return null;
  if (num(uv) != null && Number(uv) <= 0) return null;
  return c <= SUNNY_MAX_CLOUD ? "SUNNY" : "CLOUDY";
}

/**
 * Pairs each pen thermometer reading with the outside reading nearest in time (within PAIR_WITHIN_MINUTES).
 * house/outside: [{ at: ms, c, rh, sky? }]; hourOf(ms) gives the hour on the farm's clock. Returns [{ hour, dC, dRh, sky }].
 */
export function pairReadings(house, outside, hourOf, withinMinutes = PAIR_WITHIN_MINUTES) {
  const out = [...outside].filter((o) => num(o.c) != null).sort((a, b) => a.at - b.at);
  if (!out.length) return [];
  const limit = withinMinutes * 60_000;
  const pairs = [];
  for (const h of house) {
    if (num(h.c) == null) continue;
    let lo = 0, hi = out.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (out[mid].at < h.at) lo = mid + 1; else hi = mid; }
    const near = [out[lo], out[lo - 1]].filter(Boolean).sort((a, b) => Math.abs(a.at - h.at) - Math.abs(b.at - h.at))[0];
    if (!near || Math.abs(near.at - h.at) > limit) continue;
    const dRh = num(h.rh) != null && num(near.rh) != null ? Number(h.rh) - Number(near.rh) : null;
    pairs.push({ hour: hourOf(h.at), dC: Number(h.c) - Number(near.c), dRh, sky: near.sky ?? null });
  }
  return pairs;
}

/**
 * The pen's learned difference from outside: the median for each 3-hour block of the day that has enough pairs, and an
 * all-day median as the fallback. Median, so a door left open or a sensor in the sun for an hour does not move it.
 * Daytime blocks are also learned separately for sunny and cloudy hours (sky.SUNNY / sky.CLOUDY), each needing its own
 * MIN_BLOCK_PAIRS, so a pen under a hot roof is not judged by its cloudy days, nor the other way round.
 */
export function learnPenOffset(pairs) {
  const summarise = (rows) => {
    const rh = rows.map((p) => p.dRh).filter((x) => x != null);
    return { dC: round1(median(rows.map((p) => p.dC))), dRh: rh.length ? round1(median(rh)) : 0, pairs: rows.length };
  };
  const blocks = {};
  for (let b = 0; b < 8; b += 1) {
    const rows = pairs.filter((p) => block(p.hour) === b);
    if (rows.length >= MIN_BLOCK_PAIRS) blocks[b] = summarise(rows);
  }
  const sky = { SUNNY: {}, CLOUDY: {} };
  for (const kind of ["SUNNY", "CLOUDY"]) {
    for (let b = 0; b < 8; b += 1) {
      const rows = pairs.filter((p) => p.sky === kind && block(p.hour) === b);
      if (rows.length >= MIN_BLOCK_PAIRS) sky[kind][b] = summarise(rows);
    }
  }
  const allDay = pairs.length >= MIN_ALL_DAY_PAIRS ? summarise(pairs) : null;
  return { pairs: pairs.length, blocks, sky, allDay };
}

/**
 * The offset to use at an hour: that block's for the same sky (sunny or cloudy) when learned, else that block's, else
 * the all-day one, else none (outside weather only). sky says whether a sunny or cloudy offset was used.
 */
export function offsetAt(offset, hour, sky = null) {
  const s = sky ? offset?.sky?.[sky]?.[block(hour)] : null;
  if (s) return { dC: s.dC, dRh: s.dRh, basis: "LEARNED", sky };
  const b = offset?.blocks?.[block(hour)];
  if (b) return { dC: b.dC, dRh: b.dRh, basis: "LEARNED", sky: null };
  if (offset?.allDay) return { dC: offset.allDay.dC, dRh: offset.allDay.dRh, basis: "LEARNED", sky: null };
  return { dC: 0, dRh: 0, basis: "OUTSIDE_ONLY", sky: null };
}

/**
 * What the birds change. Returns { rated, raise (0 or 1), reasons, notes }.
 * flocks: [{ name, productionType, ageDays, live, weightKg }] in the pen; housingMode and areaM2 from the pen record.
 */
export function birdFactors({ flocks = [], housingMode = "OPEN_SIDED_HOT", areaM2 = null } = {}) {
  const notes = [], reasons = [];
  if (!flocks.length) return { rated: true, raise: 0, reasons, notes: ["No flock is housed in this pen in the records."], densityKgM2: null, brooding: false };
  const broilers = flocks.filter((f) => f.productionType !== "LAYER");
  const brooding = broilers.filter((f) => num(f.ageDays) != null && f.ageDays < OPEN_SIDED_BROODING_ENDS_DAY);
  const rated = brooding.length < flocks.length;
  if (brooding.length) notes.push(`${brooding.map((f) => f.name).join(", ")}: brooding chicks (under ${OPEN_SIDED_BROODING_ENDS_DAY} days). The heat index is not for chicks; watch how they spread around the heat.`);
  if (flocks.some((f) => f.productionType === "LAYER")) notes.push("The heat index was measured on broilers; for laying hens use it as a guide.");

  const live = flocks.reduce((s, f) => s + (num(f.live) ?? 0), 0);
  const weighed = flocks.filter((f) => num(f.weightKg) != null && num(f.live));
  const kg = weighed.reduce((s, f) => s + f.live * f.weightKg, 0);
  const densityKgM2 = areaM2 && weighed.length === flocks.length && live ? round1(kg / areaM2) : null;
  const ceiling = STOCKING_CEILING_KG_M2[housingMode];
  let raise = 0;
  if (densityKgM2 != null && ceiling != null && densityKgM2 > ceiling) {
    raise = 1;
    reasons.push(`About ${densityKgM2} kg/m², above the hot-climate maximum of ${ceiling} kg/m² for this house (Ross 2025 p. 98).`);
  }
  const heavy = housingMode === "OPEN_SIDED_HOT" ? broilers.filter((f) => num(f.weightKg) != null && f.weightKg > OPEN_SIDED_MAX_LIVE_KG) : [];
  if (heavy.length) {
    raise = 1;
    reasons.push(`${heavy.map((f) => f.name).join(", ")}: average live weight above ${OPEN_SIDED_MAX_LIVE_KG} kg in an open-sided house (Ross 2025 p. 98).`);
  }
  if (densityKgM2 == null && areaM2 && live) notes.push("No recent live weight for every flock here, so kg/m² is not known.");
  return { rated, raise, reasons, notes, densityKgM2, brooding: brooding.length > 0 };
}

/** Degrees above Cobb's chick target before it is mentioned: the same 3 °C band the flock page uses. */
export const BROODING_BAND_C = 3;

/**
 * Brooding chicks are not rated with the heat index. Instead each brooding flock is compared with Cobb's target air
 * temperature for its age at the forecast humidity (Cobb 2020 table, days 0-20; reference-library.mjs). A note, never
 * an alert: chicks can move away from a heater, so only a pen forecast more than BROODING_BAND_C above target is named.
 * Returns [{ flock, ageDays, time, houseC, houseRh, targetC }], the hottest hour above target for each flock.
 */
export function broodingChecks(hours, flocks) {
  const out = [];
  for (const f of flocks ?? []) {
    if (f.productionType === "LAYER" || num(f.ageDays) == null || f.ageDays >= OPEN_SIDED_BROODING_ENDS_DAY) continue;
    let worst = null;
    for (const h of hours) {
      const dayOffset = Math.round((Date.parse(h.time.slice(0, 10)) - Date.parse(hours[0].time.slice(0, 10))) / 86_400_000);
      const target = cobbTargetC(f.ageDays + dayOffset, h.houseRh);
      if (target == null || h.houseC <= target + BROODING_BAND_C) continue;
      if (!worst || h.houseC - target > worst.houseC - worst.targetC) worst = { flock: f.name, ageDays: f.ageDays + dayOffset, time: h.time, houseC: h.houseC, houseRh: h.houseRh, targetC: target };
    }
    if (worst) out.push(worst);
  }
  return out;
}

/** A live pen reading this far (°C) above the pen's learned value for the hour is shown but not used on its own (not in brooding pens). */
export const SUSPECT_SENSOR_ABOVE_C = 4;

const raised = (level, by) => (level && level !== "OK" && by ? LEVELS[Math.min(LEVELS.length - 1, LEVELS.indexOf(level) + by)] : level);

/**
 * Hour by hour for one pen. forecast: [{ time: "YYYY-MM-DD HH:mm" farm time, tempC, humidityPercent, cloudPercent?, uv? }];
 * fromHour: "YYYY-MM-DD HH" farm time now; sensorNow: { c, rh } from the pen's thermometer in the last 30 minutes, used
 * for the current hour. Returns [{ time, outsideC, outsideRh, cloudPercent, sky, offsetSky, houseC, houseRh, index, level, basis }].
 */
export function penHours({ forecast = [], offset = null, airMs = STILL_AIR_MS, factors = { rated: true, raise: 0 }, fromHour, hours = 48, sensorNow = null }) {
  const rows = forecast.filter((h) => typeof h?.time === "string" && h.time.slice(0, 13) >= fromHour).slice(0, hours);
  return rows.map((h, i) => {
    const hour = Number(h.time.slice(11, 13));
    const sky = skyFor(h.cloudPercent, h.uv, hour);
    const off = offsetAt(offset, hour, sky);
    const learnedC = round1(Number(h.tempC) + off.dC);
    let live = i === 0 && h.time.slice(0, 13) === fromHour && num(sensorNow?.c) != null;
    // A reading far above what the pen usually is at this hour (the owner's sensors 2 and 3 read 44 °C on three July
    // mornings while sensor 1 read 33 °C) is shown with a "check the pen now" note, but on its own it does not decide
    // the level, so one odd reading cannot send a heat message. A brooding pen is the exception: its heaters make it
    // run hot on purpose, and an overheated brooder must never be hidden.
    const sensorSuspect = live && !factors.brooding && off.basis === "LEARNED" && Number(sensorNow.c) > learnedC + SUSPECT_SENSOR_ABOVE_C
      ? { c: Number(sensorNow.c), expectedC: learnedC } : null;
    if (sensorSuspect) live = false;
    const houseC = live ? Number(sensorNow.c) : learnedC;
    const houseRh = live && num(sensorNow.rh) != null ? Number(sensorNow.rh) : Math.min(100, Math.max(5, Math.round(Number(h.humidityPercent) + off.dRh)));
    const index = heatIndex(houseC, houseRh, airMs);
    return {
      time: h.time, outsideC: num(h.tempC), outsideRh: num(h.humidityPercent), cloudPercent: num(h.cloudPercent), sky,
      offsetSky: live ? null : off.sky, houseC, houseRh, index,
      level: factors.rated ? raised(levelFor(index), factors.raise) : null,
      basis: live ? "SENSOR" : off.basis,
      sensorSuspect,
    };
  });
}

/** Runs of consecutive hours at ALERT or above: [{ date, start, end, level (the worst), peakIndex, peakHouseC, peakHouseRh (at the peak index hour), hours }]. */
export function heatWindows(hours) {
  const out = [];
  let run = null;
  const close = () => { if (run) out.push(run); run = null; };
  for (const h of hours) {
    if (!h.level || h.level === "OK") { close(); continue; }
    const date = h.time.slice(0, 10), clock = h.time.slice(11, 16);
    if (!run || run.date !== date) { close(); run = { date, start: clock, end: clock, level: h.level, peakIndex: h.index, peakHouseC: h.houseC, peakHouseRh: h.houseRh ?? null, hours: 0 }; }
    run.end = clock;
    run.hours += 1;
    if (LEVELS.indexOf(h.level) > LEVELS.indexOf(run.level)) run.level = h.level;
    if (h.index > run.peakIndex) { run.peakIndex = h.index; run.peakHouseRh = h.houseRh ?? null; }
    if (h.houseC > run.peakHouseC) run.peakHouseC = h.houseC;
  }
  close();
  return out.map((w) => ({ ...w, end: endOfHour(w.end) }));
}
const endOfHour = (clock) => `${String((Number(clock.slice(0, 2)) + 1) % 24).padStart(2, "0")}:00`;

/** Night is 21:00 to 06:00 on the farm's clock, the same as the farm alerts' quiet hours. */
export const NIGHT_FROM = 21;
export const NIGHT_TO = 6;
/** A night with at least this many hours above the alert line gets a heads-up: the birds get no cool-down after the day. */
export const HOT_NIGHT_HOURS = 3;

/**
 * Each night in the forecast (named by the evening's date): the coolest pen hour and how many hours stay above the
 * alert line. Pens that stay hot at night give the birds no chance to lose the day's heat (owner, 8 Dec 2026).
 * Returns [{ night, coolestC, coolestAt, alertHours, hours, hot }].
 */
export function nightSummary(hours) {
  const nights = new Map();
  for (const h of hours) {
    const hour = Number(h.time.slice(11, 13));
    if (!(hour >= NIGHT_FROM || hour < NIGHT_TO)) continue;
    const date = h.time.slice(0, 10);
    const night = hour >= NIGHT_FROM ? date : dayBefore(date);
    const n = nights.get(night) ?? { night, coolestC: null, coolestAt: null, alertHours: 0, hours: 0 };
    n.hours += 1;
    if (n.coolestC == null || h.houseC < n.coolestC) { n.coolestC = h.houseC; n.coolestAt = h.time; }
    if (h.level && h.level !== "OK") n.alertHours += 1;
    nights.set(night, n);
  }
  return [...nights.values()].map((n) => ({ ...n, hot: n.alertHours >= HOT_NIGHT_HOURS }));
}
function dayBefore(date) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

const WORD = { ALERT: "Heat alert", DANGER: "Heat danger", EMERGENCY: "Heat emergency" };
export const levelWord = (level) => WORD[level] ?? "No heat stress expected";

/** "Heat danger tomorrow 11:00–15:00 (house up to 35.2 °C, 70% humidity at the worst hour)." today: "YYYY-MM-DD" farm time. */
export function windowText(w, today) {
  const tomorrow = nextDay(today);
  const day = w.date === today ? "today" : w.date === tomorrow ? "tomorrow" : `on ${w.date}`;
  const rh = w.peakHouseRh != null ? `, ${Math.round(w.peakHouseRh)}% humidity at the worst hour` : "";
  return `${levelWord(w.level)} ${day} ${w.start}–${w.end} (house up to ${w.peakHouseC} °C${rh}).`;
}
export function nextDay(date) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** The worst level in a list of windows, or "OK". */
export function worstLevel(windows) {
  return windows.reduce((w, x) => (LEVELS.indexOf(x.level) > LEVELS.indexOf(w) ? x.level : w), "OK");
}

/**
 * Briefing items for the dashboard and the farm alert emails (lib/farm-alert-rules.mjs decides when they go out).
 * Only DANGER and EMERGENCY become items, so a normal hot afternoon does not send a warning every day:
 *   today: urgent from 06:00 (so nobody is woken at night for an afternoon) until the window ends;
 *   tomorrow: "attention", only from 15:00 farm time, so it arrives the evening before.
 * A hot night (HOT_NIGHT_HOURS or more above the alert line, 21:00-06:00) tonight is "attention" from 15:00, so it
 * arrives before dark even when no hour reaches danger.
 * pens: [{ id, name, windows, nights }]; local: { date, hour }.
 */
export function heatBriefingItems(pens, local) {
  const items = [];
  const tomorrow = nextDay(local.date);
  for (const p of pens) {
    for (const w of p.windows ?? []) {
      if (w.level !== "DANGER" && w.level !== "EMERGENCY") continue;
      const endHour = Number(w.end.slice(0, 2)) || 24;
      if (w.date === local.date && local.hour >= 6 && local.hour < endHour) {
        items.push({ id: `heat-${p.id}-${w.date}-today`, tone: "urgent", text: `${p.name}: ${windowText(w, local.date)} Get water, air and feeding times ready before it starts.`, action: { label: "See the heat forecast", href: "/housing#heat-forecast" }, basis: "Heat forecast from the weather, the pen and the birds" });
      } else if (w.date === tomorrow && local.hour >= 15) {
        items.push({ id: `heat-${p.id}-${w.date}-ahead`, tone: "attention", text: `${p.name}: ${windowText(w, local.date)}`, action: { label: "See the heat forecast", href: "/housing#heat-forecast" }, basis: "Heat forecast from the weather, the pen and the birds" });
      }
    }
  }
  for (const p of pens) {
    const tonight = (p.nights ?? []).find((n) => n.night === local.date && n.hot);
    if (tonight && local.hour >= 15) {
      items.push({ id: `heat-${p.id}-${tonight.night}-night`, tone: "attention", text: `${p.name}: hot night expected, ${tonight.alertHours} hours above the heat alert line between 21:00 and 06:00 (coolest about ${tonight.coolestC} °C). The birds get no cool-down after the day: keep water flowing and air moving overnight.`, action: { label: "See the heat forecast", href: "/housing#heat-forecast" }, basis: "Heat forecast from the weather, the pen and the birds" });
    }
  }
  // One item per pen and day: the first (earliest) window of each.
  const seen = new Set();
  return items.filter((i) => (seen.has(i.id) ? false : (seen.add(i.id), true)));
}

/** Hours of a day that need a pen reading before that day can be checked against the forecast. */
export const CHECK_MIN_HOURS = 18;

/**
 * The worst level each farm day reached in a pen's own thermometer readings: readings [{ hour: "YYYY-MM-DD HH" farm
 * time, c, rh }] are averaged per hour (several thermometers: the hottest hour average, as the forecast does), rated
 * with the same index, and days with fewer than CHECK_MIN_HOURS hours are left out. Returns { date: level }.
 */
export function measuredDayLevels(readings, airMs = STILL_AIR_MS) {
  const byHour = new Map();
  for (const r of readings ?? []) {
    const c = num(r?.c), rh = num(r?.rh);
    if (typeof r?.hour !== "string" || c == null || rh == null) continue;
    const key = `${r.sensor ?? ""}|${r.hour}`;
    const a = byHour.get(key) ?? { hour: r.hour, c: 0, rh: 0, n: 0 };
    a.c += c; a.rh += rh; a.n += 1;
    byHour.set(key, a);
  }
  const hottest = new Map();
  for (const a of byHour.values()) {
    const index = heatIndex(a.c / a.n, a.rh / a.n, airMs);
    if (index != null && !(hottest.get(a.hour) >= index)) hottest.set(a.hour, index);
  }
  const days = new Map();
  for (const [hour, index] of hottest) {
    const d = days.get(hour.slice(0, 10)) ?? { hours: 0, level: "OK" };
    d.hours += 1;
    const level = levelFor(index);
    if (LEVELS.indexOf(level) > LEVELS.indexOf(d.level)) d.level = level;
    days.set(hour.slice(0, 10), d);
  }
  return Object.fromEntries([...days].filter(([, d]) => d.hours >= CHECK_MIN_HOURS).map(([date, d]) => [date, d.level]));
}

/**
 * How the forecast did against what the pen's thermometer measured, day by day, at the level that sends a message
 * (danger or worse). days: [{ date, forecast: level, measured: level }]. Returns { days, caught, missed, falseAlarms,
 * forecastDanger, measuredDanger, misses: [dates], falseDays: [dates] }.
 */
export function forecastCheck(days) {
  const warn = (l) => LEVELS.indexOf(l) >= LEVELS.indexOf("DANGER");
  const rows = (days ?? []).filter((d) => LEVELS.includes(d?.forecast) && LEVELS.includes(d?.measured));
  const caught = rows.filter((d) => warn(d.forecast) && warn(d.measured));
  const misses = rows.filter((d) => !warn(d.forecast) && warn(d.measured)).map((d) => d.date);
  const falseDays = rows.filter((d) => warn(d.forecast) && !warn(d.measured)).map((d) => d.date);
  return {
    days: rows.length, caught: caught.length, missed: misses.length, falseAlarms: falseDays.length,
    forecastDanger: rows.filter((d) => warn(d.forecast)).length, measuredDanger: rows.filter((d) => warn(d.measured)).length,
    misses, falseDays,
  };
}
