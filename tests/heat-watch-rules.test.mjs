import test from "node:test";
import assert from "node:assert/strict";
import { HEAT_DEFAULTS, heatChecksPerDay, heatFocus, heatIntervalMinutes, heatStatus, normaliseHeatWatch, suggestHotHours } from "../lib/heat-watch-rules.mjs";
import { camerasToRun, normaliseSchedule } from "../lib/vision-schedule-rules.mjs";

const watch = (over = {}) => ({ ...HEAT_DEFAULTS, enabled: true, ...over });

test("the heat watch is off by default and checked when switched on", () => {
  assert.deepEqual(normaliseHeatWatch(undefined), { ok: true, heat: { ...HEAT_DEFAULTS } });
  assert.equal(normaliseHeatWatch({ enabled: true, hotStart: "", hotEnd: "", triggerC: "", useForecast: false }).ok, false, "needs hot hours, a trigger or the forecast");
  assert.equal(normaliseHeatWatch({ enabled: true, hotStart: "", hotEnd: "", triggerC: "" }).ok, true, "the forecast alone is enough");
  assert.equal(normaliseHeatWatch({ enabled: true, hotStart: "11:00", hotEnd: "11:00" }).ok, false);
  assert.equal(normaliseHeatWatch({ enabled: true, triggerC: 60 }).ok, false);
  assert.equal(normaliseHeatWatch({ enabled: true, triggerC: 31, everyMinutes: 7 }).ok, false);
  assert.equal(normaliseHeatWatch({ enabled: true, hotStart: "11:00", hotEnd: "14:00", triggerC: 31, everyMinutes: 30 }).ok, true);
});

test("hot hours (09:00 to 16:00 by default, from the owner's thermometers) switch the watch on whatever the temperature", () => {
  assert.equal(heatStatus(watch({ triggerC: null }), "12:30").reason, "HOT_HOURS");
  assert.equal(heatStatus(watch({ triggerC: null }), "16:00").active, false);
  assert.equal(heatStatus(watch({ triggerC: null }), "08:59").active, false);
  assert.equal(HEAT_DEFAULTS.everyMinutes, 20, "a short video every 20 minutes in the heat");
});

test("the heat forecast switches the watch on at alert or worse, day or night, unless switched off", () => {
  const night = heatStatus(watch({ triggerC: null }), "23:00", 29, 27, "ALERT");
  assert.equal(night.reason, "FORECAST");
  assert.equal(night.level, "ALERT");
  assert.equal(heatStatus(watch({ triggerC: null }), "23:00", 29, 27, "OK").active, false);
  assert.equal(heatStatus(watch({ triggerC: null, useForecast: false }), "23:00", 29, 27, "DANGER").active, false);
  assert.equal(heatStatus(watch({ triggerC: 30 }), "12:00", 33, null, "DANGER").reason, "TEMPERATURE", "a measured temperature wins");
  assert.match(heatFocus(night), /heat forecast rates alert/);
});

test("the temperature trigger works any time, using the hottest of house and outside", () => {
  const s = heatStatus(watch({ hotStart: "", hotEnd: "", triggerC: 30 }), "16:00", 29.5, 31.2);
  assert.deepEqual(s, { active: true, reason: "TEMPERATURE", tempC: 31.2, where: "outside", level: null });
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
  const threeHours = { hotStart: "11:00", hotEnd: "14:00" };
  assert.equal(heatChecksPerDay(watch({ ...threeHours, everyMinutes: 30, extraPerDay: 12 }), 2), 12, "3 hours ÷ 30 min × 2 cameras = 12");
  assert.equal(heatChecksPerDay(watch({ ...threeHours, everyMinutes: 60, extraPerDay: 12 }), 2), 6);
  assert.equal(heatChecksPerDay(watch({ everyMinutes: 20, extraPerDay: 72 }), 1), 21, "the default 09:00-16:00 every 20 minutes is 21 checks for one camera");
});

test("each farm's own hot hours come from its thermometers; a brooder does not make every hour hot", () => {
  const readings = [];
  for (let d = 1; d <= 8; d++) {
    const day = `2026-09-${String(d).padStart(2, "0")}`;
    for (let h = 0; h < 24; h++) {
      const hour = `${day} ${String(h).padStart(2, "0")}`;
      const hot = h >= 10 && h < 15;
      readings.push({ sensor: "pen A", hour, c: hot ? 33.5 : 28.5, rh: 70 });
      readings.push({ sensor: "pen B", hour, c: hot ? 33.2 : 28.2, rh: 72 });
      readings.push({ sensor: "brooder", hour, c: 35, rh: 60 });
    }
  }
  const s = suggestHotHours(readings);
  assert.equal(s.days, 8);
  assert.equal(s.hotStart, "10:00");
  assert.equal(s.hotEnd, "15:00");
  assert.equal(s.shareByHour[3], 0, "the brooder alone does not count");
  assert.equal(suggestHotHours(readings.filter((r) => r.hour < "2026-09-07")), null, "under a week: no suggestion");
});
