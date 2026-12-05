// Trend lines under the overview's key figures: 12 weeks of recorded data, gaps where records do not add up, the
// dashboard's own rules for live birds and feed in store, and a sentence for screen readers.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TREND_FOR_CARD, liveTrend, feedStoreTrend, eggsTrend, lossesTrend, trendSummary, trendLabel } from "../lib/overview-trends.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const TODAY = "2026-12-04T12:00:00.000Z";
const weeksAgo = (n, extraDays = 0) => new Date(Date.parse(TODAY) - (n * 7 + extraDays) * 86_400_000);

test("every key figure with a history has a series, and profit has none", () => {
  assert.deepEqual(Object.keys(TREND_FOR_CARD).sort(), ["broilers", "eggs", "feed", "layers", "live", "mortality"]);
  const ids = [...read("lib/overview-layout.mjs").matchAll(/cards\.push\(\{ id: "([a-z]+)"/g)].map((m) => m[1]);
  for (const id of ids.filter((i) => i !== "profit")) assert.ok(TREND_FOR_CARD[id], id);
  assert.equal(TREND_FOR_CARD.profit, undefined);
});

test("live birds per week from each flock's own ledger count; a flock not yet placed counts 0", () => {
  const flocks = [
    { id: "b1", layer: false, startDate: weeksAgo(20) },
    { id: "l1", layer: true, startDate: weeksAgo(20) },
    { id: "b2", layer: false, startDate: weeksAgo(2, 1) },
  ];
  const liveAt = (f, asOf) => ({ b1: 1000, l1: 300, b2: 500 })[f.id] - Math.round((Date.parse(TODAY) - asOf) / 86_400_000);
  const t = liveTrend(flocks, liveAt, TODAY, 4);
  // Weeks end 21, 14, 7 and 0 days ago; b2 was placed 15 days ago, so it counts from the week ending 14 days ago.
  assert.deepEqual(t.liveBroilers.map((p) => p.value), [979, 986 + 486, 993 + 493, 1000 + 500]);
  assert.deepEqual(t.liveLayers.map((p) => p.value), [279, 286, 293, 300]);
  assert.deepEqual(t.liveAll.map((p) => p.value), [979 + 279, 1472 + 286, 1486 + 293, 1500 + 300]);
  assert.equal(t.liveAll.at(-1).weekEnding, "2026-12-04");
});

test("a week where a flock's records do not add up is a gap, not a smaller total", () => {
  const flocks = [{ id: "b1", layer: false, startDate: weeksAgo(10) }, { id: "l1", layer: true, startDate: weeksAgo(10) }];
  const t = liveTrend(flocks, (f, asOf) => (f.id === "l1" && asOf < weeksAgo(1) ? null : 100), TODAY, 3);
  // Weeks end 14, 7 and 0 days ago; the layer flock's records add up from 7 days ago on.
  assert.deepEqual(t.liveLayers.map((p) => p.value), [null, 100, 100]);
  assert.deepEqual(t.liveAll.map((p) => p.value), [null, 200, 200]);
  assert.deepEqual(t.liveBroilers.map((p) => p.value), [100, 100, 100], "the other kind is not affected");
});

test("feed in store at each week's end: bought − put out + taken back, everything up to that day", () => {
  const t = feedStoreTrend(
    [{ date: weeksAgo(5), kg: 1000 }, { date: weeksAgo(1, 2), kg: 500 }],
    [{ date: weeksAgo(2, 3), issuedKg: 300, returnedKg: null }, { date: weeksAgo(0, 1), issuedKg: 200, returnedKg: 25 }],
    TODAY, 4);
  assert.deepEqual(t.map((p) => p.value), [1000, 700, 1200, 1025]);
  assert.deepEqual(feedStoreTrend([], [], TODAY, 2).map((p) => p.value), [null, null], "no feed records: no line, not 0 kg");
});

test("eggs per week (no record: gap) and losses per week (no record: none recorded)", () => {
  assert.deepEqual(eggsTrend([{ date: weeksAgo(0, 1), totalEggs: 250 }, { date: weeksAgo(0, 2), totalEggs: 240 }], TODAY, 2).map((p) => p.value), [null, 490]);
  assert.deepEqual(lossesTrend([{ date: weeksAgo(1, 1), quantity: 3 }], TODAY, 3).map((p) => p.value), [0, 3, 0]);
});

test("one recorded week is not a trend; the sentence says what changed and when", () => {
  assert.equal(trendSummary([{ weekEnding: "2026-11-27", value: null }, { weekEnding: "2026-12-04", value: 5 }]), null);
  assert.equal(trendLabel("eggs", [{ weekEnding: "2026-12-04", value: 5 }]), null);
  const points = [{ weekEnding: "2026-11-20", value: 1200 }, { weekEnding: "2026-11-27", value: null }, { weekEnding: "2026-12-04", value: 1450 }];
  assert.deepEqual(trendSummary(points), { first: points[0], last: points[2], change: 250, weeks: 2 });
  assert.equal(trendLabel("eggs", points), "Last 2 recorded weeks: 1,200 eggs a week in the week to 20 Nov, 1,450 in the week to 4 Dec (up 250).");
  assert.match(trendLabel("losses", [{ weekEnding: "2026-11-27", value: 4 }, { weekEnding: "2026-12-04", value: 4 }]), /no change/);
});

test("the endpoint is read-only, signed-in, farm-scoped and uses the flock ledger's own count", () => {
  const route = read("app/api/overview/trends/route.ts");
  assert.match(route, /currentUserOrResponse\(request\)/);
  assert.doesNotMatch(route, /export async function (POST|PUT|PATCH|DELETE)|\.(create|update|delete|upsert)\(/);
  assert.match(route, /ledgerLive\(batch,/);
  for (const table of ["batch", "eggCollection", "feedPurchase", "feedUsage"]) assert.match(route, new RegExp(`prisma\\.${table}\\.findMany\\(\\{\\s*where: \\{ (farmId|batch: \\{ farmId \\})`), table);
  const page = read("app/page.tsx");
  assert.match(page, /if\(need\("kpis"\)\) fetch\("\/api\/overview\/trends"/, "loaded only when the key figures are shown, after the main figures");
  assert.match(page, /<Sparkline points=\{pts\} summary=\{trendLabel\(key,pts\)\}\/>/);
});
