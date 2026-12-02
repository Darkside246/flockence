import test from "node:test";
import assert from "node:assert/strict";
import { checkLayout, dueTriggers, emptyState, markFired, readingStatus, readState, triggerFocus } from "../lib/sensor-trigger-rules.mjs";

const pens = new Set(["pen-a", "pen-b"]);
const now = new Date("2026-12-02T14:00:00Z");
const ago = (min) => new Date(now.getTime() - min * 60_000);
const layoutOf = (sensors, extra = {}) => checkLayout({ sensors, ...extra }, pens).layout;

test("layouts: limits need a pen, cold must be below hot, unknown pens are dropped, defaults are sensible", () => {
  const ok = checkLayout({ sensors: { "Govee House 1": { penId: "pen-a", highC: "32", lowC: 18, show: false } } }, pens);
  assert.deepEqual(ok.layout.sensors["Govee House 1"], { show: false, penId: "pen-a", highC: 32, lowC: 18, record: true });
  assert.deepEqual(ok.layout.show, { temperature: true, humidity: true });
  assert.equal(ok.layout.cooldownMinutes, 30);
  assert.equal(ok.layout.dailyLimit, 12);
  assert.match(checkLayout({ sensors: { S: { highC: 32 } } }, pens).error, /choose its pen/);
  assert.match(checkLayout({ sensors: { S: { penId: "pen-a", highC: 20, lowC: 25 } } }, pens).error, /lower than/);
  assert.match(checkLayout({ sensors: { S: { penId: "pen-a", highC: 99 } } }, pens).error, /between/);
  assert.match(checkLayout({ sensors: { "<script>": {} } }, pens).error, /not valid/);
  assert.equal(checkLayout({ sensors: { S: { penId: "someone-elses-pen" } } }, pens).layout.sensors.S.penId, null);
  assert.equal(checkLayout({ cooldownMinutes: 1, dailyLimit: 999 }, pens).layout.cooldownMinutes, 15, "cooldown at least 15 minutes");
  assert.equal(checkLayout({ dailyLimit: 999 }, pens).layout.dailyLimit, 48);
});

test("status: at or past a limit counts", () => {
  const rule = { highC: 32, lowC: 18 };
  assert.equal(readingStatus(32, rule), "HIGH");
  assert.equal(readingStatus(31.9, rule), "OK");
  assert.equal(readingStatus(18, rule), "LOW");
  assert.equal(readingStatus(null, rule), "OK");
  assert.equal(readingStatus(40, { highC: null, lowC: null }), "OK");
});

test("a hot pen triggers once, with its own camera, and not again inside the cooldown", () => {
  const layout = layoutOf({ "House 1": { penId: "pen-a", highC: 32 }, "House 2": { penId: "pen-b", highC: 32 } });
  const latest = new Map([["House 1", { temperatureC: 33.4, readAt: ago(5) }], ["House 2", { temperatureC: 30, readAt: ago(5) }]]);
  const due = dueTriggers({ latest, layout, state: emptyState(), now, today: "2026-12-02" });
  assert.equal(due.length, 1);
  assert.deepEqual([due[0].penId, due[0].status, due[0].temperatureC, due[0].limitC], ["pen-a", "HIGH", 33.4, 32]);
  const after = markFired(emptyState(), "2026-12-02", [{ ...due[0], penName: "Pen A", cameras: ["Cam A"], checked: 1, recorded: 1 }], now);
  assert.equal(dueTriggers({ latest, layout, state: after, now: new Date(now.getTime() + 20 * 60_000), today: "2026-12-02" }).length, 0, "inside the 30-minute cooldown");
  assert.equal(dueTriggers({ latest: new Map([["House 1", { temperatureC: 33.4, readAt: new Date(now.getTime() + 31 * 60_000) }]]), layout, state: after, now: new Date(now.getTime() + 31 * 60_000), today: "2026-12-02" }).length, 1, "after the cooldown");
  assert.equal(after.events[0].penName, "Pen A");
  assert.equal(after.firedToday, 1);
});

test("old readings, readings from the future and sensors without a pen never trigger", () => {
  const layout = layoutOf({ A: { penId: "pen-a", highC: 30 }, B: { penId: "pen-b", highC: 30 }, C: {} });
  const latest = new Map([["A", { temperatureC: 40, readAt: ago(25) }], ["B", { temperatureC: 40, readAt: new Date(now.getTime() + 5 * 60_000) }], ["C", { temperatureC: 40, readAt: ago(1) }]]);
  assert.equal(dueTriggers({ latest, layout, state: emptyState(), now, today: "2026-12-02" }).length, 0);
});

test("two sensors in one pen give one trigger (the furthest past its limit); the daily limit holds; a new day resets it", () => {
  const layout = layoutOf({ A: { penId: "pen-a", highC: 30 }, B: { penId: "pen-a", highC: 30 }, C: { penId: "pen-b", lowC: 15 } }, { dailyLimit: 1 });
  const latest = new Map([["A", { temperatureC: 31, readAt: ago(2) }], ["B", { temperatureC: 34, readAt: ago(2) }], ["C", { temperatureC: 10, readAt: ago(2) }]]);
  const due = dueTriggers({ latest, layout, state: emptyState(), now, today: "2026-12-02" });
  assert.equal(due.length, 1, "daily limit of 1");
  assert.equal(due[0].sensor, "C", "the cold pen is 5 °C past its limit, more than the hot one (4 °C)");
  const full = { ...emptyState(), day: "2026-12-02", firedToday: 1 };
  assert.equal(dueTriggers({ latest, layout, state: full, now, today: "2026-12-02" }).length, 0);
  assert.equal(dueTriggers({ latest, layout, state: full, now, today: "2026-12-03" }).length, 1, "a new day");
  const both = dueTriggers({ latest, layout: { ...layout, dailyLimit: 5 }, state: emptyState(), now, today: "2026-12-02" });
  assert.deepEqual(both.map((t) => t.sensor).sort(), ["B", "C"], "one per pen");
});

test("hot and cold have separate cooldowns; saved state survives a bad value", () => {
  const layout = layoutOf({ A: { penId: "pen-a", highC: 30, lowC: 15 } });
  const state = markFired(emptyState(), "2026-12-02", [{ penId: "pen-a", sensor: "A", status: "HIGH", temperatureC: 31, limitC: 30, beyond: 1, record: true, readAt: "", key: "pen-a:HIGH" }], ago(5));
  assert.equal(dueTriggers({ latest: new Map([["A", { temperatureC: 12, readAt: ago(1) }]]), layout, state, now, today: "2026-12-02" }).length, 1);
  assert.deepEqual(readState("not json"), emptyState());
  assert.match(triggerFocus({ status: "HIGH", temperatureC: 33, limitC: 32 }, "Pen A"), /Pen A reads 33 °C.*heat stress/);
  assert.match(triggerFocus({ status: "LOW", temperatureC: 12, limitC: 15 }, null), /cold stress/);
});
