import test from "node:test";
import assert from "node:assert/strict";
import {
  bucketsOf, chartsFor, checkDashboard, checkQuery, comparisonPeriod, demoRows, parseQuestion, periodPreset, runQuery, runWithComparison,
} from "../lib/studio-rules.mjs";

const NOW = new Date("2026-12-01T12:00:00Z");
const OLD = { from: "2025-01-01", to: "2025-03-31" }; // long past the 90-day delay

/** n farms, one row each per day, with the given per-farm daily values. */
function farmsRows(n, period, values, extra = () => ({})) {
  const rows = [];
  for (let d = Date.parse(period.from + "T00:00:00Z"); d <= Date.parse(period.to + "T00:00:00Z"); d += 86_400_000) {
    const day = new Date(d).toISOString().slice(0, 10);
    for (let i = 0; i < n; i++) rows.push({ farmId: `f${i}`, day, parish: "Saint Philip", production: "Broiler", ...values(i, day), ...extra(i) });
  }
  return rows;
}
const q = (over = {}) => checkQuery({ measure: "losses", period: OLD, grain: "month", groupBy: null, ...over }).query;

test("queries are checked: approved measures, known breakdowns and values, at most three years", () => {
  assert.ok(checkQuery({ measure: "losses", period: OLD }).query);
  assert.match(checkQuery({ measure: "raw_sql", period: OLD }).error, /approved measure/);
  assert.match(checkQuery({ measure: "losses", period: { from: "2025-03-01", to: "2025-01-01" } }).error, /valid period/);
  assert.match(checkQuery({ measure: "losses", period: { from: "2020-01-01", to: "2025-01-01" } }).error, /three years/);
  assert.match(checkQuery({ measure: "losses", period: OLD, groupBy: "farm" }).error, /breakdown/);
  assert.match(checkQuery({ measure: "losses", period: OLD, filters: { parish: ["Atlantis"] } }).error, /parish/);
});

test("figures pass the publishing rules: five farms needed, the delay respected, never zero for missing", () => {
  const four = runQuery(farmsRows(4, OLD, () => ({ deaths: 2 })), q(), { now: NOW });
  assert.ok(four.series[0].points.every((p) => !p.published && p.value === null && p.reason === "TOO_FEW_FARMS"));
  const five = runQuery(farmsRows(5, OLD, () => ({ deaths: 2 })), q(), { now: NOW });
  assert.deepEqual(five.series[0].points.map((p) => p.value), [5 * 2 * 31, 5 * 2 * 28, 5 * 2 * 31]);
  assert.equal(five.label, "PARTICIPANTS");
  const recent = { from: "2026-10-01", to: "2026-10-31" };
  const delayed = runQuery(farmsRows(6, recent, () => ({ deaths: 1 })), q({ period: recent }), { now: NOW });
  assert.equal(delayed.series[0].points[0].reason, "DELAY");
  const none = runQuery([], q(), { now: NOW });
  assert.ok(none.series[0].points.every((p) => p.reason === "NO_DATA" && p.value === null));
});

test("one dominant farm hides the figure", () => {
  const rows = farmsRows(6, OLD, (i) => ({ deaths: i === 0 ? 100 : 1 }));
  assert.ok(runQuery(rows, q(), { now: NOW }).series[0].points.every((p) => p.reason === "DOMINANT_FARM"));
});

test("live birds is a level (bird-days ÷ days), never added up over the days", () => {
  const r = runQuery(farmsRows(5, OLD, () => ({ birdDays: 1000 })), q({ measure: "live_birds" }), { now: NOW });
  assert.deepEqual(r.series[0].points.map((p) => p.value), [5000, 5000, 5000]);
  const whole = runQuery(farmsRows(5, OLD, () => ({ birdDays: 1000 })), q({ measure: "live_birds", grain: "none" }), { now: NOW });
  assert.equal(whole.series[0].points[0].value, 5000);
});

test("ratios come from a published numerator and denominator, bird-weighted", () => {
  // Two sizes of farm: an average of farm averages would be wrong; the weighted figure uses all feed ÷ all bird-days.
  // One larger farm (under the 60% dominance limit) and five small ones with a different intake.
  const rows = farmsRows(6, OLD, (i) => i === 0 ? { feedKg: 600, feedBirdDays: 4000, birdDays: 4000 } : { feedKg: 100, feedBirdDays: 1000, birdDays: 1000 });
  const r = runQuery(rows, q({ measure: "feed_per_bird", grain: "none" }), { now: NOW });
  assert.equal(r.series[0].points[0].published, true);
  assert.equal(r.series[0].points[0].value, Math.round(((600 + 500) / 9000) * 1000 * 100) / 100);
  assert.notEqual(r.series[0].points[0].value, Math.round(((150 + 100) / 2) * 100) / 100, "not an average of farm averages");
  const thin = runQuery(farmsRows(4, OLD, () => ({ deaths: 1, birdDays: 100 })), q({ measure: "mortality_rate" }), { now: NOW });
  assert.ok(thin.series[0].points.every((p) => !p.published && p.value === null));
});

test("a suppressed part can't be worked out from the total (complementary suppression)", () => {
  const rows = [
    ...farmsRows(6, OLD, () => ({ deaths: 3 }), () => ({ parish: "Saint Philip" })).map((r) => ({ ...r, farmId: r.farmId + "p" })),
    ...farmsRows(5, OLD, () => ({ deaths: 2 }), () => ({ parish: "Christ Church" })).map((r) => ({ ...r, farmId: r.farmId + "c" })),
    ...farmsRows(2, OLD, () => ({ deaths: 1 }), () => ({ parish: "Saint Lucy" })).map((r) => ({ ...r, farmId: r.farmId + "l" })),
  ];
  const r = runQuery(rows, q({ groupBy: "parish" }), { now: NOW });
  const lucy = r.series.find((s) => s.group === "Saint Lucy").points[0];
  assert.equal(lucy.reason, "TOO_FEW_FARMS");
  assert.equal(r.totals[0].published, true);
  const shown = r.series.map((s) => s.points[0]).filter((p) => p.published);
  // With a published total, at most (parts − 2) parts may be shown, so no single hidden part is total − shown.
  assert.equal(shown.length, 1);
  assert.equal(r.series.find((s) => s.group === "Christ Church").points[0].reason, "COMPLEMENTARY");
});

test("filters keep only the chosen values; unknown parish counts as 'Not recorded'", () => {
  const rows = farmsRows(5, OLD, () => ({ deaths: 1 }), (i) => ({ parish: i < 5 ? null : "Saint Philip" }));
  const r = runQuery(rows, q({ filters: { parish: ["Not recorded"] } }), { now: NOW });
  assert.equal(r.series[0].points[0].value, 5 * 31);
  assert.equal(runQuery(rows, q({ filters: { parish: ["Saint Lucy"] } }), { now: NOW }).series[0].points[0].reason, "NO_DATA");
});

test("periods, buckets and comparisons line up", () => {
  assert.deepEqual(periodPreset("published_12m", NOW), { from: "2025-09-01", to: "2026-08-31" });
  assert.deepEqual(bucketsOf({ from: "2026-01-15", to: "2026-03-10" }, "month").map((b) => [b.from, b.to]), [["2026-01-15", "2026-01-31"], ["2026-02-01", "2026-02-28"], ["2026-03-01", "2026-03-10"]]);
  assert.deepEqual(comparisonPeriod({ from: "2026-01-01", to: "2026-03-31" }, "previous_year"), { from: "2025-01-01", to: "2025-03-31" });
  assert.deepEqual(comparisonPeriod({ from: "2026-04-01", to: "2026-04-30" }, "previous_period"), { from: "2026-03-02", to: "2026-03-31" });
  const rows = farmsRows(5, { from: "2024-01-01", to: "2025-03-31" }, () => ({ deaths: 1 }));
  const both = runWithComparison(rows, rows, q({ compare: "previous_year" }), { now: NOW });
  assert.equal(both.comparison.period.from, "2024-01-01");
  assert.equal(both.comparison.series[0].points[0].value, 155);
});

test("chart choices fit the question: donut only for a few parts, map only for parishes", () => {
  assert.deepEqual(chartsFor({ measure: "losses", grain: "month", groupBy: null }).slice(0, 2), ["area", "line"]);
  assert.ok(!chartsFor({ measure: "mortality_rate", grain: "month", groupBy: "parish" }).includes("stacked"), "rates are never stacked");
  assert.ok(chartsFor({ measure: "live_birds", grain: "none", groupBy: "production" }, 2).includes("donut"));
  assert.ok(!chartsFor({ measure: "live_birds", grain: "none", groupBy: "parish" }, 11).includes("donut"));
  assert.ok(chartsFor({ measure: "losses", grain: "none", groupBy: "parish" }).includes("map"));
});

test("questions in plain words, without AI: what was understood is said; nothing is guessed", () => {
  const a = parseQuestion("Feed by parish compared to last year", NOW);
  assert.equal(a.ok, true);
  assert.equal(a.query.measure, "feed_kg");
  assert.equal(a.query.groupBy, "parish");
  assert.equal(a.query.compare, "previous_year");
  assert.deepEqual(a.query.period, periodPreset("published_12m", NOW), "comparing with last year keeps the current period");
  assert.deepEqual(parseQuestion("losses last year", NOW).query.period, { from: "2025-01-01", to: "2025-12-31" });
  assert.deepEqual(parseQuestion("loss rate for broilers", NOW).query.filters, { production: ["Broiler"] });
  assert.deepEqual(parseQuestion("how many birds in St. Philip", NOW).query.filters, { parish: ["Saint Philip"] });
  const unknown = parseQuestion("what is the price of eggs", NOW);
  assert.equal(unknown.ok, false);
  assert.match(unknown.message, /Name what to measure/);
  assert.equal(parseQuestion("x".repeat(10_000), NOW).ok, false);
});

test("dashboards hold queries and positions, never data", () => {
  const ok = checkDashboard({ name: "Minister's brief", widgets: [
    { id: "w1", kind: "chart", span: 8, title: "Losses", query: { measure: "losses", period: OLD }, rows: [1, 2, 3] },
    { id: "w2", kind: "note", span: 4, title: "Note", text: "Participants only." },
  ] });
  assert.equal(ok.dashboard.widgets.length, 2);
  assert.equal("rows" in ok.dashboard.widgets[0], false, "data in a layout is dropped");
  assert.equal(ok.dashboard.widgets[0].chart, "area");
  assert.match(checkDashboard({ name: "", widgets: [] }).error, /name/);
  assert.match(checkDashboard({ name: "x", widgets: [{ id: "a", kind: "iframe" }] }).error, /Unknown widget/);
  assert.match(checkDashboard({ name: "x", widgets: [{ id: "a", kind: "chart", query: { measure: "salaries", period: OLD } }] }).error, /approved measure/);
  assert.equal(checkDashboard({ name: "x", widgets: [{ id: "a", kind: "note", span: 5 }] }).dashboard.widgets[0].span, 4);
});

test("demo data is invented, deterministic, and still goes through the rules", () => {
  const period = periodPreset("published_12m", NOW);
  const a = demoRows(period), b = demoRows(period);
  assert.deepEqual(a.slice(0, 50), b.slice(0, 50));
  assert.ok(a.every((r) => r.farmId.startsWith("demo-")));
  const r = runQuery(a, checkQuery({ measure: "losses", period, grain: "month", groupBy: "parish" }).query, { now: NOW });
  assert.ok(r.coverage.published > 0 && r.coverage.suppressed > 0, "some parishes pass the rules, small ones are hidden");
});

test("empty, malformed or unsupported filters cannot silently return all participants", () => {
  for (const filters of [null, [], "all", { parish: [] }, { production: null }, { size: ["1-100"] }]) {
    assert.ok(checkQuery({measure:"feed_kg", period:OLD, filters}).error);
  }
  assert.deepEqual(q({filters:{}}).filters, {});
});

test("selected parishes combine with production, with each farm counted once", () => {
  const rows = farmsRows(20, OLD, () => ({feedKg:1}), i => ({
    parish:["Christ Church","Saint Lucy","Saint Philip","Saint Peter"][Math.floor(i/5)],
    production:i>=10?"Layer":"Broiler"
  }));
  const query = q({measure:"feed_kg", grain:"none", filters:{
    parish:["Christ Church","Saint Lucy","Christ Church","Saint Philip"], production:["Broiler"]
  }});
  assert.equal(query.filters.parish.length,3);
  const result = runQuery(rows,query,{now:NOW});
  assert.equal(result.series[0].points[0].value,10 * 90);
});
