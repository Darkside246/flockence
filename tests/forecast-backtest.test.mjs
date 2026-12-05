// Phase 12 / directive §26: forecasts are backtested against a simple baseline before they are trusted, and every
// forecast says how it was made. The synthetic flocks below follow a Gompertz broiler growth curve (about 3 kg at day
// 42) with 10 birds weighed per session (3.2% error on the average); the seed is fixed so the results are repeatable.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { naiveGrowth, gainTrendGrowth, backtestFlock, backtestGrowth, MIN_CASES } from "../lib/forecast-backtest.mjs";
import { growthForecast, GROWTH_FORECAST_VERSION } from "../lib/farm-engine.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

function syntheticFlocks(schedule, count = 30, seed = 7) {
  let s = seed;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const gauss = () => { let u = 0; while (!u) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); };
  const gompertz = (t, max, rate, inflection) => max * Math.exp(-Math.exp(-rate * (t - inflection)));
  return Array.from({ length: count }, (_, i) => {
    const max = 6.5 + gauss() * 0.5, rate = 0.045 + gauss() * 0.003, inflection = 37 + gauss() * 2;
    return { id: "f" + i, samples: schedule.map((a) => ({ ageDays: a, kg: Math.round(gompertz(a, max, rate, inflection) * (1 + gauss() * 0.032) * 1000) / 1000 })) };
  });
}

test("the baseline: last weight plus the daily gain between the last two weighing days", () => {
  const s = [{ ageDays: 14, kg: 0.4 }, { ageDays: 21, kg: 0.8 }];
  assert.equal(naiveGrowth(s, 28), 1.2);
  assert.equal(naiveGrowth(s.slice(0, 1), 28), null, "needs two weighing days");
  assert.equal(naiveGrowth([...s, { ageDays: 21, kg: 1.0 }], 28), 1.4, "weighings on one day are averaged first");
});

test("gain trend: the gain as it stands at the last weighing, from how it changed over three weighing days", () => {
  // Gains 0.04 then 0.06 kg/day over 7-day intervals: rising 0.02 per 7 days, so 0.07 kg/day at day 21.
  const s = [{ ageDays: 7, kg: 0.2 }, { ageDays: 14, kg: 0.48 }, { ageDays: 21, kg: 0.9 }];
  assert.equal(gainTrendGrowth(s, 28), 1.39);
  assert.equal(gainTrendGrowth(s.slice(0, 2), 28), null);
  assert.equal(gainTrendGrowth([{ ageDays: 7, kg: 1 }, { ageDays: 14, kg: 2 }, { ageDays: 21, kg: 2.1 }], 28), 2.1, "a gain that falls below zero is held at zero");
});

test("each flock is replayed only from points with 3+ weighing days, and only up to 21 days ahead", () => {
  const cases = backtestFlock([7, 14, 21, 28, 35, 42].map((a) => ({ ageDays: a, kg: a / 14 })));
  // Points at days 21, 28, 35; each forecasts the next 1–3 weighings within 21 days: 3 + 2 + 1.
  assert.equal(cases.length, 6);
  assert.ok(cases.every((k) => k.aheadDays >= 1 && k.aheadDays <= 21 && k.originAgeDays >= 21));
});

test("too little history is reported as such, not as a result", () => {
  const r = backtestGrowth(syntheticFlocks([7, 14, 21, 28], 3));
  assert.equal(r.verdict.decision, "NOT_ENOUGH_HISTORY");
  assert.match(r.verdict.text, new RegExp(`needs ${MIN_CASES}`));
});

test("gate evidence, weekly weighing: the fitted forecast is worse than the baseline; gain trend beats both", () => {
  const r = backtestGrowth(syntheticFlocks([7, 14, 21, 28, 35, 42]));
  assert.equal(r.overall.cases, 180);
  assert.equal(r.verdict.decision, "BASELINE_BETTER");
  assert.ok(r.overall.skill < -0.3, `fitted forecast skill ${r.overall.skill}`);
  assert.ok(r.overall.gainTrendSkill > 0.2, `gain trend skill ${r.overall.gainTrendSkill}`);
  assert.match(r.verdict.candidate, /gain-trend method was \d+% closer/);
});

test("gate evidence, twice-weekly weighing: the fitted curve beats the baseline, but its 95% range is too narrow", () => {
  const r = backtestGrowth(syntheticFlocks([3, 7, 10, 14, 17, 21, 24, 28, 31, 35, 38, 42]));
  assert.equal(r.verdict.decision, "FORECAST_BETTER");
  assert.ok(r.overall.rangeCoveragePct < 80, `range held the weight ${r.overall.rangeCoveragePct}% of the time, not 95%`);
});

test("every growth forecast says how it was made (§26)", () => {
  const weekly = [7, 14, 21, 28].map((a) => ({ ageDays: a, kg: a / 14 }));
  const f = growthForecast(weekly, { atAgeDays: 35 });
  assert.equal(f.method.version, GROWTH_FORECAST_VERSION);
  assert.deepEqual(f.method.inputs, { weighings: 4, weighingDays: 4, firstAgeDays: 7, lastAgeDays: 28 });
  assert.equal(f.method.sufficiency, "LIMITED");
  assert.ok(f.method.assumptions.length >= 2);
  assert.ok(f.method.limitations.some((l) => /straight line/.test(l)), "the backtest finding is stated with a straight-line forecast");
  const curve = growthForecast([7, 14, 21, 28, 35].map((a) => ({ ageDays: a, kg: a / 14 })), { atAgeDays: 40 });
  assert.equal(curve.method.sufficiency, "ENOUGH");
  assert.ok(!curve.method.limitations.some((l) => /straight line/.test(l)));
});

test("the flock screen labels the forecast, never as a recorded weight, with how it was made one click away", () => {
  const ui = read("components/flock-numbers.tsx");
  assert.match(ui, /<span className="ds-chip plain">Forecast<\/span>[^]*Not a recorded weight\./);
  assert.match(ui, /<summary>How this forecast was made<\/summary>/);
  for (const part of ["Made", "Forecast for", "From", "Method", "Data", "Range"]) assert.ok(ui.includes(`<dt>${part}</dt>`), part);
  assert.match(read("lib/flock-insights.ts"), /growth = forecast \? \{ \.\.\.forecast, generatedAt: new Date\(\)\.toISOString\(\) \}/);
});

test("the server backtest script only reads", () => {
  const script = read("scripts/backtest-growth.mjs");
  assert.match(script, /READ-ONLY/);
  assert.doesNotMatch(script, /\.(create|createMany|update|updateMany|upsert|delete|deleteMany|\$executeRaw)\w*\(/);
  assert.match(script, /backtestGrowth\(/);
});
