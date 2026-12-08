// Water measurement for any drinker set-up: the litres must match figures worked out by hand, every unit must be
// converted (US and imperial gallons differ), and the set-ups that cannot be measured must say so instead of guessing.
import test from "node:test";
import assert from "node:assert/strict";
import { toLitres, tankLitresAtDepth, drinkerVisit, drawdownRate, readingFromEntry, checkWaterPoint } from "../lib/water-measure.mjs";
import { tankUsage, meterUsage } from "../lib/farm-engine.mjs";

const close = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} ≈ ${b}`);

test("units: a 1.5 US gallon fount is 5.68 L; imperial gallons and cubic metres are converted", () => {
  close(toLitres(1.5, "US_GAL"), 5.678);
  close(toLitres(1.5, "IMP_GAL"), 6.819);
  assert.equal(toLitres("12.345", "M3"), 12345);
  close(toLitres(10, "FT3"), 283.168);
  assert.equal(toLitres(5, "BUCKETS"), null);
  assert.equal(toLitres(-1), null);
});

test("tank shapes match hand-worked volumes", () => {
  // Upright round tank, 150 cm across, 40 cm of water: π × 75² × 40 / 1000 = 706.858 L.
  close(tankLitresAtDepth({ type: "UPRIGHT_ROUND", diameterCm: 150, heightCm: 180 }, 40).litres, 706.858);
  // Rectangular trough 200 × 50, 20 cm deep: 200 L.
  assert.equal(tankLitresAtDepth({ type: "RECTANGULAR", lengthCm: 200, widthCm: 50, heightCm: 40 }, 20).litres, 200);
  // A 200 L drum lying down (57 cm across, 78.4 cm long) is half full at half its height.
  const drum = { type: "LYING_ROUND", diameterCm: 57, lengthCm: 78.4 };
  const full = tankLitresAtDepth(drum, 57).litres;
  close(tankLitresAtDepth(drum, 28.5).litres, full / 2, 0.01);
  close(full, 200.06, 0.1);
  // A tapered tank with equal ends is an upright round tank.
  close(tankLitresAtDepth({ type: "TAPERED_ROUND", bottomDiameterCm: 100, topDiameterCm: 100, heightCm: 100 }, 50).litres,
    tankLitresAtDepth({ type: "UPRIGHT_ROUND", diameterCm: 100, heightCm: 100 }, 50).litres);
  // Wider at the bottom: the lower half holds more than the upper half.
  const taper = { type: "TAPERED_ROUND", bottomDiameterCm: 120, topDiameterCm: 80, heightCm: 100 };
  const half = tankLitresAtDepth(taper, 50).litres, whole = tankLitresAtDepth(taper, 100).litres;
  assert.ok(half > whole / 2);
  // Calibrated with 20 L buckets: read between the marks.
  const cal = { type: "CALIBRATED", points: [[10, 20], [21, 40], [31, 60]] };
  close(tankLitresAtDepth(cal, 26).litres, 50);
  close(tankLitresAtDepth(cal, 5).litres, 10);
});

test("impossible depths and missing sizes are refused in plain words", () => {
  assert.match(tankLitresAtDepth({ type: "UPRIGHT_ROUND", diameterCm: 100, heightCm: 100 }, 140).error, /more than the tank's height/);
  assert.match(tankLitresAtDepth({ type: "UPRIGHT_ROUND", heightCm: 100 }, 10).error, /missing/);
  assert.match(tankLitresAtDepth({ type: "CALIBRATED", points: [[10, 20], [20, 40]] }, 30).error, /above the highest calibrated depth/);
  assert.match(tankLitresAtDepth(null, 10).error, /shape has not been set up/);
});

test("founts: a top-up counts only what went in, and tipped-out water is never counted as drunk", () => {
  const six = { capacityL: 5.678, count: 6 };
  const topUp = drinkerVisit({ ...six, before: "HALF", emptied: false, after: "FULL" });
  close(topUp.addedL, 17.034);
  const cleaned = drinkerVisit({ ...six, before: "QUARTER", emptied: true, after: "FULL" });
  close(cleaned.tippedL, 8.517);
  close(cleaned.addedL, 34.068);
  assert.match(drinkerVisit({ ...six, before: "FULL", emptied: false, after: "HALF" }).error, /less full now/);
  // Over a day: evening visit leaves them full; morning they are a quarter full and are cleaned and refilled.
  const evening = readingFromEntry({ name: "Founts", method: "DRINKERS", capacityL: 5.678, count: 6 }, { before: "EMPTY", emptied: false, after: "FULL" });
  const morning = readingFromEntry({ name: "Founts", method: "DRINKERS", capacityL: 5.678, count: 6 }, { before: "QUARTER", emptied: true, after: "FULL" });
  const [interval] = tankUsage([
    { at: "2026-12-07T18:00:00Z", levelL: evening.readingL, addedL: evening.addedL, otherUseL: evening.otherUseL },
    { at: "2026-12-08T06:00:00Z", levelL: morning.readingL, addedL: morning.addedL, otherUseL: morning.otherUseL },
  ]);
  // Drunk overnight = full − a quarter = 3/4 of 34.068 L; the quarter tipped out is not in it.
  close(interval.litres, 25.551);
});

test("a hand-filled tank: depth before and after a fill, so the fill never has to be remembered", () => {
  const point = { name: "Header tank", method: "TANK", shape: { type: "UPRIGHT_ROUND", diameterCm: 100, heightCm: 100 } };
  const day1 = readingFromEntry(point, { depthCm: 20, depthAfterCm: 90 });
  const day2 = readingFromEntry(point, { depthCm: 50 });
  const [interval] = tankUsage([
    { at: "2026-12-07T07:00:00Z", levelL: day1.readingL, addedL: day1.addedL, otherUseL: 0 },
    { at: "2026-12-08T07:00:00Z", levelL: day2.readingL, addedL: day2.addedL, otherUseL: 0 },
  ]);
  close(interval.litres, tankLitresAtDepth(point.shape, 90).litres - tankLitresAtDepth(point.shape, 50).litres);
  assert.match(readingFromEntry(point, { depthCm: 60, depthAfterCm: 40 }).error, /lower than before/);
});

test("a tank that refills itself: its level is refused; its inlet meter is read like any meter", () => {
  const auto = { name: "Roof tank", method: "AUTO_FILL_TANK", unit: "M3" };
  assert.match(readingFromEntry(auto, { depthCm: 80 }).error, /refills itself/);
  const a = readingFromEntry(auto, { meter: "1203.250" }), b = readingFromEntry(auto, { meter: "1203.730" });
  const [interval] = meterUsage([{ at: "2026-12-07T07:00:00Z", reading: a.readingL }, { at: "2026-12-08T07:00:00Z", reading: b.readingL }]);
  assert.equal(interval.litres, 480);
});

test("drawdown test: a rate for that window only, never a daily figure", () => {
  const shape = { type: "UPRIGHT_ROUND", diameterCm: 100, heightCm: 100 };
  const r = drawdownRate(shape, { startDepthCm: 80, endDepthCm: 78, minutes: 60 });
  close(r.litres, 15.708);
  close(r.litresPerHour, 15.708);
  assert.match(r.basis, /Not a daily figure/);
  assert.match(drawdownRate(shape, { startDepthCm: 80, endDepthCm: 78, minutes: 5 }).error, /15 minutes/);
  assert.match(drawdownRate(shape, { startDepthCm: 78, endDepthCm: 80, minutes: 60 }).error, /inlet fully closed/);
});

test("water point set-up is checked before it is saved", () => {
  assert.equal(checkWaterPoint({ name: "Founts", method: "DRINKERS", capacity: 1.5, capacityUnit: "US_GAL", count: 6 }).point.capacityL, 5.678);
  assert.match(checkWaterPoint({ name: "Tank", method: "TANK" }).error, /shape and size/);
  assert.match(checkWaterPoint({ name: "Meter", method: "METER", unit: "PINTS" }).error, /unit/);
  assert.match(checkWaterPoint({ name: "", method: "METER" }).error, /Name/);
  assert.equal(checkWaterPoint({ name: "Roof tank", method: "AUTO_FILL_TANK", unit: "M3" }).ok, true);
});

test("the water screen records by water point and keeps the plain litres form as the fallback", async () => {
  const { readFileSync } = await import("node:fs");
  const ui = readFileSync(new URL("../components/water-points.tsx", import.meta.url), "utf8");
  assert.match(ui, /waterPoint: point\.name, submissionId, entry:/);
  assert.match(ui, /Another meter or tank \(type litres\)/);
  assert.match(ui, /How full were they before you did anything\?/);
  assert.match(ui, /Did you tip the old water out to clean them\?/);
  assert.match(ui, /canManage = session\?\.role === "OWNER" \|\| session\?\.role === "MANAGER"/);
  const card = readFileSync(new URL("../components/flock-numbers.tsx", import.meta.url), "utf8");
  assert.match(card, /<WaterReading batches=\{batches\} \/>/);
  assert.match(card, /<WaterPointsSetup batches=\{batches\} \/>/);
});
