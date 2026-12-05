// Owner, 4 Dec 2026: Performance flips its figures into charts (no new page). Charts use recorded data only, follow the
// farm's operation type, show a week without records as not recorded, and draw forecasts as a separate dashed series.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { weekBuckets, sumByWeek, layerWeeks, monthRanges, broilerWeightSeries } from "../lib/performance-charts.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const today = "2026-12-04T12:00:00Z";
const day = (n) => new Date(Date.parse(today) - n * 86_400_000);

test("weeks: 12 buckets ending today; a week without feed is not recorded, a week without losses is 0 recorded", () => {
  const b = weekBuckets(today, 12);
  assert.equal(b.length, 12);
  assert.equal(b[11].weekEnding, "2026-12-04");
  const feed = sumByWeek([{ date: day(1), kg: 30.25 }, { date: day(2), kg: 30 }], (r) => r.kg, today, 3, null);
  assert.deepEqual(feed.map((w) => w.value), [null, null, 60.3]);
  assert.deepEqual(sumByWeek([], (r) => r.q, today, 2, 0).map((w) => w.value), [0, 0]);
});

test("layers: eggs, saleable and laying rate per week, and the best week", () => {
  const cols = [];
  for (let d = 0; d < 21; d++) cols.push({ date: day(d), totalEggs: d < 7 ? 300 : 360, saleableEggs: d < 7 ? 290 : 350, liveHens: 400 });
  const r = layerWeeks(cols, today, 3);
  assert.deepEqual(r.rows.map((w) => w.rate), [90, 90, 75]);
  assert.equal(r.rows[2].eggs, 2100);
  assert.equal(r.rows[2].saleable, 2030);
  assert.equal(r.bestRate, 90);
});

test("money: the last 6 calendar months, the current one up to today", () => {
  const m = monthRanges(today, 6);
  assert.equal(m.length, 6);
  assert.deepEqual([m[0].from, m[5].from, m[5].to], ["2026-07-01", "2026-12-01", "2026-12-04"]);
});

test("broiler weight: recorded points by age, and a separate forecast from the last weighing to the target", () => {
  const s = broilerWeightSeries({ origin: "2026-11-01", weights: [{ date: "2026-11-15", avgWeightKg: 0.5 }, { date: "2026-11-29", avgWeightKg: 1.4 }], targetKg: 2.5, projectedDate: "2026-12-16" });
  assert.deepEqual(s.recorded, [{ x: 14, y: 0.5 }, { x: 28, y: 1.4 }]);
  assert.deepEqual(s.forecast, [{ x: 28, y: 1.4 }, { x: 45, y: 2.5 }]);
  assert.deepEqual(broilerWeightSeries({ origin: "2026-11-01", weights: [{ date: "2026-11-15", avgWeightKg: 3 }], targetKg: 2.5, projectedDate: "2026-12-16" }).forecast, [], "no forecast once past the target");
});

test("Performance has a Numbers / Charts switch, remembered per person; charts follow the farm's kinds", () => {
  const page = read("app/performance/page.tsx");
  assert.match(page, /aria-label="Show performance as"/);
  assert.match(page, /\{mode === "charts" \? <PerformanceCharts \/> : <>/);
  assert.match(page, /`flockence\.performance\.mode\.\$\{session\?\.id \?\? "me"\}`/);
  const api = read("app/api/performance/charts/route.ts");
  assert.match(api, /layers: production\.layers \? layerWeeks/);
  assert.match(api, /broilers: production\.broilers \? broilerFlocks : null/);
  assert.match(api, /financeOverview\(m\.from, m\.to\)/, "money by the Finances overview rules");
  assert.doesNotMatch(api, /\.(create|update|delete|upsert)\(/, "read-only");
});

test("chart parts follow the method: one axis, a legend for two series, a table view, forecasts dashed, colours from tokens", () => {
  const c = read("components/charts.tsx");
  assert.match(c, /if \(items\.length < 2\) return null;/);
  assert.match(c, /<summary>Show as a table<\/summary>/);
  assert.match(c, /strokeDasharray=\{s\.dashed \? "5 4" : undefined\}/);
  assert.match(c, /Math\.min\(24,/, "columns at most 24px");
  assert.doesNotMatch(c, /#[0-9a-f]{6}/i, "no hard-coded colours in the parts");
  const css = read("app/styles/components.css");
  assert.match(css, /--chart-1: #3d7a26; --chart-2: #2f6fc0;/);
  assert.match(css, /--chart-1: #5aa83c; --chart-2: #5b93e0;/);
});
