// One layer flock's laying page (owner, 4 Dec 2026: "one per flock"). Week by week for the last 12 weeks: eggs, saleable
// eggs, laying rate, feed put out, feed per dozen saleable eggs and recorded losses. Pure, so every week is tested.
// Rules: recorded data only; a week with no collection is "not recorded" (null), never 0; feed per dozen only for a week
// with both feed and saleable eggs recorded (as Layer performance: feed put out ÷ dozens of saleable eggs); losses: a
// week with no record means none were recorded.

import { weeklyHenDay } from "./layer-planning.mjs";
import { perDozenSaleable } from "./layer-metrics.mjs";
import { weekBuckets } from "./performance-charts.mjs";

export const LAYING_WEEKS = 12;

const t = (d) => new Date(d).getTime();
const round1 = (v) => (v == null ? null : Math.round(v * 10) / 10);

/**
 * @param {{ collections: { date: Date|string, totalEggs: number, saleableEggs: number, liveHens: number }[],
 *   feed: { date: Date|string, kg: number }[], losses: { date: Date|string, quantity: number }[], today: Date|string, weeks?: number }} input
 */
export function layingWeeks({ collections = [], feed = [], losses = [], today, weeks = LAYING_WEEKS }) {
  const rates = weeklyHenDay(collections, today, weeks);
  return weekBuckets(today, weeks).map((b, i) => {
    const inWeek = (r) => t(r.date) > b.from && t(r.date) <= b.to;
    const c = collections.filter(inWeek), f = feed.filter(inWeek), l = losses.filter(inWeek);
    const eggs = c.length ? c.reduce((s, r) => s + (Number(r.totalEggs) || 0), 0) : null;
    const saleable = c.length ? c.reduce((s, r) => s + (Number(r.saleableEggs) || 0), 0) : null;
    const feedKg = f.length ? round1(f.reduce((s, r) => s + (Number(r.kg) || 0), 0)) : null;
    const perDozen = feedKg != null && saleable ? perDozenSaleable(feedKg, saleable) : null;
    return {
      weekEnding: b.weekEnding, days: c.length, eggs, saleable, rate: rates[i].rate,
      feedKg, feedKgPerDozen: perDozen == null ? null : Math.round(perDozen * 100) / 100,
      losses: l.reduce((s, r) => s + (Number(r.quantity) || 0), 0),
    };
  });
}

/** This week against the flock's own record: the latest recorded week, the best week, and what was recorded in total. */
export function layingSummary(rows) {
  const recorded = rows.filter((r) => r.eggs != null);
  const latest = recorded.at(-1) ?? null;
  const rated = rows.filter((r) => r.rate != null);
  const best = rated.length ? rated.reduce((a, r) => (r.rate > a.rate ? r : a)) : null;
  return {
    latest, best,
    eggs12w: recorded.length ? recorded.reduce((s, r) => s + r.eggs, 0) : null,
    losses12w: rows.reduce((s, r) => s + r.losses, 0),
    weeksRecorded: recorded.length,
  };
}
