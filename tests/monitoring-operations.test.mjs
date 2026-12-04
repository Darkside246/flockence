// Directive §48, Farm monitoring workspace: Cameras and Devices under one sub-navigation, connection states taken from
// what gateways and the camera service report (with their times), no fake live feed, and nothing sensitive shown.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MONITORING_OPERATIONS, CAMERA_TABS, cameraTabForLocation, gatewayConnection, splitReadings, readingAge, STALE_AFTER_MS } from "../lib/monitoring-operations.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const NOW = Date.parse("2026-12-04T12:00:00.000Z");

test("every §48 view points at a section or tab that exists, and both pages carry the sub-navigation", () => {
  for (const op of MONITORING_OPERATIONS) {
    const [path, hash] = op.href.split("#");
    const page = read("app" + path + "/page.tsx");
    if (path === "/cameras") assert.ok(CAMERA_TABS.includes(hash), op.href);
    else assert.match(page, new RegExp(`id="${hash}"`), op.href);
  }
  for (const path of ["app/cameras/page.tsx", "app/devices/page.tsx"]) assert.match(read(path), /<MonitoringNav \/>/, path);
  assert.match(read("app/cameras/page.tsx"), /id="camera-views"/);
  assert.match(read("app/cameras/page.tsx"), /id="setup"/);
});

test("camera links: #tab from the sub-navigation, ?tab= from older links such as the Vision email", () => {
  assert.equal(cameraTabForLocation("", "#stills"), "stills");
  assert.equal(cameraTabForLocation("?tab=vision", ""), "vision");
  assert.equal(cameraTabForLocation("?tab=vision", "#recordings"), "recordings", "the hash is the newer choice");
  assert.equal(cameraTabForLocation("?tab=admin", "#setup"), null, "anything else keeps the current tab");
  assert.equal(cameraTabForLocation(undefined, undefined), null);
});

test("a gateway's state comes from when it last reported, never assumed", () => {
  assert.deepEqual(gatewayConnection(null, NOW), { state: "waiting", label: "Waiting for the first readings", observedAt: null });
  assert.equal(gatewayConnection("not a date", NOW).state, "waiting");
  const fresh = gatewayConnection(new Date(NOW - 60_000).toISOString(), NOW);
  assert.equal(fresh.state, "reporting");
  assert.equal(fresh.observedAt, new Date(NOW - 60_000).toISOString());
  assert.equal(gatewayConnection(new Date(NOW - STALE_AFTER_MS).toISOString(), NOW).state, "reporting", "five minutes is the edge");
  assert.equal(gatewayConnection(new Date(NOW - STALE_AFTER_MS - 1000).toISOString(), NOW).state, "stale");
  assert.equal(STALE_AFTER_MS, 5 * 60_000, "the rule /devices already used");
});

test("readings split into sensors and smart devices, each with its gateway and that gateway's report time", () => {
  const { sensors, smartDevices } = splitReadings([
    { id: "g1", name: "Barn", observedAt: new Date(NOW - 30_000).toISOString(), devices: [
      { id: "t1", name: "Barn temp", kind: "temperature", value: 29.5 },
      { id: "d1", name: "Feed room door", kind: "door", value: "off" },
      { id: "s1", name: "Fan", kind: "switch", value: "on" },
    ] },
    { id: "g2", name: "Brooder", observedAt: null, devices: [{ id: "p1", name: "Heat lamp", kind: "power", value: null }, { id: "l1", name: "Drinker leak", kind: "leak", value: "off" }] },
  ], NOW);
  assert.deepEqual(sensors.map((r) => [r.key, r.gateway, r.connection.state]), [["g1:t1", "Barn", "reporting"], ["g1:d1", "Barn", "reporting"], ["g2:l1", "Brooder", "waiting"]]);
  assert.deepEqual(smartDevices.map((r) => [r.key, r.connection.state]), [["g1:s1", "reporting"], ["g2:p1", "waiting"]]);
  assert.deepEqual(splitReadings(undefined, NOW), { sensors: [], smartDevices: [] });
});

test("environmental readings say how old they are", () => {
  assert.equal(readingAge(new Date(NOW - 20_000).toISOString(), NOW), "just now");
  assert.equal(readingAge(new Date(NOW - 12 * 60_000).toISOString(), NOW), "12 min ago");
  assert.equal(readingAge(new Date(NOW - 5 * 3_600_000).toISOString(), NOW), "5 h ago");
  assert.equal(readingAge(new Date(NOW - 3 * 86_400_000).toISOString(), NOW), "3 days ago");
  assert.equal(readingAge(null, NOW), null);
});

test("the environmental readings endpoint is read-only, signed-in, farm-scoped and returns no credentials", () => {
  const route = read("app/api/environment-readings/route.ts");
  assert.match(route, /currentUserOrResponse\(request\)/);
  assert.doesNotMatch(route, /export async function (POST|PUT|PATCH|DELETE)/);
  const data = read("lib/environment-readings.ts");
  assert.match(data, /groupBy\(\{ by: \["sensor"\], where: \{ farmId,/);
  assert.match(data, /findMany\(\{\s*where: \{ farmId, OR: wanted \}/);
  assert.match(data, /select: \{ sensor: true, readAt: true, temperatureC: true, humidityPercent: true \}/, "only the reading, not its source or account");
});

test("nothing is faked, switched or exposed", () => {
  const devices = read("app/devices/page.tsx");
  const cameras = read("app/cameras/page.tsx");
  const lib = read("lib/monitoring-operations.mjs");
  assert.doesNotMatch(lib, /fetch\(|prisma/, "the view model reads nothing itself");
  assert.doesNotMatch(devices, /method: "(POST|PUT|PATCH)"[^]*?\/(switch|turn_on|turn_off)/, "no device control added");
  assert.equal((devices.match(/method: "POST"/g) || []).length, 1, "the only write is still linking a gateway");
  assert.match(devices, /it does not switch them/);
  assert.doesNotMatch(cameras, /rtsp:\/\/|password|token/i, "no stream addresses or credentials in the page");
  assert.match(cameras, /cameraTabForLocation\(window\.location\.search, window\.location\.hash\)/);
});

test("Cameras has one navigation: Farm Vision is in the monitoring menu and the page's own tab row is gone (owner, 4 Dec 2026)", () => {
  assert.ok(MONITORING_OPERATIONS.some((op) => op.label === "Farm Vision" && op.href === "/cameras#vision"));
  for (const tab of CAMERA_TABS) assert.ok(MONITORING_OPERATIONS.some((op) => op.href === "/cameras#" + tab), "menu opens " + tab);
  const page = read("app/cameras/page.tsx");
  assert.doesNotMatch(page, /role="tablist" aria-label="Camera views"/);
  assert.match(page, /<h2 id="camera-views" className="camera-view-title">/);
  assert.match(read("components/monitoring-operations.tsx"), /\(pathname === "\/cameras" \? "live" : null\)/);
});
