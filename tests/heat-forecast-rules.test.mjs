import test from "node:test";
import assert from "node:assert/strict";
import {
  birdFactors, heatBriefingItems, heatIndex, heatWindows, learnPenOffset, levelFor, offsetAt, pairReadings, penHours,
  broodingChecks, nightSummary, skyFor, wetBulbC, windowText, worstLevel,
} from "../lib/heat-forecast-rules.mjs";

test("wet bulb matches Stull's worked example (20 °C, 50 % gives about 13.7 °C)", () => {
  assert.ok(Math.abs(wetBulbC(20, 50) - 13.7) < 0.1);
  assert.equal(wetBulbC(null, 50), null);
});

test("heat index: a typical hot Caribbean pen afternoon is an alert in still air, less with moving air", () => {
  // Median pen reading at 12:00 over a September (33.5 °C, 68 %).
  const still = heatIndex(33.5, 67.7);
  assert.equal(levelFor(still), "ALERT");
  assert.ok(Math.abs(still - 35.9) < 0.15);
  assert.ok(heatIndex(33.5, 67.7, 1.2) < still, "moving air lowers the index");
  assert.equal(heatIndex(33.5, 67.7, 5), heatIndex(33.5, 67.7, 1.2), "air speed is kept to the tested range");
  assert.equal(heatIndex(33.5, 67.7, 0), heatIndex(33.5, 67.7, 0.2));
  assert.equal(heatIndex(null, 60), null);
});

test("levels follow the 2-hour limits 34 / 37 / 38", () => {
  assert.equal(levelFor(34), "OK");
  assert.equal(levelFor(34.1), "ALERT");
  assert.equal(levelFor(37), "ALERT");
  assert.equal(levelFor(37.1), "DANGER");
  assert.equal(levelFor(38.1), "EMERGENCY");
  assert.equal(levelFor(null), null);
});

const H = 3_600_000;
const hourOf = (ms) => new Date(ms).getUTCHours();

test("pen readings pair with the nearest outside reading, and far ones are left out", () => {
  const outside = [{ at: 12 * H, c: 31, rh: 70 }, { at: 13 * H, c: 32, rh: 66 }];
  const house = [{ at: 12 * H + 10 * 60_000, c: 33, rh: 65 }, { at: 13 * H - 5 * 60_000, c: 34.5, rh: null }, { at: 16 * H, c: 35, rh: 60 }];
  const pairs = pairReadings(house, outside, hourOf);
  assert.deepEqual(pairs, [{ hour: 12, dC: 2, dRh: -5, sky: null }, { hour: 12, dC: 2.5, dRh: null, sky: null }]);
  assert.deepEqual(pairReadings(house, [], hourOf), []);
});

test("the pen offset is learned by time of day, needs enough readings, and ignores one odd reading", () => {
  const pairs = [
    { hour: 12, dC: 2, dRh: -4 }, { hour: 13, dC: 2.2, dRh: -5 }, { hour: 14, dC: 9, dRh: -20 }, // one sensor-in-the-sun reading
    { hour: 2, dC: 0.5, dRh: 1 }, { hour: 3, dC: 0.4, dRh: 2 },
    { hour: 20, dC: 1, dRh: 0 },
  ];
  const offset = learnPenOffset(pairs);
  assert.deepEqual(offset.blocks[4], { dC: 2.2, dRh: -5, pairs: 3 });
  assert.equal(offset.blocks[0], undefined, "two readings are not enough for a block");
  assert.equal(offset.allDay.pairs, 6);
  assert.deepEqual(offsetAt(offset, 13), { dC: 2.2, dRh: -5, basis: "LEARNED", sky: null });
  assert.equal(offsetAt(offset, 1).dC, offset.allDay.dC, "falls back to the all-day offset");
  assert.deepEqual(offsetAt(learnPenOffset(pairs.slice(0, 2)), 13), { dC: 0, dRh: 0, basis: "OUTSIDE_ONLY", sky: null });
  assert.deepEqual(offsetAt(null, 13), { dC: 0, dRh: 0, basis: "OUTSIDE_ONLY", sky: null });
});

test("bird factors: brooding chicks are not rated; crowding or heavy broilers raise the level", () => {
  assert.equal(birdFactors({ flocks: [{ name: "A", productionType: "BROILER", ageDays: 6, live: 500, weightKg: 0.15 }] }).rated, false);
  const mixed = birdFactors({ flocks: [{ name: "A", productionType: "BROILER", ageDays: 6, live: 500, weightKg: 0.15 }, { name: "B", productionType: "BROILER", ageDays: 30, live: 500, weightKg: 1.6 }], areaM2: 100 });
  assert.equal(mixed.rated, true);
  assert.match(mixed.notes[0], /^A: brooding chicks/);

  const crowded = birdFactors({ flocks: [{ name: "B", productionType: "BROILER", ageDays: 35, live: 1000, weightKg: 2 }], housingMode: "OPEN_SIDED_HOT", areaM2: 100 });
  assert.equal(crowded.densityKgM2, 20);
  assert.equal(crowded.raise, 1);
  assert.match(crowded.reasons[0], /above the hot-climate maximum of 18/);

  const heavy = birdFactors({ flocks: [{ name: "C", productionType: "BROILER", ageDays: 45, live: 100, weightKg: 3.2 }], housingMode: "OPEN_SIDED_HOT", areaM2: 100 });
  assert.equal(heavy.raise, 1);
  assert.equal(birdFactors({ flocks: [{ name: "C", productionType: "BROILER", ageDays: 45, live: 100, weightKg: 3.2 }], housingMode: "CONTROLLED", areaM2: 100 }).raise, 0);

  const layers = birdFactors({ flocks: [{ name: "L", productionType: "LAYER", ageDays: 200, live: 300, weightKg: null }], areaM2: 60 });
  assert.equal(layers.rated, true);
  assert.equal(layers.densityKgM2, null);
  assert.ok(layers.notes.some((n) => /laying hens/.test(n)));
  assert.ok(layers.notes.some((n) => /kg\/m² is not known/.test(n)));
  assert.equal(birdFactors({ flocks: [] }).raise, 0);
});

const forecast = [
  ["2026-12-08 10:00", 31, 70], ["2026-12-08 11:00", 33, 66], ["2026-12-08 12:00", 34, 64], ["2026-12-08 13:00", 35, 62],
  ["2026-12-08 14:00", 33, 66], ["2026-12-08 15:00", 30, 74], ["2026-12-09 12:00", 34, 64],
].map(([time, tempC, humidityPercent]) => ({ time, tempC, humidityPercent }));

test("pen hours start now, use the pen sensor for this hour, and add the learned offset after", () => {
  const offset = learnPenOffset([12, 13, 14, 12, 13, 14].map((hour) => ({ hour, dC: 2, dRh: -4 })));
  const hours = penHours({ forecast, offset, fromHour: "2026-12-08 11", sensorNow: { c: 34.2, rh: 60 } });
  assert.equal(hours[0].time, "2026-12-08 11:00");
  assert.equal(hours[0].basis, "SENSOR");
  assert.equal(hours[0].houseC, 34.2);
  assert.equal(hours[1].houseC, 36);
  assert.equal(hours[1].houseRh, 60);
  assert.equal(hours[1].basis, "LEARNED");
  assert.equal(hours[4].basis, "LEARNED", "15:00 has no block of its own, so the all-day offset is used");
  assert.equal(penHours({ forecast, fromHour: "2026-12-08 11" })[1].basis, "OUTSIDE_ONLY");
});

test("raising for the birds never turns a normal hour into an alert, and unrated pens get no level", () => {
  const plain = penHours({ forecast, fromHour: "2026-12-08 10" });
  const raised = penHours({ forecast, fromHour: "2026-12-08 10", factors: { rated: true, raise: 1 } });
  plain.forEach((h, i) => {
    if (h.level === "OK") assert.equal(raised[i].level, "OK");
    if (h.level === "ALERT") assert.equal(raised[i].level, "DANGER");
  });
  assert.ok(penHours({ forecast, fromHour: "2026-12-08 10", factors: { rated: false, raise: 0 } }).every((h) => h.level === null));
});

test("windows join hot hours, split at a cool hour or a new day, and read plainly", () => {
  const hours = [
    { time: "2026-12-08 11:00", level: "ALERT", index: 35, houseC: 33 },
    { time: "2026-12-08 12:00", level: "DANGER", index: 37.4, houseC: 35.2, houseRh: 66 },
    { time: "2026-12-08 13:00", level: "ALERT", index: 36, houseC: 34 },
    { time: "2026-12-08 14:00", level: "OK", index: 33, houseC: 31 },
    { time: "2026-12-09 12:00", level: "ALERT", index: 35, houseC: 33 },
  ];
  const w = heatWindows(hours);
  assert.equal(w.length, 2);
  assert.deepEqual(w[0], { date: "2026-12-08", start: "11:00", end: "14:00", level: "DANGER", peakIndex: 37.4, peakHouseC: 35.2, peakHouseRh: 66, hours: 3 });
  assert.equal(windowText(w[0], "2026-12-08"), "Heat danger today 11:00–14:00 (house up to 35.2 °C, 66% humidity at the worst hour).");
  assert.equal(windowText(w[1], "2026-12-08"), "Heat alert tomorrow 12:00–13:00 (house up to 33 °C).");
  assert.equal(worstLevel(w), "DANGER");
  assert.equal(worstLevel([]), "OK");
  assert.equal(heatWindows([{ time: "2026-12-08 23:00", level: "ALERT", index: 35, houseC: 33 }])[0].end, "00:00");
});

test("briefing items: only danger or worse; today until it ends; tomorrow from 15:00", () => {
  const pens = [{ id: "p1", name: "Pen 1", windows: [
    { date: "2026-12-08", start: "11:00", end: "15:00", level: "DANGER", peakIndex: 37.5, peakHouseC: 35, hours: 4 },
    { date: "2026-12-09", start: "12:00", end: "14:00", level: "EMERGENCY", peakIndex: 38.5, peakHouseC: 37, hours: 2 },
  ] }, { id: "p2", name: "Pen 2", windows: [{ date: "2026-12-08", start: "11:00", end: "15:00", level: "ALERT", peakIndex: 35, peakHouseC: 33, hours: 4 }] }];
  const morning = heatBriefingItems(pens, { date: "2026-12-08", hour: 7 });
  assert.deepEqual(morning.map((i) => [i.id, i.tone]), [["heat-p1-2026-12-08-today", "urgent"]]);
  assert.deepEqual(heatBriefingItems(pens, { date: "2026-12-08", hour: 5 }), [], "nothing before 06:00");
  const evening = heatBriefingItems(pens, { date: "2026-12-08", hour: 16 });
  assert.deepEqual(evening.map((i) => [i.id, i.tone]), [["heat-p1-2026-12-09-ahead", "attention"]]);
  assert.match(evening[0].text, /^Pen 1: Heat emergency tomorrow 12:00–14:00/);
});

test("nights: the coolest pen hour and the hours above the alert line, named by the evening", () => {
  const hours = ["2026-12-08 20:00", "2026-12-08 21:00", "2026-12-08 22:00", "2026-12-08 23:00", "2026-12-09 00:00", "2026-12-09 05:00", "2026-12-09 06:00"]
    .map((time, i) => ({ time, houseC: [33, 32, 31.5, 31, 30.5, 29.8, 30][i], level: ["ALERT", "ALERT", "ALERT", "ALERT", "OK", "OK", "OK"][i] }));
  const [night] = nightSummary(hours);
  assert.deepEqual(night, { night: "2026-12-08", coolestC: 29.8, coolestAt: "2026-12-09 05:00", alertHours: 3, hours: 5, hot: true });
  const pens = [{ id: "p1", name: "Pen 1", windows: [], nights: [night] }];
  assert.deepEqual(heatBriefingItems(pens, { date: "2026-12-08", hour: 14 }), [], "not before 15:00");
  const items = heatBriefingItems(pens, { date: "2026-12-08", hour: 15 });
  assert.equal(items[0].id, "heat-p1-2026-12-08-night");
  assert.match(items[0].text, /hot night expected, 3 hours above/);
  assert.equal(nightSummary([{ time: "2026-12-08 22:00", houseC: 30, level: "OK" }])[0].hot, false);
});

test("brooding chicks: compared with Cobb's target for their age and humidity, named only 3 °C or more above it", () => {
  const hours = [["2026-12-08 13:00", 33, 70], ["2026-12-08 14:00", 34.5, 70], ["2026-12-09 14:00", 33, 70]].map(([time, houseC, houseRh]) => ({ time, houseC, houseRh }));
  // Day 6 at 70 %: Cobb target 30 °C, so 34.5 °C is 4.5 above; day 7 at 70 %: target 28 °C, 33 °C is 5 above.
  const [c] = broodingChecks(hours, [{ name: "Chicks", productionType: "BROILER", ageDays: 6, live: 500, weightKg: null }]);
  assert.deepEqual(c, { flock: "Chicks", ageDays: 7, time: "2026-12-09 14:00", houseC: 33, houseRh: 70, targetC: 28 });
  assert.deepEqual(broodingChecks(hours.slice(0, 1), [{ name: "Chicks", productionType: "BROILER", ageDays: 6 }]), [], "33 °C is 3 above 30, not more");
  assert.deepEqual(broodingChecks(hours, [{ name: "Grown", productionType: "BROILER", ageDays: 30 }]), []);
});

test("sky: sunny up to half the sky clouded, by day only", () => {
  assert.equal(skyFor(50, 9, 12), "SUNNY");
  assert.equal(skyFor(51, 9, 12), "CLOUDY");
  assert.equal(skyFor(10, null, 12), "SUNNY", "UV not known: the clock decides it is day");
  assert.equal(skyFor(10, 0, 12), null, "UV 0: the sun is down or blocked");
  assert.equal(skyFor(10, 3, 19), null, "night");
  assert.equal(skyFor(null, 9, 12), null);
});

test("a pen under a hot roof: learned separately for sunny and cloudy hours, used by the forecast's cloud cover", () => {
  const pairs = [
    ...[12, 13, 14, 12].map((hour) => ({ hour, dC: 4, dRh: -8, sky: "SUNNY" })),
    ...[12, 13, 14].map((hour) => ({ hour, dC: 1, dRh: -2, sky: "CLOUDY" })),
    ...[2, 3, 4].map((hour) => ({ hour, dC: 0.5, dRh: 0, sky: null })),
  ];
  const offset = learnPenOffset(pairs);
  assert.deepEqual(offsetAt(offset, 13, "SUNNY"), { dC: 4, dRh: -8, basis: "LEARNED", sky: "SUNNY" });
  assert.deepEqual(offsetAt(offset, 13, "CLOUDY"), { dC: 1, dRh: -2, basis: "LEARNED", sky: "CLOUDY" });
  assert.equal(offsetAt(offset, 13).sky, null, "no sky known: the block's offset for all weather");
  assert.equal(offsetAt(offset, 10, "SUNNY").sky, null, "no sunny pairs at 09:00-12:00: falls back");

  const fc = [
    { time: "2026-12-08 13:00", tempC: 32, humidityPercent: 66, cloudPercent: 20, uv: 9 },
    { time: "2026-12-08 14:00", tempC: 32, humidityPercent: 66, cloudPercent: 90, uv: 4 },
  ];
  const [sunny, cloudy] = penHours({ forecast: fc, offset, fromHour: "2026-12-08 13" });
  assert.equal(sunny.houseC, 36);
  assert.equal(sunny.sky, "SUNNY");
  assert.equal(sunny.offsetSky, "SUNNY");
  assert.equal(cloudy.houseC, 33);
  assert.equal(cloudy.offsetSky, "CLOUDY");
  assert.ok(sunny.index > cloudy.index);
});

test("a reading far above the pen's usual is flagged, not used alone (owner's sensors 2 and 3, 21 July: 44 °C beside 33 °C)", () => {
  const forecast = [{ time: "2026-07-21 10:00", tempC: 30, humidityPercent: 70, cloudPercent: 20, uv: 9 }];
  const pairs = [];
  for (let d = 0; d < 6; d++) for (const hour of [9, 10, 11]) pairs.push({ hour, dC: 3, dRh: -5, sky: "SUNNY" });
  const offset = learnPenOffset(pairs);
  const sunny = penHours({ forecast, offset, fromHour: "2026-07-21 10", sensorNow: { c: 44.3, rh: 36 } })[0];
  assert.equal(sunny.basis, "LEARNED");
  assert.equal(sunny.houseC, 33);
  assert.deepEqual(sunny.sensorSuspect, { c: 44.3, expectedC: 33 });
  // A believable reading is still used as measured, even when it is hotter than the learned value.
  const real = penHours({ forecast, offset, fromHour: "2026-07-21 10", sensorNow: { c: 35.5, rh: 62 } })[0];
  assert.equal(real.basis, "SENSOR");
  assert.equal(real.houseC, 35.5);
  assert.equal(real.sensorSuspect, null);
  // With nothing learned yet there is no yardstick, so the reading is used.
  const fresh = penHours({ forecast, offset: null, fromHour: "2026-07-21 10", sensorNow: { c: 44.3, rh: 36 } })[0];
  assert.equal(fresh.basis, "SENSOR");
  // A brooder runs hot on purpose, and an overheated brooder must never be hidden.
  const brooder = birdFactors({ flocks: [{ name: "New chicks", productionType: "BROILER", ageDays: 4, live: 1000, weightKg: 0.1 }] });
  assert.equal(brooder.brooding, true);
  const hot = penHours({ forecast, offset, factors: brooder, fromHour: "2026-07-21 10", sensorNow: { c: 44.3, rh: 36 } })[0];
  assert.equal(hot.basis, "SENSOR");
  assert.equal(hot.houseC, 44.3);
  assert.equal(hot.sensorSuspect, null);
});

test("each day's measured level comes from the pen's own thermometer, and short days are left out", async () => {
  const { measuredDayLevels, forecastCheck } = await import("../lib/heat-forecast-rules.mjs");
  const readings = [];
  for (const [date, peak] of [["2026-09-04", 35.2], ["2026-09-05", 33.0]]) {
    for (let h = 0; h < 24; h++) readings.push({ sensor: "S1", hour: `${date} ${String(h).padStart(2, "0")}`, c: h >= 11 && h <= 13 ? peak : 29, rh: 64 });
  }
  for (let h = 0; h < 10; h++) readings.push({ sensor: "S1", hour: `2026-09-06 ${String(h).padStart(2, "0")}`, c: 36, rh: 64 });
  const levels = measuredDayLevels(readings);
  assert.equal(levels["2026-09-04"], "DANGER");
  assert.equal(levels["2026-09-05"], "ALERT");
  assert.equal(levels["2026-09-06"], undefined, "10 hours of readings is not a day");

  const check = forecastCheck([
    { date: "2026-09-04", forecast: "DANGER", measured: "DANGER" },
    { date: "2026-09-05", forecast: "DANGER", measured: "ALERT" },
    { date: "2026-09-06", forecast: "ALERT", measured: "EMERGENCY" },
    { date: "2026-09-07", forecast: "OK", measured: "OK" },
  ]);
  assert.deepEqual(check, { days: 4, caught: 1, missed: 1, falseAlarms: 1, forecastDanger: 2, measuredDanger: 2, misses: ["2026-09-06"], falseDays: ["2026-09-05"] });
});
