// One page per layer flock: week by week eggs, saleable eggs, laying rate, feed per dozen and losses from recorded data
// only, the flock's own best week, and a read-only, farm-scoped, layer-only endpoint.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LAYING_WEEKS, layingWeeks, layingSummary } from "../lib/laying-flock.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const TODAY = "2026-12-04T12:00:00.000Z";
const daysAgo = (n) => new Date(Date.parse(TODAY) - n * 86_400_000);

test("twelve weeks by default, each ending on its own day, the last one today", () => {
  const rows = layingWeeks({ today: TODAY });
  assert.equal(LAYING_WEEKS, 12);
  assert.equal(rows.length, 12);
  assert.equal(rows.at(-1).weekEnding, "2026-12-04");
});

test("a week with no collection is not recorded (null), never 0; losses with no record are none recorded", () => {
  const rows = layingWeeks({ today: TODAY, weeks: 2, losses: [{ date: daysAgo(9), quantity: 2 }] });
  for (const r of rows) { assert.equal(r.eggs, null); assert.equal(r.saleable, null); assert.equal(r.rate, null); assert.equal(r.feedKg, null); assert.equal(r.feedKgPerDozen, null); }
  assert.deepEqual(rows.map((r) => r.losses), [2, 0]);
});

test("eggs, saleable eggs, rate, feed and feed per dozen saleable eggs for a recorded week", () => {
  const collections = [1, 2, 3].map((d) => ({ date: daysAgo(d), totalEggs: 90, saleableEggs: 80, liveHens: 100 }));
  const rows = layingWeeks({ today: TODAY, weeks: 2, collections, feed: [{ date: daysAgo(1), kg: 20 }, { date: daysAgo(2), kg: 20 }] });
  const r = rows.at(-1);
  assert.equal(r.days, 3);
  assert.equal(r.eggs, 270);
  assert.equal(r.saleable, 240);
  assert.equal(r.rate, 90);
  assert.equal(r.feedKg, 40);
  assert.equal(r.feedKgPerDozen, 2, "40 kg ÷ 20 dozen saleable");
  assert.equal(rows[0].eggs, null);
});

test("feed without saleable eggs gives no feed per dozen", () => {
  const rows = layingWeeks({ today: TODAY, weeks: 1, feed: [{ date: daysAgo(1), kg: 20 }] });
  assert.equal(rows[0].feedKg, 20);
  assert.equal(rows[0].feedKgPerDozen, null);
});

test("the summary: latest recorded week, the flock's own best week, totals over recorded weeks only", () => {
  const collections = [
    { date: daysAgo(15), totalEggs: 95, saleableEggs: 90, liveHens: 100 },
    { date: daysAgo(1), totalEggs: 80, saleableEggs: 75, liveHens: 100 },
  ];
  const rows = layingWeeks({ today: TODAY, weeks: 4, collections, losses: [{ date: daysAgo(3), quantity: 1 }] });
  const s = layingSummary(rows);
  assert.equal(s.latest.weekEnding, "2026-12-04");
  assert.equal(s.best.rate, 95);
  assert.equal(s.eggs12w, 175);
  assert.equal(s.losses12w, 1);
  assert.equal(s.weeksRecorded, 2);
  assert.deepEqual(layingSummary(layingWeeks({ today: TODAY, weeks: 2 })), { latest: null, best: null, eggs12w: null, losses12w: 0, weeksRecorded: 0 });
});

test("the endpoint is read-only, signed-in, this farm's layer flocks only, with the flock ledger's live count", () => {
  const route = read("app/api/layers/[id]/route.ts");
  assert.match(route, /currentUserOrResponse\(request\)/);
  assert.doesNotMatch(route, /export async function (POST|PUT|PATCH|DELETE)|\.(create|update|delete|upsert|createMany|updateMany|deleteMany)\(/);
  assert.match(route, /where: \{ id, farmId, OR: \[\{ productionType: "LAYER" \}/);
  assert.match(route, /status: 404/);
  assert.match(route, /loadFlockLedger\(prisma, id\)/);
  assert.match(route, /"Cache-Control": "private, no-store"/);
  assert.match(route, /runAsFarm\(farmId/);
});

test("the page links to recording and packing, and every layer flock name links to its page", () => {
  const page = read("app/layers/[id]/page.tsx");
  for (const href of ['href="/layers"', 'href="/layers/packing"', 'href="/layers/performance"']) assert.ok(page.includes(href), href);
  assert.match(page, /"Not recorded"/);
  assert.match(read("components/layer-planning.tsx"), /<Link href=\{`\/layers\/\$\{f\.id\}`\}>\{f\.name\}<\/Link>/);
  assert.match(read("app/layers/performance/page.tsx"), /<a href=\{`\/layers\/\$\{row\.id\}`\}>\{row\.name\}<\/a>/);
});
