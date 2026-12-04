// Phase 12 / directive §26: backtest the feed forecast used by Feed buying (app/api/procurement). That forecast takes a
// flock's feed put out (less feed taken back) over the last 7 days, divides by 7 (a day with no record counts as 0)
// and multiplies by the days ahead. Each flock's own feed records are replayed: from every day, the feed needed over
// the next 7 and 14 days is forecast three ways and compared with what was actually recorded. Only periods where every
// day ahead has a feed record are scored, so a gap in the records is never taken for low use. Pure: no database.

export const FEED_BACKTEST_VERSION = "feed-backtest-1";
export const FEED_FORECAST_VERSION = "feed-use-7d-1";
export const MIN_FEED_CASES = 20;
export const FEED_HORIZONS = Object.freeze([7, 14]);

const DAY = 86_400_000;
const finite = (v) => typeof v === "number" && Number.isFinite(v);
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;
const dayIndex = (key) => Math.round(Date.parse(key + "T00:00:00Z") / DAY);

/** Net feed per calendar day (put out − taken back), keyed by day number. */
export function dailyNet(records) {
  const days = new Map();
  for (const r of records) {
    const kg = Number(r.kg);
    if (!r.date || !finite(kg)) continue;
    const d = dayIndex(String(r.date).slice(0, 10));
    days.set(d, (days.get(d) ?? 0) + kg);
  }
  return days;
}

/** The method Feed buying uses today: last 7 days' net feed ÷ 7 (missing days count as 0) × days ahead. */
export function currentFeedForecast(days, today, ahead) {
  let sum = 0;
  for (let d = today - 6; d <= today; d++) sum += days.get(d) ?? 0;
  return sum / 7 * ahead;
}

/** Candidate "recorded days only": the same 7 days, averaged over the days that have a record. Null with fewer than 4. */
export function recordedDaysForecast(days, today, ahead) {
  const seen = [];
  for (let d = today - 6; d <= today; d++) if (days.has(d)) seen.push(days.get(d));
  if (seen.length < 4) return null;
  return seen.reduce((s, v) => s + v, 0) / seen.length * ahead;
}

/**
 * Candidate "use trend": a straight line through the recorded days of the last 14, carried forward and added up over
 * the days ahead (never below zero). Broilers eat more each day; a flat average falls behind. Null with fewer than 7
 * recorded days.
 */
export function trendFeedForecast(days, today, ahead) {
  const pts = [];
  for (let d = today - 13; d <= today; d++) if (days.has(d)) pts.push([d - today, days.get(d)]);
  if (pts.length < 7) return null;
  const n = pts.length, mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n;
  const sxx = pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
  const slope = sxx > 0 ? pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / sxx : 0;
  let total = 0;
  for (let k = 1; k <= ahead; k++) total += Math.max(0, my + slope * (k - mx));
  return total;
}

/** Replays one flock's feed records. One case per (day, horizon) where every day ahead has a record. */
export function backtestFeedFlock(records) {
  const days = dailyNet(records);
  if (days.size === 0) return [];
  const keys = [...days.keys()].sort((a, b) => a - b);
  const cases = [];
  for (const today of keys) {
    if (today - 6 < keys[0]) continue; // the flock has to be on feed records for a full week first
    let gapsBefore = 0;
    for (let d = today - 6; d <= today; d++) if (!days.has(d)) gapsBefore++;
    for (const ahead of FEED_HORIZONS) {
      let actual = 0, complete = true;
      for (let d = today + 1; d <= today + ahead; d++) { if (!days.has(d)) { complete = false; break; } actual += days.get(d); }
      if (!complete || actual <= 0) continue;
      cases.push({ ahead, gapsBefore, actualKg: actual, currentKg: currentFeedForecast(days, today, ahead), recordedKg: recordedDaysForecast(days, today, ahead), trendKg: trendFeedForecast(days, today, ahead) });
    }
  }
  return cases;
}

function score(cases, key) {
  const usable = cases.filter((k) => finite(k[key]));
  if (!usable.length) return null;
  const pct = (k) => (k[key] - k.actualKg) / k.actualKg * 100;
  return {
    cases: usable.length,
    maeKg: r2(usable.reduce((s, k) => s + Math.abs(k[key] - k.actualKg), 0) / usable.length),
    mapePct: r1(usable.reduce((s, k) => s + Math.abs(pct(k)), 0) / usable.length),
    // Below zero means the forecast tends to say less feed is needed than was used: the farm would run short.
    biasPct: r1(usable.reduce((s, k) => s + pct(k), 0) / usable.length),
    shortByOver10Pct: r1(usable.filter((k) => pct(k) < -10).length / usable.length * 100),
  };
}

/**
 * @param {{ id: string, production: "BROILER" | "LAYER", records: { date: string, kg: number }[] }[]} flocks
 */
export function backtestFeed(flocks) {
  const all = flocks.flatMap((f) => backtestFeedFlock(f.records).map((k) => ({ flock: f.id, production: f.production, ...k })));
  // Compare methods on the same cases: those where every candidate could forecast.
  const common = all.filter((k) => finite(k.recordedKg) && finite(k.trendKg));
  const summarise = (cases) => ({ current: score(cases, "currentKg"), recordedDays: score(cases, "recordedKg"), trend: score(cases, "trendKg") });
  const groups = {};
  for (const production of ["BROILER", "LAYER"]) for (const ahead of FEED_HORIZONS) {
    const cases = common.filter((k) => k.production === production && k.ahead === ahead);
    if (cases.length) groups[`${production} ${ahead} days`] = summarise(cases);
  }
  const overall = summarise(common);
  const withGaps = common.filter((k) => k.gapsBefore > 0);
  let verdict;
  if (common.length < MIN_FEED_CASES) verdict = { decision: "NOT_ENOUGH_HISTORY", text: `Not enough complete feed records to judge (${common.length} comparisons; needs ${MIN_FEED_CASES}).` };
  else {
    const best = Object.entries(overall).filter(([, s]) => s).sort((a, b) => a[1].mapePct - b[1].mapePct)[0][0];
    verdict = { decision: best === "current" ? "CURRENT_BEST" : "CANDIDATE_BETTER", best,
      text: best === "current" ? `The forecast Feed buying uses was the closest over ${common.length} comparisons.`
        : `"${best === "trend" ? "Use trend" : "Recorded days only"}" was closer than the forecast Feed buying uses (${overall[best].mapePct}% against ${overall.current.mapePct}% average error over ${common.length} comparisons).` };
  }
  return { version: FEED_BACKTEST_VERSION, flocks: flocks.length, flocksUsed: new Set(common.map((k) => k.flock)).size, overall, groups,
    gaps: { cases: withGaps.length, current: score(withGaps, "currentKg"), recordedDays: score(withGaps, "recordedKg") }, verdict };
}
