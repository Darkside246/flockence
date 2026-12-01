import test from "node:test";
import assert from "node:assert/strict";
import { HEAT_DEFAULTS, heatChecksPerDay, heatFocus, heatIntervalMinutes, heatStatus, normaliseHeatWatch } from "../lib/heat-watch-rules.mjs";
import { camerasToRun, normaliseSchedule } from "../lib/vision-schedule-rules.mjs";

const watch = (over = {}) => ({ ...HEAT_DEFAULTS, enabled: true, ...over });

test("the heat watch is off by default and checked when switched on", () => {
  assert.deepEqual(normaliseHeatWatch(undefined), { ok: true, heat: { ...HEAT_DEFAULTS } });
  assert.equal(normaliseHeatWatch({ enabled: true, hotStart: "", hotEnd: "", triggerC: "" }).ok, false, "needs hot hours or a trigger");
  assert.equal(normaliseHeatWatch({ enabled: true, hotStart: "11:00", hotEnd: "11:00" }).ok, false);
  assert.equal(normaliseHeatWatch({ enabled: true, triggerC: 60 }).ok, false);
  assert.equal(normaliseHeatWatch({ enabled: true, triggerC: 31, everyMinutes: 7 }).ok, false);
  assert.equal(normaliseHeatWatch({ enabled: true, hotStart: "11:00", hotEnd: "14:00", triggerC: 31, everyMinutes: 30 }).ok, true);
});

test("hot hours switch the watch on between 11:00 and 14:00 whatever the temperature", () => {
  assert.equal(heatStatus(watch({ triggerC: null }), "12:30").reason, "HOT_HOURS");
  assert.equal(heatStatus(watch({ triggerC: null }), "14:00").active, false);
  assert.equal(heatStatus(watch({ triggerC: null }), "10:59").active, false);
});

test("the temperature trigger works any time, using the hottest of house and outside", () => {
  const s = heatStatus(watch({ hotStart: "", hotEnd: "", triggerC: 30 }), "16:00", 29.5, 31.2);
  assert.deepEqual(s, { active: true, reason: "TEMPERATURE", tempC: 31.2, where: "outside" });
  assert.equal(heatStatus(watch({ hotStart: "", hotEnd: "", triggerC: 30, source: "HOUSE" }), "16:00", 29.5, 31.2).active, false, "house only");
  assert.equal(heatStatus(watch({ triggerC: 30 }), "12:00", 33, null).reason, "TEMPERATURE", "temperature wins over hot hours");
  assert.equal(heatStatus({ ...HEAT_DEFAULTS }, "12:00", 40, 40).active, false, "off means off");
});

test("heat checks never run faster than the plan allows", () => {
  assert.equal(heatIntervalMinutes(watch({ everyMinutes: 30 }), 0), 30);
  assert.equal(heatIntervalMinutes(watch({ everyMinutes: 30 }), 1), 60);
});

test("while active, cameras are due on the heat interval, within the raised daily limit", () => {
  const checked = normaliseSchedule({ enabled: true, dailyCap: 4, cameras: { "Pen 1": { everyHours: 4 }, "Pen 2": { everyHours: 4 } }, heat: { enabled: true, hotStart: "11:00", hotEnd: "14:00", triggerC: 30, everyMinutes: 30, extraPerDay: 6 } });
  assert.equal(checked.ok, true);
  const schedule = checked.schedule;
  const now = new Date("2026-12-01T16:00:00Z");
  const fortyMinAgo = new Date(now.getTime() - 40 * 60_000).toISOString();
  const state = { day: "2026-12-01", runsToday: 4, leaseUntil: "", lastRoundAt: "", cameras: { "Pen 1": { lastRunAt: fortyMinAgo }, "Pen 2": { lastRunAt: fortyMinAgo } } };
  assert.deepEqual(camerasToRun(schedule, state, now, "2026-12-01"), [], "normally: not due, and the daily limit is used up");
  assert.equal(camerasToRun(schedule, state, now, "2026-12-01", 30, 4 + 6).length, 2, "heat watch: due every 30 minutes, with 6 extra checks");
});

test("the heat focus asks for the signs of heat stress, and says why the check is happening", () => {
  const text = heatFocus({ active: true, reason: "TEMPERATURE", tempC: 33, where: "house" });
  assert.match(text, /33 °C in the house/);
  assert.match(text, /panting/);
  assert.match(text, /drinkers/);
  assert.match(heatFocus({ active: true, reason: "HOT_HOURS", tempC: null, where: null }), /hottest hours/);
});

test("the settings screen can show how many extra checks the hot hours add", () => {
  assert.equal(heatChecksPerDay(watch({ everyMinutes: 30, extraPerDay: 12 }), 2), 12, "3 hours ÷ 30 min × 2 cameras = 12");
  assert.equal(heatChecksPerDay(watch({ everyMinutes: 60, extraPerDay: 12 }), 2), 6);
});
