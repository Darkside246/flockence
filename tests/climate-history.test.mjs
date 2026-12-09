import test from "node:test";
import assert from "node:assert/strict";
import { farmNights, monthlyClimate, nextDate, nightsAgainstNextDay } from "../lib/climate-history.mjs";

const day = (sensor, date, f) => Array.from({ length: 24 }, (_, h) => ({ sensor, hour: `${date} ${String(h).padStart(2, "0")}`, c: f(h), rh: 70 }));

test("months per thermometer: day highs, night lows and hot hours; short days are left out", () => {
  const hours = [
    ...day("S1", "2025-09-10", (h) => (h >= 11 && h <= 14 ? 33 : 27)),
    ...day("S1", "2026-09-10", (h) => (h >= 10 && h <= 15 ? 34 : 28)),
    ...day("S1", "2026-09-11", (h) => (h >= 10 && h <= 15 ? 34 : 28)).slice(0, 10),
  ];
  const months = monthlyClimate(hours);
  const sep25 = months.find((m) => m.month === "2025-09"), sep26 = months.find((m) => m.month === "2026-09");
  assert.equal(sep25.days, 1);
  assert.equal(sep25.dayMaxC, 33);
  assert.equal(sep25.hotHoursPerDay, 4);
  assert.equal(sep26.days, 1, "10 hours is not a day");
  assert.equal(sep26.hotHoursPerDay, 6);
  assert.equal(sep26.nightMinC, 28, "the night of 10 Sept runs into the 11th");
});

test("farm nights use the median across thermometers, so a brooder does not decide them", () => {
  const hours = [...day("A", "2026-09-10", () => 26), ...day("A", "2026-09-11", () => 26), ...day("B", "2026-09-10", () => 26.4),
    ...day("B", "2026-09-11", () => 26.4), ...day("Brooder", "2026-09-10", () => 34), ...day("Brooder", "2026-09-11", () => 34)];
  const n = farmNights(hours).find((x) => x.date === "2026-09-10");
  assert.equal(n.meanC, 26.4);
});

test("warm nights against the next day's losses and eggs, only with enough nights", () => {
  const nights = [], days = [], eggs = [];
  for (let i = 1; i <= 12; i++) {
    const date = `2026-09-${String(i).padStart(2, "0")}`;
    const warm = i > 6;
    nights.push({ date, meanC: warm ? 31.5 : 26.5 });
    days.push({ date: nextDate(date), deaths: warm ? 4 : 1, liveBirds: 1000 });
    eggs.push({ date: nextDate(date), eggs: warm ? 80 : 90, hens: 100 });
  }
  const bands = nightsAgainstNextDay(nights, days, eggs);
  const cool = bands.find((b) => b.id === "UNDER_27"), hot = bands.find((b) => b.id === "31_UP"), mid = bands.find((b) => b.id === "27_29");
  assert.deepEqual([cool.nights, cool.lossesPer1000, cool.eggsPer100Hens], [6, 1, 90]);
  assert.deepEqual([hot.nights, hot.lossesPer1000, hot.eggsPer100Hens], [6, 4, 80]);
  assert.deepEqual([mid.nights, mid.lossesPer1000], [0, null]);
  assert.equal(nightsAgainstNextDay(nights.slice(0, 3), days, eggs)[0].lossesPer1000, null, "3 nights are too few to say");
  assert.equal(nextDate("2026-12-31"), "2027-01-01");
});
