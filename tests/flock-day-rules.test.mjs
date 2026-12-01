import test from "node:test";
import assert from "node:assert/strict";
import { buildFlockDays, dailyReadings, farmDay, hotDayComparison, offsetMinutes } from "../lib/flock-day-rules.mjs";
import { catalogueProblems, METRICS } from "../lib/catalogue.mjs";

test("the catalogue is consistent: every metric names known datasets and a level", () => {
  assert.deepEqual(catalogueProblems(), []);
  assert.ok(METRICS.some((m) => m.level === "STATISTICAL"));
});

test("farm time decides the day: 23:30 in Barbados is still that day", () => {
  const m = offsetMinutes("-04:00");
  assert.equal(m, -240);
  assert.equal(farmDay("2026-11-02T03:30:00Z", m), "2026-11-01");
  assert.equal(farmDay("2026-11-02T04:30:00Z", m), "2026-11-02");
});

test("24 hourly weather readings become one daily value; the day's feed is not multiplied", () => {
  const outside = Array.from({ length: 24 }, (_, h) => ({ at: new Date(Date.UTC(2026, 10, 1, h + 4)), tempC: 24 + (h % 12), humidityPercent: 70 }));
  const days = buildFlockDays({
    initialBirds: 100, from: "2026-11-01", to: "2026-11-01",
    feedDays: [{ date: "2026-11-01", issuedKg: 100, eatenKg: null, status: "MISSING" }],
    outside,
  });
  assert.equal(days.length, 1, "one row per flock-day");
  assert.equal(days[0].feedIssuedKg, 100, "not 2,400");
  assert.equal(days[0].outsideReadings, 24);
  assert.equal(days[0].outsideTempMaxC, 35);
  assert.equal(days[0].hotDay, true);
  assert.equal(dailyReadings(outside, -240, "tempC").size, 1);
});

test("missing stays missing: no feed, water, weight or temperature recorded gives null, never zero", () => {
  const [d] = buildFlockDays({ initialBirds: 50, from: "2026-11-03", to: "2026-11-03" });
  assert.equal(d.liveBirds, 50);
  assert.equal(d.feedIssuedKg, null);
  assert.equal(d.waterL, null);
  assert.equal(d.avgWeightKg, null);
  assert.equal(d.hotDay, null);
  assert.equal(d.deaths, 0);
});

test("deaths and live birds follow the ledger day by day", () => {
  const days = buildFlockDays({
    initialBirds: 100, from: "2026-11-01", to: "2026-11-03",
    events: [{ type: "MORTALITY", quantity: 2, date: new Date("2026-11-02T00:00:00Z") }, { type: "LIVE_SALE", quantity: 10, date: new Date("2026-11-03T00:00:00Z") }],
    deaths: [{ date: "2026-11-02T00:00:00Z", quantity: 2 }],
  });
  assert.deepEqual(days.map((d) => d.liveBirds), [100, 98, 88]);
  assert.deepEqual(days.map((d) => d.deaths), [0, 2, 0]);
});

test("hot-day comparison needs enough days, and is labelled as an association", () => {
  const day = (hot, deaths) => ({ liveBirds: 1000, deaths, hotDay: hot });
  assert.equal(hotDayComparison([day(true, 5), day(false, 1)]).status, "MISSING");
  const r = hotDayComparison([day(true, 5), day(true, 3), day(true, 4), day(false, 1), day(false, 1), day(false, 1), day(null, 9)]);
  assert.equal(r.status, "CALCULATED");
  assert.equal(r.hotRate, 4);
  assert.equal(r.otherRate, 1);
  assert.match(r.note, /not proof of a cause/);
});
