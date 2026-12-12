import test from "node:test";
import assert from "node:assert/strict";
import {
  fahrenheitToC, goveeReading, goveeSensors, maskEmail, pollDue, readingNames, seal, sensorPushReadings, sensorPushSensors, unseal, validGoveeKey,
} from "../lib/sensor-account-rules.mjs";

test("Govee device list: only sensors that measure temperature", () => {
  const list = { code: 200, data: [
    { sku: "H5179", device: "AA:BB", deviceName: "Brooder 1", type: "devices.types.thermometer", capabilities: [{ type: "devices.capabilities.property", instance: "sensorTemperature" }] },
    { sku: "H6008", device: "CC:DD", deviceName: "Porch light", type: "devices.types.light", capabilities: [{ instance: "powerSwitch" }] },
    { sku: "H5140", device: "EE:FF", deviceName: "", type: "devices.types.air_quality_monitor", capabilities: [{ instance: "sensorTemperature" }, { instance: "sensorHumidity" }] },
  ] };
  assert.deepEqual(goveeSensors(list), [
    { id: "H5179:AA:BB", sku: "H5179", device: "AA:BB", name: "Brooder 1" },
    { id: "H5140:EE:FF", sku: "H5140", device: "EE:FF", name: "Govee H5140" },
  ]);
  assert.deepEqual(goveeSensors(null), []);
});

test("Govee state: °F becomes °C, humidity kept, offline ignored", () => {
  const state = (caps) => ({ code: 200, payload: { sku: "H5179", device: "AA:BB", capabilities: caps } });
  assert.deepEqual(goveeReading(state([
    { instance: "online", state: { value: true } },
    { instance: "sensorTemperature", state: { value: 79.52 } },
    { instance: "sensorHumidity", state: { value: 61.2 } },
  ])), { temperatureC: 26.4, humidityPct: 61.2 });
  assert.deepEqual(goveeReading(state([{ instance: "sensorTemperature", state: { value: 69.8 } }, { instance: "sensorHumidity", state: { value: { currentHumidity: 55 } } }])), { temperatureC: 21, humidityPct: 55 });
  assert.equal(goveeReading(state([{ instance: "online", state: { value: false } }, { instance: "sensorTemperature", state: { value: 70 } }])), null);
  assert.equal(goveeReading(state([{ instance: "sensorHumidity", state: { value: 50 } }])), null);
});

test("implausible temperatures are dropped", () => {
  assert.equal(fahrenheitToC(32), 0);
  assert.equal(fahrenheitToC("212"), null);
  assert.equal(fahrenheitToC(Number.NaN), null);
});

test("SensorPush: active sensors, and the latest sample of each", () => {
  assert.deepEqual(sensorPushSensors({ "1.a": { id: "1.a", name: "House A", active: true }, "2.b": { id: "2.b", name: "Old", active: false } }), [{ id: "1.a", name: "House A" }]);
  const readings = sensorPushReadings({ sensors: { "1.a": [
    { observed: "2026-11-30T10:00:00.000Z", temperature: 86, humidity: 70 },
    { observed: "2026-11-30T10:05:00.000Z", temperature: 88, humidity: 72.5 },
  ] } });
  assert.deepEqual(readings.get("1.a"), { readAt: new Date("2026-11-30T10:05:00.000Z"), temperatureC: 31.11, humidityPct: 72.5 });
});

test("reading names stay unique across brands", () => {
  assert.deepEqual(readingNames([{ name: "House A" }, { name: "House A" }], "Govee", ["House A"]).map((s) => s.name), ["House A (Govee)", "House A (Govee 2)"]);
});

test("keys, emails, polling and the encrypted store", () => {
  assert.equal(validGoveeKey("1a2b3c4d-5e6f-7a8b-9c0d-112233445566"), true);
  assert.equal(validGoveeKey("my password"), false);
  assert.equal(maskEmail("farmer@example.com"), "f•••@example.com");
  const now = Date.parse("2026-11-30T10:00:00Z");
  assert.equal(pollDue(null, now), true);
  assert.equal(pollDue("2026-11-30T09:57:00Z", now), false);
  assert.equal(pollDue("2026-11-30T09:54:00Z", now), true);
  // Just before a camera capture, a read more than a minute old is refreshed.
  assert.equal(pollDue("2026-11-30T09:58:30Z", now, 1), true);
  assert.equal(pollDue("2026-11-30T09:59:30Z", now, 1), false);
  const secret = "x".repeat(40);
  const box = seal({ apiKey: "k" }, secret);
  assert.ok(!box.includes("apiKey"));
  assert.deepEqual(unseal(box, secret), { apiKey: "k" });
  assert.equal(unseal(box, "y".repeat(40)), null);
});

test("SensorPush history: minute samples become 5-minute averages, filled a window at a time", async () => {
  const { sensorPushHistory, historyWindow, HISTORY_FIRST_DAYS, HISTORY_STEP_HOURS } = await import("../lib/sensor-account-rules.mjs");
  const json = { sensors: { "9.x": [
    { observed: "2026-12-01T10:01:00.000Z", temperature: 86, humidity: 70 },
    { observed: "2026-12-01T10:03:00.000Z", temperature: 87.8, humidity: 72 },
    { observed: "2026-12-01T10:06:00.000Z", temperature: 89.6 },
    { observed: "nonsense", temperature: 80 },
  ] }, truncated: false };
  const h = sensorPushHistory(json).get("9.x");
  assert.deepEqual(h.readings.map((r) => [r.readAt.toISOString(), r.temperatureC, r.humidityPct]), [
    ["2026-12-01T10:00:00.000Z", 30.5, 71], ["2026-12-01T10:05:00.000Z", 32, null]]);
  assert.equal(h.newest.toISOString(), "2026-12-01T10:06:00.000Z");

  const now = Date.parse("2026-12-09T12:00:00Z");
  const first = historyWindow(null, now);
  assert.equal(first.start.getTime(), now - HISTORY_FIRST_DAYS * 86_400_000, "first fill reaches 30 days back");
  assert.equal(first.stop.getTime() - first.start.getTime(), HISTORY_STEP_HOURS * 3_600_000);
  assert.equal(historyWindow("2026-12-09T11:50:00Z", now), null, "up to date: live reads cover the rest");
  assert.equal(historyWindow("2026-12-09T08:00:00Z", now).stop.getTime(), now, "never past now");
});
