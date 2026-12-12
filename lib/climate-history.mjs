/**
 * Climate over time (owner, 9 Dec 2026: "it needs to start somewhere"). From the thermometer readings Flockence keeps:
 *   - each thermometer, month by month, so a month can be set beside the same month a year earlier;
 *   - nights grouped by how warm they were, against the losses and eggs of the day after.
 * Pure. Inputs are hourly means per thermometer in farm time: [{ sensor, hour: "YYYY-MM-DD HH", c, rh }].
 * A day needs 18 of its 24 hours, and a night (18:00 to 06:00) 9 of its 12, to be used.
 */

export const HOT_HOUR_C = 32;
export const DAY_MIN_HOURS = 18;
export const NIGHT_MIN_HOURS = 9;
export const NIGHT_BANDS = Object.freeze([
  // Tropical-first: on the owner's pens (Jul to Oct 2026) nights averaged 26 to 32 °C, never cooler.
  { id: "UNDER_27", label: "Under 27 °C", max: 27 },
  { id: "27_29", label: "27 to 29 °C", max: 29 },
  { id: "29_31", label: "29 to 31 °C", max: 31 },
  { id: "31_UP", label: "31 °C and over", max: Infinity },
]);
export const BAND_MIN_NIGHTS = 5;

const round = (v, d = 1) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10 ** d) / 10 ** d);
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const median = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** "YYYY-MM-DD" one day later (calendar arithmetic, no time zones involved). */
export function nextDate(date) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

function clean(hours) {
  return (hours ?? []).filter((h) => typeof h?.hour === "string" && /^\d{4}-\d{2}-\d{2} \d{2}$/.test(h.hour) && Number.isFinite(Number(h.c)))
    .map((h) => ({ sensor: String(h.sensor ?? ""), hour: h.hour, c: Number(h.c), rh: h.rh == null || !Number.isFinite(Number(h.rh)) ? null : Number(h.rh) }));
}

/**
 * Each thermometer's months: { sensor, month: "YYYY-MM", days, meanC, dayMaxC (mean of each day's warmest hour),
 * nightMinC (mean of each night's coolest hour), hotHoursPerDay (hours at or above 32 °C), meanRh }, oldest first.
 * A night belongs to the date it starts on.
 */
export function monthlyClimate(hours) {
  const bySensorDay = new Map(), nights = new Map();
  for (const h of clean(hours)) {
    const date = h.hour.slice(0, 10), hr = Number(h.hour.slice(11, 13));
    const dk = `${h.sensor}|${date}`;
    const d = bySensorDay.get(dk) ?? { sensor: h.sensor, date, cs: [], rhs: [] };
    d.cs.push(h.c); if (h.rh != null) d.rhs.push(h.rh);
    bySensorDay.set(dk, d);
    if (hr >= 18 || hr < 6) {
      const nightOf = hr >= 18 ? date : previousDate(date);
      const nk = `${h.sensor}|${nightOf}`;
      nights.set(nk, [...(nights.get(nk) ?? []), h.c]);
    }
  }
  const months = new Map();
  const month = (sensor, m) => { const k = `${sensor}|${m}`; if (!months.has(k)) months.set(k, { sensor, month: m, days: 0, all: [], max: [], hot: [], rh: [], nightMin: [] }); return months.get(k); };
  for (const d of bySensorDay.values()) {
    if (d.cs.length < DAY_MIN_HOURS) continue;
    const m = month(d.sensor, d.date.slice(0, 7));
    m.days += 1; m.all.push(...d.cs); m.max.push(Math.max(...d.cs)); m.hot.push(d.cs.filter((c) => c >= HOT_HOUR_C).length); m.rh.push(...d.rhs);
  }
  for (const [k, cs] of nights) {
    if (cs.length < NIGHT_MIN_HOURS) continue;
    const [sensor, date] = k.split("|");
    month(sensor, date.slice(0, 7)).nightMin.push(Math.min(...cs));
  }
  return [...months.values()].filter((m) => m.days > 0 || m.nightMin.length > 0)
    .sort((a, b) => (a.sensor === b.sensor ? (a.month < b.month ? -1 : 1) : a.sensor.localeCompare(b.sensor)))
    .map((m) => ({ sensor: m.sensor, month: m.month, days: m.days, meanC: round(mean(m.all)), dayMaxC: round(mean(m.max)), nightMinC: round(mean(m.nightMin)),
      hotHoursPerDay: round(mean(m.hot)), meanRh: round(mean(m.rh), 0) }));
}

function previousDate(date) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/**
 * The farm's nights: for each night (18:00 to 06:00, by the date it starts), the mean temperature, taking at each hour
 * the median across thermometers so one brooder does not decide it. Returns [{ date, meanC }].
 */
export function farmNights(hours) {
  const byHour = new Map();
  for (const h of clean(hours)) byHour.set(h.hour, [...(byHour.get(h.hour) ?? []), h.c]);
  const nights = new Map();
  for (const [hour, cs] of byHour) {
    const date = hour.slice(0, 10), hr = Number(hour.slice(11, 13));
    if (!(hr >= 18 || hr < 6)) continue;
    const nightOf = hr >= 18 ? date : previousDate(date);
    nights.set(nightOf, [...(nights.get(nightOf) ?? []), median(cs)]);
  }
  return [...nights].filter(([, cs]) => cs.length >= NIGHT_MIN_HOURS).sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, cs]) => ({ date, meanC: round(mean(cs), 2) }));
}

/**
 * Nights grouped by warmth against the day after: losses per 1,000 birds and eggs per 100 hens on the next date.
 * days: [{ date, deaths, liveBirds }] (whole farm), eggs: [{ date, eggs, hens }]. A band is shown only with at least
 * BAND_MIN_NIGHTS nights that have a next-day figure; otherwise its figures are null and `nights` says how many.
 */
export function nightsAgainstNextDay(nights, days = [], eggs = []) {
  const dayBy = new Map(days.filter((d) => d?.liveBirds > 0).map((d) => [d.date, d]));
  const eggBy = new Map(eggs.filter((e) => e?.hens > 0).map((e) => [e.date, e]));
  return NIGHT_BANDS.map((band, i) => {
    const lower = i ? NIGHT_BANDS[i - 1].max : -Infinity;
    const inBand = (nights ?? []).filter((n) => n.meanC >= lower && n.meanC < band.max);
    const loss = inBand.map((n) => dayBy.get(nextDate(n.date))).filter(Boolean).map((d) => (d.deaths / d.liveBirds) * 1000);
    const lay = inBand.map((n) => eggBy.get(nextDate(n.date))).filter(Boolean).map((e) => (e.eggs / e.hens) * 100);
    return {
      id: band.id, label: band.label, nights: inBand.length,
      lossNights: loss.length, lossesPer1000: loss.length >= BAND_MIN_NIGHTS ? round(mean(loss), 2) : null,
      eggNights: lay.length, eggsPer100Hens: lay.length >= BAND_MIN_NIGHTS ? round(mean(lay), 1) : null,
    };
  });
}
