// Trend lines under the overview's key figures (owner agreed, 4 Dec 2026): a small 12-week line for each figure that has a
// history. Recorded data only. A week whose records do not add up is null (a gap in the line), never 0, except losses,
// where a week with no record means none were recorded. Pure, so every week, balance and gap is tested.

import { weekBuckets, sumByWeek } from "./performance-charts.mjs";

export const TREND_WEEKS = 12;

/** Which series sits under which key figure (lib/overview-layout.mjs overviewKpis ids). Profit has none. */
export const TREND_FOR_CARD = { live: "liveAll", broilers: "liveBroilers", layers: "liveLayers", eggs: "eggs", feed: "feedInStore", mortality: "losses" };

const time = (d) => new Date(d).getTime();

/**
 * Live birds at the end of each week, for all flocks, broilers and layers. `liveAt(flock, date)` is the flock ledger's own
 * count (ledgerLive), or null when that flock's records do not add up then; a flock not yet placed counts 0. Any null in a
 * week makes that week's total null: a partial total would look like a drop in birds.
 * @param {{ id: string, layer: boolean, startDate: Date | string }[]} flocks
 * @param {(flock: any, asOf: Date) => number | null} liveAt
 */
export function liveTrend(flocks, liveAt, today, weeks = TREND_WEEKS) {
  const out = { liveAll: [], liveBroilers: [], liveLayers: [] };
  for (const b of weekBuckets(today, weeks)) {
    const asOf = new Date(b.to);
    let all = 0, broilers = 0, layers = 0, gap = { all: false, broilers: false, layers: false };
    for (const f of flocks) {
      if (time(f.startDate) > b.to) continue;
      const n = liveAt(f, asOf);
      if (n == null || !Number.isFinite(n)) { gap.all = true; gap[f.layer ? "layers" : "broilers"] = true; continue; }
      all += n;
      if (f.layer) layers += n; else broilers += n;
    }
    out.liveAll.push({ weekEnding: b.weekEnding, value: gap.all ? null : all });
    out.liveBroilers.push({ weekEnding: b.weekEnding, value: gap.broilers ? null : broilers });
    out.liveLayers.push({ weekEnding: b.weekEnding, value: gap.layers ? null : layers });
  }
  return out;
}

/**
 * Feed in the store at the end of each week, by the dashboard's rule: bought − put out + taken back, everything dated up
 * to that day. With no feed records at all the line is empty (nulls), as the card says "Feed records unavailable".
 * @param {{ date: Date | string, kg: number }[]} purchases
 * @param {{ date: Date | string, issuedKg: number, returnedKg: number | null }[]} usage
 */
export function feedStoreTrend(purchases, usage, today, weeks = TREND_WEEKS) {
  const none = purchases.length === 0 && usage.length === 0;
  return weekBuckets(today, weeks).map((b) => {
    if (none) return { weekEnding: b.weekEnding, value: null };
    const upTo = (r) => time(r.date) <= b.to;
    const bought = purchases.filter(upTo).reduce((s, p) => s + (Number(p.kg) || 0), 0);
    const moved = usage.filter(upTo).reduce((s, u) => s - (Number(u.issuedKg) || 0) + (Number(u.returnedKg) || 0), 0);
    return { weekEnding: b.weekEnding, value: Math.round((bought + moved) * 10) / 10 };
  });
}

/** Eggs collected per week (null: none recorded) and recorded losses per week (0: none recorded). */
export function eggsTrend(collections, today, weeks = TREND_WEEKS) {
  return sumByWeek(collections, (c) => c.totalEggs, today, weeks, null);
}
export function lossesTrend(deaths, today, weeks = TREND_WEEKS) {
  return sumByWeek(deaths, (d) => d.quantity, today, weeks, 0);
}

const UNITS = { liveAll: "birds", liveBroilers: "broilers", liveLayers: "layers", eggs: "eggs a week", feedInStore: "kg in store", losses: "recorded losses a week" };

/** The sentence for a key figure's trend line, or null when there is no line to draw. */
export function trendLabel(seriesKey, points) {
  const s = trendSummary(points);
  if (!s) return null;
  const unit = UNITS[seriesKey] ?? "";
  const fmt = (v) => v.toLocaleString("en-GB");
  const day = (d) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const how = s.change === 0 ? "no change" : `${s.change > 0 ? "up" : "down"} ${fmt(Math.abs(s.change))}`;
  return `Last ${s.weeks} recorded weeks: ${fmt(s.first.value)} ${unit} in the week to ${day(s.first.weekEnding)}, ${fmt(s.last.value)} in the week to ${day(s.last.weekEnding)} (${how}).`;
}

/**
 * What a screen reader hears and a hover shows: first and latest recorded weeks and the change. Null when fewer than two
 * weeks were recorded (then no line is drawn: one point is not a trend).
 */
export function trendSummary(points) {
  const known = (points ?? []).filter((p) => p.value != null);
  if (known.length < 2) return null;
  const first = known[0], last = known[known.length - 1];
  return { first, last, change: Math.round((last.value - first.value) * 10) / 10, weeks: known.length };
}
