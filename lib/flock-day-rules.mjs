// AgriData 1d: flock-day facts. One row = one flock on one calendar day (farm time). Pure, so the grain rules are tested
// without a database. Readings that arrive many times a day (house sensors, weather) are reduced to daily values
// FIRST and only then joined to the flock's day; feed, deaths and water are summed per day. Nothing is multiplied by a
// join, and a day without a record says so (null), never zero.
import { birdBalance } from "./farm-engine.mjs";

export const FLOCK_DAY_VERSION = 1;
export const HOT_DAY_C = 32;

/** "-04:00" → -240 */
export function offsetMinutes(offset) {
  const m = String(offset ?? "").match(/^([+-])(\d{2}):(\d{2})$/);
  return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
}

/** The farm-time calendar day of a moment. Calendar dates stored at UTC midnight keep their own date. */
export function farmDay(at, minutes) {
  const d = new Date(at);
  return new Date(d.getTime() + minutes * 60_000).toISOString().slice(0, 10);
}
const isoDay = (d) => new Date(d).toISOString().slice(0, 10);

/** Readings reduced to one value per day: count, min, max and mean. */
export function dailyReadings(readings, minutes, field) {
  const byDay = new Map();
  for (const r of readings) {
    const v = Number(r[field]);
    if (r[field] == null || !Number.isFinite(v)) continue;
    const k = farmDay(r.at, minutes);
    const d = byDay.get(k) ?? { n: 0, sum: 0, min: Infinity, max: -Infinity };
    d.n += 1; d.sum += v; d.min = Math.min(d.min, v); d.max = Math.max(d.max, v);
    byDay.set(k, d);
  }
  const out = new Map();
  for (const [k, d] of byDay) out.set(k, { n: d.n, min: round(d.min), max: round(d.max), mean: round(d.sum / d.n) });
  return out;
}
const round = (v, p = 2) => Math.round(v * 10 ** p) / 10 ** p;

/**
 * Builds the flock's days from `from` to `to` (inclusive).
 * events/headCounts: as the flock ledger uses them. deaths: [{ date, quantity }] (died, culled, missing).
 * feedDays: feederConsumption().days. water: [{ date, litres }]. weights: [{ date, avgKg }] (live only).
 * house / outside: [{ at, temperatureC|tempC, humidityPercent }] raw readings.
 */
export function buildFlockDays({ initialBirds, events = [], headCounts = [], from, to, deaths = [], feedDays = [], water = [], weights = [], house = [], outside = [], offset = "-04:00" }) {
  const minutes = offsetMinutes(offset);
  const sumBy = (rows, pick) => { const m = new Map(); for (const r of rows) { const k = isoDay(r.date); m.set(k, round((m.get(k) ?? 0) + pick(r), 3)); } return m; };
  const deathsByDay = sumBy(deaths, (r) => r.quantity);
  const waterByDay = sumBy(water.filter((w) => w.litres != null), (r) => Number(r.litres));
  const feedByDay = new Map(feedDays.map((f) => [f.date, f]));
  const weightByDay = new Map(); for (const w of weights) weightByDay.set(isoDay(w.date), Number(w.avgKg));
  const houseT = dailyReadings(house, minutes, "temperatureC"), houseH = dailyReadings(house, minutes, "humidityPercent");
  const outT = dailyReadings(outside, minutes, "tempC"), outH = dailyReadings(outside, minutes, "humidityPercent");
  const rows = [];
  const start = new Date(isoDay(from) + "T00:00:00Z"), end = new Date(isoDay(to) + "T00:00:00Z");
  for (let d = new Date(start); d <= end; d = new Date(d.getTime() + 86_400_000)) {
    const k = isoDay(d);
    const b = birdBalance({ initialBirds, events, headCounts, asOf: d });
    const f = feedByDay.get(k);
    const hot = (houseT.get(k)?.max ?? outT.get(k)?.max ?? null);
    rows.push({
      day: k,
      liveBirds: b.ok ? b.live : null,
      deaths: deathsByDay.get(k) ?? 0, // a day with no loss recorded is a real zero: losses are recorded when they happen
      feedIssuedKg: f ? f.issuedKg : null,
      feedEatenKg: f && f.status === "CALCULATED" ? f.eatenKg : null,
      waterL: waterByDay.has(k) ? waterByDay.get(k) : null,
      avgWeightKg: weightByDay.get(k) ?? null,
      houseTempMinC: houseT.get(k)?.min ?? null, houseTempMaxC: houseT.get(k)?.max ?? null, houseHumidityMean: houseH.get(k)?.mean ?? null, houseReadings: houseT.get(k)?.n ?? 0,
      outsideTempMaxC: outT.get(k)?.max ?? null, outsideTempMeanC: outT.get(k)?.mean ?? null, outsideHumidityMean: outH.get(k)?.mean ?? null, outsideReadings: outT.get(k)?.n ?? 0,
      hotDay: hot === null ? null : hot >= HOT_DAY_C,
    });
  }
  return rows;
}

/**
 * Losses on hot days compared with other days of the same flock: deaths per 1,000 live birds per day. A comparison to
 * look into, never a cause. Needs at least 3 hot days and 3 other days with a temperature, otherwise it is missing.
 */
export function hotDayComparison(days) {
  const rate = (rows) => {
    const usable = rows.filter((r) => r.liveBirds && r.liveBirds > 0);
    if (!usable.length) return null;
    return round(usable.reduce((s, r) => s + (r.deaths / r.liveBirds) * 1000, 0) / usable.length, 2);
  };
  const hot = days.filter((d) => d.hotDay === true), other = days.filter((d) => d.hotDay === false);
  if (hot.length < 3 || other.length < 3) return { status: "MISSING", hotDays: hot.length, otherDays: other.length, note: "Needs at least 3 hot days and 3 other days with a temperature reading." };
  return { status: "CALCULATED", hotDays: hot.length, otherDays: other.length, hotRate: rate(hot), otherRate: rate(other), note: "Observed together, not proof of a cause: bird age, density, ventilation and health also differ between days." };
}
