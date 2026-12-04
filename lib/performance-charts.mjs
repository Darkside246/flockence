// The pictures on Performance (owner, 4 Dec 2026: "flip the numbers to charts ... the charts pull from the information to
// create a picture of what is going on in the farm"). Pure, so every bucket, gap and projection is tested.
// Rules: only recorded data; a week with no record is null ("not recorded"), never 0, except losses, where no record
// means none were recorded and the chart says "recorded losses"; a projection is a separate dashed series, labelled.

import { weeklyHenDay } from "./layer-planning.mjs";

const DAY = 86_400_000;
const WEEK = 7 * DAY;
const iso = (t) => new Date(t).toISOString().slice(0, 10);

/** The last `weeks` whole weeks ending today, oldest first: { from (exclusive), to (inclusive), weekEnding }. */
export function weekBuckets(today, weeks = 12) {
  const end = new Date(today).getTime();
  return Array.from({ length: weeks }, (_, i) => {
    const to = end - (weeks - 1 - i) * WEEK;
    return { from: to - WEEK, to, weekEnding: iso(to) };
  });
}

/**
 * Sum a value per week. `empty` is what a week with no rows shows: null (not recorded) or 0 (none recorded).
 * @param {{ date: Date | string }[]} rows
 */
export function sumByWeek(rows, value, today, weeks = 12, empty = null) {
  return weekBuckets(today, weeks).map((b) => {
    const inWeek = rows.filter((r) => { const t = new Date(r.date).getTime(); return t > b.from && t <= b.to; });
    const total = inWeek.reduce((a, r) => a + (Number(value(r)) || 0), 0);
    return { weekEnding: b.weekEnding, value: inWeek.length ? Math.round(total * 10) / 10 : empty };
  });
}

/** Layer flocks together: eggs collected, saleable eggs and laying rate (hen-day %) per week, and the best week. */
export function layerWeeks(collections, today, weeks = 12) {
  const rate = weeklyHenDay(collections, today, weeks);
  const eggs = sumByWeek(collections, (c) => c.totalEggs, today, weeks);
  const saleable = sumByWeek(collections, (c) => c.saleableEggs, today, weeks);
  const rows = rate.map((r, i) => ({ weekEnding: r.weekEnding, rate: r.rate, eggs: eggs[i].value, saleable: saleable[i].value }));
  const known = rows.filter((r) => r.rate != null);
  const best = known.length ? known.reduce((a, r) => (r.rate > a.rate ? r : a)) : null;
  return { rows, bestWeekEnding: best?.weekEnding ?? null, bestRate: best?.rate ?? null };
}

/** The last `months` calendar months up to today, oldest first: { from, to, label } as YYYY-MM-DD dates. */
export function monthRanges(today, months = 6) {
  const t = new Date(today);
  return Array.from({ length: months }, (_, i) => {
    const first = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - (months - 1 - i), 1));
    const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
    const to = last.getTime() > t.getTime() ? t : last;
    return { from: iso(first), to: iso(to), label: first.toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" }) };
  });
}

/**
 * One broiler flock's weights against its age in days, and the projection to its target weight when there is one.
 * @param {{ origin: Date | string, weights: { date: Date | string, avgWeightKg: number }[], targetKg?: number | null, projectedDate?: Date | string | null }} f
 */
export function broilerWeightSeries({ origin, weights, targetKg = null, projectedDate = null }) {
  const o = new Date(origin).getTime();
  const age = (d) => Math.round((new Date(d).getTime() - o) / DAY);
  const recorded = [...weights].filter((w) => Number(w.avgWeightKg) > 0)
    .sort((a, b) => new Date(a.date) - new Date(b.date))
    .map((w) => ({ x: age(w.date), y: Math.round(Number(w.avgWeightKg) * 1000) / 1000 }));
  const last = recorded[recorded.length - 1];
  const forecast = last && targetKg && projectedDate && Number(targetKg) > last.y
    ? [last, { x: age(projectedDate), y: Number(targetKg) }]
    : [];
  return { recorded, forecast, targetKg: targetKg ? Number(targetKg) : null };
}
