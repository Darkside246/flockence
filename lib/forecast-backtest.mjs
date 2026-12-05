// Phase 12 / directive §26: backtest the growth forecast before trusting it. Each flock's own weighings are replayed in
// order: at every point where the forecast could have been made (3 or more weighing days so far), it forecasts each
// later weighing up to 21 days ahead, and so does a simple baseline. The two are compared on the weights that were
// actually recorded afterwards. Pure: no database, no clock.
import { growthForecast } from "./farm-engine.mjs";

export const BACKTEST_VERSION = "growth-backtest-1";
/** Fewer comparisons than this and the backtest says it cannot judge yet. */
export const MIN_CASES = 20;
export const HORIZONS = Object.freeze([[1, 7], [8, 14], [15, 21]]);

const finite = (v) => typeof v === "number" && Number.isFinite(v);
const r3 = (v) => Math.round(v * 1000) / 1000;
const r1 = (v) => Math.round(v * 10) / 10;

/** Weighings averaged per day of age, oldest first. */
function byDay(samples) {
  const days = new Map();
  for (const s of samples) if (finite(s.ageDays) && finite(s.kg) && s.kg > 0) {
    const d = days.get(s.ageDays) ?? { ageDays: s.ageDays, total: 0, n: 0 };
    d.total += s.kg; d.n += 1; days.set(s.ageDays, d);
  }
  return [...days.values()].sort((a, b) => a.ageDays - b.ageDays).map((d) => ({ ageDays: d.ageDays, kg: d.total / d.n }));
}

/**
 * The baseline a farmer would use by hand: the last average weight plus the daily gain between the last two weighing
 * days, carried forward in a straight line. Null with fewer than two weighing days.
 */
export function naiveGrowth(samples, atAgeDays) {
  const days = byDay(samples);
  if (days.length < 2 || !finite(atAgeDays)) return null;
  const [a, b] = days.slice(-2);
  const gain = (b.kg - a.kg) / (b.ageDays - a.ageDays);
  return r3(b.kg + gain * (atAgeDays - b.ageDays));
}

/**
 * Candidate method "gain trend": the last average weight plus the daily gain as it stands at the last weighing, worked
 * out from how the gain changed over the last three weighing days, carried forward in a straight line. Broilers gain
 * faster each week, so the gain at the last weighing is higher than the average over the last interval. Null with
 * fewer than three weighing days; a falling gain is used as it is, never below zero.
 */
export function gainTrendGrowth(samples, atAgeDays) {
  const days = byDay(samples);
  if (days.length < 3 || !finite(atAgeDays)) return null;
  const [a, b, c] = days.slice(-3);
  const g1 = (b.kg - a.kg) / (b.ageDays - a.ageDays), g2 = (c.kg - b.kg) / (c.ageDays - b.ageDays);
  const slope = (g2 - g1) / ((c.ageDays - a.ageDays) / 2);
  const gainNow = Math.max(0, g2 + slope * ((c.ageDays - b.ageDays) / 2));
  return r3(c.kg + gainNow * (atAgeDays - c.ageDays));
}

/**
 * Replays one flock's weighings. Returns one case per (forecast point, later weighing day) pair.
 * @param {{ ageDays: number, kg: number }[]} samples
 */
export function backtestFlock(samples, { maxAheadDays = 21 } = {}) {
  const raw = samples.filter((s) => finite(s.ageDays) && finite(s.kg) && s.kg > 0);
  const days = byDay(raw);
  const cases = [];
  for (let c = 2; c < days.length - 1; c++) {
    const origin = days[c].ageDays;
    const history = raw.filter((s) => s.ageDays <= origin);
    for (const later of days.slice(c + 1)) {
      const ahead = later.ageDays - origin;
      if (ahead > maxAheadDays) break;
      const f = growthForecast(history, { atAgeDays: later.ageDays, maxAheadDays });
      if (!f.ok || !f.atAge) continue;
      const baseline = naiveGrowth(history, later.ageDays);
      cases.push({ originAgeDays: origin, ageDays: later.ageDays, aheadDays: ahead, actualKg: r3(later.kg), forecastKg: f.atAge.kg, rangeKg: f.atAge.rangeKg, baselineKg: baseline, gainTrendKg: gainTrendGrowth(history, later.ageDays), model: f.model });
    }
  }
  return cases;
}

function errors(cases) {
  const usable = cases.filter((k) => finite(k.baselineKg) && finite(k.gainTrendKg));
  if (usable.length === 0) return null;
  const mean = (f) => usable.reduce((s, k) => s + f(k), 0) / usable.length;
  const ranged = usable.filter((k) => k.rangeKg);
  const maeForecast = mean((k) => Math.abs(k.forecastKg - k.actualKg));
  const maeBaseline = mean((k) => Math.abs(k.baselineKg - k.actualKg));
  const maeGainTrend = mean((k) => Math.abs(k.gainTrendKg - k.actualKg));
  return {
    cases: usable.length,
    maeForecastKg: r3(maeForecast),
    maeBaselineKg: r3(maeBaseline),
    mapeForecastPct: r1(mean((k) => Math.abs(k.forecastKg - k.actualKg) / k.actualKg) * 100),
    mapeBaselinePct: r1(mean((k) => Math.abs(k.baselineKg - k.actualKg) / k.actualKg) * 100),
    maeGainTrendKg: r3(maeGainTrend),
    mapeGainTrendPct: r1(mean((k) => Math.abs(k.gainTrendKg - k.actualKg) / k.actualKg) * 100),
    // Share of recorded weights that fell inside the forecast's 95% range (should be near 95%).
    rangeCoveragePct: ranged.length ? r1((ranged.filter((k) => k.actualKg >= k.rangeKg[0] && k.actualKg <= k.rangeKg[1]).length / ranged.length) * 100) : null,
    forecastCloserPct: r1((usable.filter((k) => Math.abs(k.forecastKg - k.actualKg) < Math.abs(k.baselineKg - k.actualKg)).length / usable.length) * 100),
    // Skill against the baseline: 0.2 means 20% less error than the baseline; below 0 means worse.
    skill: maeBaseline > 0 ? Math.round((1 - maeForecast / maeBaseline) * 1000) / 1000 : null,
    gainTrendSkill: maeBaseline > 0 ? Math.round((1 - maeGainTrend / maeBaseline) * 1000) / 1000 : null,
  };
}

/**
 * Backtests many flocks and gives the verdict §26 asks for: the fitted forecast is only worth showing if it beats the
 * simple baseline on this farm's own history.
 * @param {{ id: string, samples: { ageDays: number, kg: number }[] }[]} flocks
 */
export function backtestGrowth(flocks, opts = {}) {
  const cases = flocks.flatMap((f) => backtestFlock(f.samples, opts).map((k) => ({ flock: f.id, ...k })));
  const overall = errors(cases);
  const byHorizon = HORIZONS.map(([lo, hi]) => ({ days: `${lo}–${hi}`, ...(errors(cases.filter((k) => k.aheadDays >= lo && k.aheadDays <= hi)) ?? { cases: 0 }) }));
  const flocksUsed = new Set(cases.map((k) => k.flock)).size;
  let verdict;
  if (!overall || overall.cases < MIN_CASES) verdict = { decision: "NOT_ENOUGH_HISTORY", text: `Not enough weighing history to judge (${overall?.cases ?? 0} comparisons; needs ${MIN_CASES}).` };
  else if (overall.skill > 0) verdict = { decision: "FORECAST_BETTER", text: `The fitted forecast was ${Math.round(overall.skill * 100)}% closer on average than the simple baseline over ${overall.cases} comparisons from ${flocksUsed} flocks.` };
  else verdict = { decision: "BASELINE_BETTER", text: `The fitted forecast was not closer than the simple baseline over ${overall.cases} comparisons; it should not be shown as the better estimate.` };
  // The candidate is reported beside the verdict; switching the method shown to farmers is a separate, recorded decision.
  if (overall && overall.cases >= MIN_CASES) verdict.candidate = overall.gainTrendSkill > 0
    ? `The gain-trend method was ${Math.round(overall.gainTrendSkill * 100)}% closer than the simple baseline.`
    : "The gain-trend method was not closer than the simple baseline.";
  return { version: BACKTEST_VERSION, flocks: flocks.length, flocksUsed, overall, byHorizon, verdict };
}
