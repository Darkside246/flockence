// Phase 12 / directive §26: backtest the feed forecast Feed buying uses (last 7 days ÷ 7 × days ahead). Synthetic
// broiler flocks eat (12 + 4.6 × age) g per bird a day (about 205 g at day 42) with 6% day-to-day noise; layers eat
// 115 g per hen a day with 5%. Seeded, so the results repeat.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dailyNet, currentFeedForecast, recordedDaysForecast, trendFeedForecast, backtestFeedFlock, backtestFeed, MIN_FEED_CASES, FEED_FORECAST_VERSION } from "../lib/feed-backtest.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const key = (d) => new Date(Date.UTC(2026, 0, 1) + d * 86_400_000).toISOString().slice(0, 10);

function syntheticFlocks(missing, seed = 11) {
  let s = seed;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const gauss = () => { let u = 0; while (!u) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); };
  const out = [];
  for (let i = 0; i < 20; i++) {
    const birds = 800 + Math.round(rnd() * 400), start = i * 20, records = [];
    for (let t = 1; t <= 42; t++) { if (rnd() < missing) continue; records.push({ date: key(start + t), kg: birds * (12 + 4.6 * t) * (1 + gauss() * 0.06) / 1000 }); }
    out.push({ id: "b" + i, production: "BROILER", records });
  }
  for (let i = 0; i < 6; i++) {
    const hens = 500 + Math.round(rnd() * 300), records = [];
    for (let t = 1; t <= 120; t++) { if (rnd() < missing) continue; records.push({ date: key(t), kg: hens * 0.115 * (1 + gauss() * 0.05) }); }
    out.push({ id: "l" + i, production: "LAYER", records });
  }
  return out;
}

test("feed per day is net (put out less taken back), records on one day added together", () => {
  const days = dailyNet([{ date: "2026-01-02", kg: 10 }, { date: "2026-01-02T15:00:00Z", kg: -2 }, { date: "2026-01-03", kg: 5 }]);
  assert.deepEqual([...days.values()], [8, 5]);
});

test("the three methods on a known week", () => {
  // 7 days at 10, 12, ... 22 kg; one day missing in the recorded-days case.
  const days = new Map(Array.from({ length: 7 }, (_, i) => [100 + i, 10 + 2 * i]));
  assert.equal(currentFeedForecast(days, 106, 7), 112, "16 kg a day average × 7");
  days.delete(103);
  assert.equal(currentFeedForecast(days, 106, 7), 112 - 16, "a missing day counts as 0 in today's method");
  assert.equal(recordedDaysForecast(days, 106, 7), 96 / 6 * 7, "recorded days only averages over the 6 days with a record");
  const rising = new Map(Array.from({ length: 14 }, (_, i) => [100 + i, 10 + i]));
  assert.equal(trendFeedForecast(rising, 113, 2), 24 + 25, "use trend carries the daily rise forward");
  assert.equal(trendFeedForecast(new Map([[100, 5]]), 100, 7), null, "needs 7 recorded days");
});

test("only stretches where every day ahead was recorded are scored", () => {
  const records = Array.from({ length: 20 }, (_, i) => ({ date: key(i), kg: 10 })).filter((r, i) => i !== 15);
  const cases = backtestFeedFlock(records);
  assert.ok(cases.every((k) => k.actualKg > 0));
  assert.ok(!cases.some((k) => k.ahead === 14), "no complete 14-day stretch after the gap");
});

test("too little history is reported as such", () => {
  assert.equal(backtestFeed([{ id: "x", production: "LAYER", records: [{ date: key(1), kg: 5 }] }]).verdict.decision, "NOT_ENOUGH_HISTORY");
  assert.ok(MIN_FEED_CASES >= 20);
});

test("evidence, every day recorded: broilers' need is understated about 28% (7 days) and 40% (14 days); use trend about 3%", () => {
  const r = backtestFeed(syntheticFlocks(0));
  const b7 = r.groups["BROILER 7 days"], b14 = r.groups["BROILER 14 days"], l7 = r.groups["LAYER 7 days"];
  assert.ok(b7.current.biasPct < -25 && b7.current.shortByOver10Pct > 95, JSON.stringify(b7.current));
  assert.ok(b14.current.biasPct < -35, JSON.stringify(b14.current));
  assert.ok(b7.trend.mapePct < 5 && b14.trend.mapePct < 5, JSON.stringify(b7.trend));
  assert.ok(l7.current.mapePct <= l7.trend.mapePct, "for layers today's method is already the closest");
  assert.equal(r.verdict.best, "trend");
});

test("evidence, 15% of days unrecorded: layers' need is understated about 13% by today's method, not by recorded days only", () => {
  const r = backtestFeed(syntheticFlocks(0.15));
  const l7 = r.groups["LAYER 7 days"];
  assert.ok(l7.current.biasPct < -10, JSON.stringify(l7.current));
  assert.ok(Math.abs(l7.recordedDays.biasPct) < 2, JSON.stringify(l7.recordedDays));
  assert.ok(r.gaps.cases > 0 && r.gaps.current.biasPct < r.gaps.recordedDays.biasPct);
});

test("Feed buying states its method and counts the unrecorded days; its figures are unchanged", () => {
  const route = read("app/api/procurement/route.ts");
  assert.match(route, /version: FEED_FORECAST_VERSION/);
  assert.match(route, /flocksWithUnrecordedDays: batchNeeds\.filter\(b => b\.daysRecorded < 7\)/);
  assert.match(route, /const avgDailyFarmUsageKg = usedKgLast7 \/ 7;/, "today's average is unchanged");
  assert.match(route, /projectedNeedKg: dailyUsage > 0 \? dailyUsage \* remainingDays : null/);
  assert.equal(FEED_FORECAST_VERSION, "feed-use-7d-1");
  const page = read("app/page.tsx");
  assert.match(page, /<span className="ds-chip plain">Forecast<\/span> Projected need and suggested reorder are forecasts/);
  assert.match(page, /Those days count as no feed, so the need shown is too low\./);
  assert.match(page, /<summary>How this forecast was made<\/summary>/);
});

test("the server feed backtest script only reads", () => {
  const script = read("scripts/backtest-feed.mjs");
  assert.match(script, /READ-ONLY/);
  assert.doesNotMatch(script, /\.(create|createMany|update|updateMany|upsert|delete|deleteMany|\$executeRaw)\w*\(/);
});
