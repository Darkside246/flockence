import test from "node:test";
import assert from "node:assert/strict";
import { allocateShared, compareWithPast, costPerKg, earlyWarnings, epef, splitCostTransfers } from "../lib/economics-rules.mjs";

const days = (entries) => new Map(Object.entries(entries));

test("farm-wide costs are shared by live birds that day, cent for cent", () => {
  const live = { a: days({ "2026-11-01": 300, "2026-11-02": 300 }), b: days({ "2026-11-01": 100 }) };
  const r = allocateShared([{ day: "2026-11-01", amountMinor: 1000, method: "FARM_WIDE" }, { day: "2026-11-02", amountMinor: 999, method: "FARM_WIDE" }], live);
  assert.deepEqual(r.byFlock, { a: 750 + 999, b: 250 });
  assert.equal(r.unallocatedMinor, 0);
});

test("equal sharing splits between active flocks; odd cents still add up", () => {
  const live = { a: days({ d: 10 }), b: days({ d: 500 }), c: days({ d: 1 }) };
  const r = allocateShared([{ day: "d", amountMinor: 100, method: "EQUAL_ACTIVE_BATCH" }], live);
  assert.equal(Object.values(r.byFlock).reduce((s, v) => s + v, 0), 100);
  assert.ok(Object.values(r.byFlock).every((v) => v === 33 || v === 34));
});

test("a cost on a day with no birds is never charged to a flock", () => {
  const r = allocateShared([{ day: "2026-12-01", amountMinor: 500, method: "FARM_WIDE" }], { a: days({ "2026-11-01": 10 }) });
  assert.equal(r.byFlock.a, 0);
  assert.equal(r.unallocatedMinor, 500);
});

test("cost per kg uses dressed kg when slaughtered, else a live estimate, and names unpaid labour as missing", () => {
  assert.deepEqual(costPerKg({ cashMinor: 600000, fullMinor: 690000, dressedKg: 1500 }), { basis: "DRESSED", kg: 1500, cashPerKgMinor: 400, fullPerKgMinor: 460, missing: ["Unpaid labour (not recorded in Flockence)"] });
  assert.equal(costPerKg({ cashMinor: 600000, fullMinor: 690000, liveKgEstimate: 2000 }).basis, "LIVE_ESTIMATE");
  assert.equal(costPerKg({ cashMinor: 600000, fullMinor: 690000 }).cashPerKgMinor, null);
});

test("EPEF: livability × weight ÷ (age × FCR) × 100; missing input gives no score", () => {
  assert.equal(epef({ livabilityPercent: 96, liveWeightKg: 2.4, ageDays: 40, fcr: 1.6 }), 360);
  assert.equal(epef({ livabilityPercent: 96, liveWeightKg: 2.4, ageDays: 40, fcr: null }), null);
});

const flockDays = (rows) => rows.map((r, i) => ({ day: `2026-11-${String(i + 1).padStart(2, "0")}`, liveBirds: 1000, deaths: 1, waterL: null, feedIssuedKg: null, hotDay: null, ...r }));

test("a water drop of 20%+ against the 3 days before is a warning", () => {
  const w = earlyWarnings(flockDays([{ waterL: 200 }, { waterL: 210 }, { waterL: 190 }, { waterL: 150 }]));
  assert.equal(w[0].kind, "WATER_DROP");
  assert.equal(w[0].severity, "CHECK");
  assert.equal(earlyWarnings(flockDays([{ waterL: 200 }, { waterL: 210 }, { waterL: 190 }, { waterL: 185 }])).length, 0);
});

test("deaths rising: double the week's average and at least 0.1% of birds", () => {
  const base = Array.from({ length: 7 }, () => ({ deaths: 1 }));
  assert.equal(earlyWarnings(flockDays([...base, { deaths: 5 }])).find((w) => w.kind === "DEATHS_RISING").severity, "URGENT");
  assert.equal(earlyWarnings(flockDays([...base, { deaths: 1 }])).length, 0);
  const big = base.map((b) => ({ ...b, liveBirds: 100000 }));
  assert.equal(earlyWarnings(flockDays([...big, { deaths: 3, liveBirds: 100000 }])).length, 0, "3 of 100,000 is below 0.1%");
});

test("heat with losses is reported as happening together, not as the cause", () => {
  const base = Array.from({ length: 7 }, () => ({ deaths: 1 }));
  const w = earlyWarnings(flockDays([...base, { deaths: 3, hotDay: true }]));
  const hot = w.find((x) => x.kind === "HOT_WITH_DEATHS");
  assert.ok(hot);
  assert.match(hot.why, /may or may not be the cause/);
});

test("comparison with past flocks says how many cycles each average uses", () => {
  const r = compareWithPast({ mortality: 4, fcr: 1.7 }, [{ mortality: 5, fcr: 1.8 }, { mortality: 3, fcr: null }], ["mortality", "fcr"]);
  assert.deepEqual(r, [{ field: "mortality", current: 4, pastAverage: 4, pastCycles: 2 }, { field: "fcr", current: 1.7, pastAverage: 1.8, pastCycles: 1 }]);
});

test("an empty today does not hide yesterday's rise in deaths", () => {
  const base = Array.from({ length: 7 }, () => ({ deaths: 1 }));
  const w = earlyWarnings(flockDays([...base, { deaths: 6 }, { deaths: 0 }]));
  assert.ok(w.some((x) => x.kind === "DEATHS_RISING" && x.day === "2026-11-08"));
});

test("on a split, the source's costs to date follow the birds, and nothing is created or lost", () => {
  const birdDays = (entries) => new Map(entries);
  const flocks = {
    src: { chickMinor: 100000, otherMinor: 40000, birdDays: birdDays([["2026-11-01", 1000], ["2026-11-02", 1000], ["2026-11-03", 600], ["2026-11-04", 600]]) },
    kid: { chickMinor: 0, otherMinor: 0, birdDays: birdDays([["2026-11-03", 400], ["2026-11-04", 400]]) },
  };
  const d = splitCostTransfers(flocks, [{ day: "2026-11-03", from: "src", to: "kid", birds: 400, liveBefore: 1000 }]);
  // Source's costs to 3 Nov: 100,000 chicks + 40,000 × 2,000/3,200 bird-days = 125,000; 40% moves.
  assert.equal(d.kid, 50000);
  assert.equal(d.src, -50000);
  assert.equal(d.src + d.kid, 0);
});

test("early warnings: more water per kg of feed is an early heat sign; growth alone is not", () => {
  const hot = earlyWarnings(flockDays([{ waterL: 200, feedIssuedKg: 100 }, { waterL: 210, feedIssuedKg: 105 }, { waterL: 220, feedIssuedKg: 110 }, { waterL: 260, feedIssuedKg: 100 }]));
  const w = hot.find((x) => x.kind === "DRINKING_UP");
  assert.ok(w, "2.6 L/kg against 2.0 L/kg is a 30% rise");
  assert.match(w.text, /2\.6 L of water per kg of feed, 30% more than the 2 L\/kg/);
  assert.match(w.why, /Ross 2025 p\. 56/);
  // Water and feed both growing 5% a day keeps the ratio flat: no warning.
  const growing = earlyWarnings(flockDays([{ waterL: 200, feedIssuedKg: 100 }, { waterL: 210, feedIssuedKg: 105 }, { waterL: 220, feedIssuedKg: 110 }, { waterL: 231, feedIssuedKg: 115.5 }]));
  assert.equal(growing.some((x) => x.kind === "DRINKING_UP"), false);
  // Days without feed are left out rather than read as zero.
  assert.equal(earlyWarnings(flockDays([{ waterL: 200 }, { waterL: 210 }, { waterL: 220 }, { waterL: 300 }])).some((x) => x.kind === "DRINKING_UP"), false);
});
