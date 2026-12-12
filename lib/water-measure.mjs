// Water measurement for any drinker set-up (owner request, 8 December 2026). Every set-up comes down to one sum over a
// known time: water in − water left − other known use. Gravity or pressure changes how fast a nipple runs, not how much
// left the tank, so the same sums work on every farm. Everything is stored in litres; what the worker reads (meter
// figure, depth on a stick, founts filled) is converted here and kept beside the litres.
//
// Real-world limits, kept on purpose:
// - A tank with a float valve (refills itself) keeps its level: its depth says nothing about use. It is measured by a
//   meter on the pipe in or out, or by a timed drawdown test (inlet closed), which gives a rate for that hour only.
// - A nipple line with no meter and no header tank cannot be measured; it is shown as not measured, never estimated
//   as if it were.

export const WATER_METHODS = Object.freeze(["METER", "TANK", "AUTO_FILL_TANK", "DRINKERS", "BUCKETS"]);
export const TANK_SHAPES = Object.freeze(["UPRIGHT_ROUND", "RECTANGULAR", "LYING_ROUND", "TAPERED_ROUND", "CALIBRATED"]);

/** Litres in one of each unit a meter or drinker label may use. US and imperial gallons differ by about 20 %. */
export const LITRES_PER = Object.freeze({ L: 1, M3: 1000, US_GAL: 3.785411784, IMP_GAL: 4.54609, FT3: 28.316846592 });
export const WATER_UNITS = Object.freeze(Object.keys(LITRES_PER));

const num = (v) => (v === "" || v == null ? NaN : Number(v));
const ok = (v) => Number.isFinite(v);
const round3 = (v) => Math.round(v * 1000) / 1000;

/** A figure in a meter or label unit, in litres (3 decimals), or null when it is not a number or the unit is unknown. */
export function toLitres(value, unit = "L") {
  const v = num(value);
  const per = LITRES_PER[unit];
  return ok(v) && v >= 0 && per ? round3(v * per) : null;
}

/**
 * Litres in a tank from the depth of water, by the tank's shape (all lengths in cm; 1 litre = 1,000 cm³).
 * Returns { ok, litres, capacityL } or { ok: false, error } with a sentence the worker can act on.
 */
export function tankLitresAtDepth(shape, depthCm) {
  const h = num(depthCm);
  if (!shape || !TANK_SHAPES.includes(shape.type)) return { ok: false, error: "This tank's shape has not been set up." };
  if (!ok(h) || h < 0) return { ok: false, error: "Give the depth of water in centimetres." };
  const d = (k) => num(shape[k]);
  const fail = (what) => ({ ok: false, error: `The tank's ${what} is missing from its set-up.` });
  let litres, capacityL, height;
  switch (shape.type) {
    case "UPRIGHT_ROUND": {
      const r = d("diameterCm") / 2; height = d("heightCm");
      if (!(r > 0) || !(height > 0)) return fail("diameter or height");
      litres = (Math.PI * r * r * Math.min(h, height)) / 1000;
      capacityL = (Math.PI * r * r * height) / 1000;
      break;
    }
    case "RECTANGULAR": {
      const l = d("lengthCm"), w = d("widthCm"); height = d("heightCm");
      if (!(l > 0) || !(w > 0) || !(height > 0)) return fail("length, width or height");
      litres = (l * w * Math.min(h, height)) / 1000;
      capacityL = (l * w * height) / 1000;
      break;
    }
    case "LYING_ROUND": {
      // A drum or tank on its side: the wet part of a circle, times the length.
      const r = d("diameterCm") / 2, l = d("lengthCm"); height = 2 * r;
      if (!(r > 0) || !(l > 0)) return fail("diameter or length");
      const y = Math.min(h, height);
      const segment = r * r * Math.acos((r - y) / r) - (r - y) * Math.sqrt(Math.max(0, 2 * r * y - y * y));
      litres = (segment * l) / 1000;
      capacityL = (Math.PI * r * r * l) / 1000;
      break;
    }
    case "TAPERED_ROUND": {
      // Wider (or narrower) at the bottom: the radius changes evenly with height (a cone section).
      const rb = d("bottomDiameterCm") / 2, rt = d("topDiameterCm") / 2; height = d("heightCm");
      if (!(rb > 0) || !(rt > 0) || !(height > 0)) return fail("bottom diameter, top diameter or height");
      const frustum = (y) => { const ry = rb + (rt - rb) * (y / height); return (Math.PI * y * (rb * rb + rb * ry + ry * ry)) / 3; };
      litres = frustum(Math.min(h, height)) / 1000;
      capacityL = frustum(height) / 1000;
      break;
    }
    case "CALIBRATED": {
      // Filled with known buckets and the depth noted after each: the most accurate (it includes dents and fittings).
      const points = Array.isArray(shape.points) ? shape.points.map(([a, b]) => [num(a), num(b)]).filter(([a, b]) => ok(a) && ok(b) && a >= 0 && b >= 0).sort((p, q) => p[0] - q[0]) : [];
      if (points.length < 2) return fail("calibration (at least two depths with their litres)");
      height = points.at(-1)[0];
      capacityL = points.at(-1)[1];
      if (h > height) return { ok: false, error: `That depth is above the highest calibrated depth (${height} cm). Calibrate the tank higher or check the reading.` };
      const all = points[0][0] > 0 ? [[0, 0], ...points] : points;
      let i = 1; while (i < all.length - 1 && all[i][0] < h) i++;
      const [d0, l0] = all[i - 1], [d1, l1] = all[i];
      litres = d1 === d0 ? l1 : l0 + ((h - d0) / (d1 - d0)) * (l1 - l0);
      break;
    }
  }
  if (h > height + 0.5) return { ok: false, error: `That depth is more than the tank's height (${height} cm). Check the reading.` };
  return { ok: true, litres: round3(litres), capacityL: round3(capacityL) };
}

/**
 * Founts or bell drinkers, read at every visit (each fill is a visit): how full they were BEFORE anything was done,
 * whether the old water was tipped out to clean them, and how full they are AFTER. Water added is worked out
 * (after − what stayed in), so a top-up of a half-full fount counts as half a fount, and tipped-out water is never
 * counted as drunk. Stored as a tank reading: level = after, added = water put in, other use = water tipped out, so
 * use between visits = level after last visit + added − level after this visit − tipped out = after(last) − before(now).
 */
export const FULLNESS = Object.freeze({ EMPTY: 0, QUARTER: 0.25, HALF: 0.5, THREE_QUARTERS: 0.75, FULL: 1 });
export function drinkerVisit({ capacityL, count, before, emptied, after }) {
  const cap = num(capacityL), n = num(count);
  if (!(cap > 0) || !(Number.isInteger(n) && n >= 1)) return { ok: false, error: "This drinker's size or number has not been set up." };
  const b = FULLNESS[before], a = FULLNESS[after];
  if (b === undefined) return { ok: false, error: "Say how full the drinkers were before you filled or cleaned them." };
  if (a === undefined) return { ok: false, error: "Say how full the drinkers are now." };
  const total = cap * n;
  const beforeL = b * total, tippedL = emptied === true ? beforeL : 0, afterL = a * total;
  const addedL = afterL - (beforeL - tippedL);
  if (addedL < -1e-9) return { ok: false, error: "They are less full now than before, without being emptied. Check the answers." };
  return { ok: true, beforeL: round3(beforeL), tippedL: round3(tippedL), afterL: round3(afterL), addedL: round3(Math.max(0, addedL)), capacityL: round3(total) };
}

/**
 * Timed drawdown test on a tank that refills itself: inlet closed, depth noted at the start and the end. Gives litres
 * per hour for THAT window only. Birds drink unevenly (most in daylight, peaks after lights-on and before dark), so it
 * is never multiplied into a daily figure here.
 */
export function drawdownRate(shape, { startDepthCm, endDepthCm, minutes }) {
  const m = num(minutes);
  if (!(m >= 15) || m > 360) return { ok: false, error: "Run the test for 15 minutes to 6 hours with the inlet closed." };
  const a = tankLitresAtDepth(shape, startDepthCm), b = tankLitresAtDepth(shape, endDepthCm);
  if (!a.ok) return a;
  if (!b.ok) return b;
  const used = a.litres - b.litres;
  if (used < 0) return { ok: false, error: "The tank rose during the test. Was the inlet fully closed?" };
  return { ok: true, litres: round3(used), litresPerHour: round3((used * 60) / m), minutes: m, basis: "Inlet closed; the drop over this window only. Not a daily figure." };
}

/**
 * Turns what a worker reads at a water point into the stored reading: METER and TANK readings in litres, the raw entry
 * kept for the record. A tank that refills itself is refused for level readings, with what to do instead.
 * point: { name, method, unit?, shape?, capacityL?, count?, bucketL? }; entry: what was read.
 */
export function readingFromEntry(point, entry) {
  if (!point || !WATER_METHODS.includes(point.method)) return { ok: false, error: "This water point has not been set up." };
  switch (point.method) {
    case "METER": {
      const litres = toLitres(entry.meter, point.unit ?? "L");
      if (litres == null) return { ok: false, error: `Give the number on the meter${point.unit && point.unit !== "L" ? ` (in ${unitWords(point.unit)})` : ""}.` };
      return { ok: true, kind: "METER", readingL: litres, addedL: null, otherUseL: null, raw: `meter ${entry.meter} ${unitWords(point.unit ?? "L")}` };
    }
    case "TANK": {
      // One visit: the depth before anything is done and, if the tank was filled, the depth after. Use between visits
      // is the level after the last visit less the level before this one, so a fill never has to be remembered later.
      const before = tankLitresAtDepth(point.shape, entry.depthCm);
      if (!before.ok) return before;
      const filled = entry.depthAfterCm != null && entry.depthAfterCm !== "";
      const after = filled ? tankLitresAtDepth(point.shape, entry.depthAfterCm) : before;
      if (!after.ok) return after;
      if (after.litres < before.litres) return { ok: false, error: "The depth after filling is lower than before. Check the two readings." };
      return { ok: true, kind: "TANK", readingL: after.litres, addedL: round3(after.litres - before.litres), otherUseL: 0, raw: `depth ${entry.depthCm} cm${filled ? `, filled to ${entry.depthAfterCm} cm` : ""}` };
    }
    case "AUTO_FILL_TANK": {
      // With a meter on the pipe into the tank, what flows in replaces what was drunk: read it like any meter.
      if (entry.meter != null && entry.meter !== "") return readingFromEntry({ ...point, method: "METER" }, entry);
      return { ok: false, error: "This tank refills itself, so its level does not show how much was used. Read the meter on the pipe into the tank (or fit one), or run a timed test with the inlet closed." };
    }
    case "DRINKERS": {
      const d = drinkerVisit({ capacityL: point.capacityL, count: point.count, before: entry.before, emptied: entry.emptied, after: entry.after });
      if (!d.ok) return d;
      const words = (f) => String(f).toLowerCase().replace("_", " ");
      return { ok: true, kind: "TANK", readingL: d.afterL, addedL: d.addedL, otherUseL: d.tippedL, raw: `before ${words(entry.before)}${entry.emptied ? ", emptied" : ""}, after ${words(entry.after)}` };
    }
    case "BUCKETS": {
      const size = num(point.bucketL), n = num(entry.buckets);
      if (!(size > 0)) return { ok: false, error: "This bucket's size has not been set up." };
      if (!(Number.isInteger(n) && n >= 0)) return { ok: false, error: "Give the number of buckets as a whole number." };
      // Buckets poured into a trough that is emptied each day: what was poured is what was used that day.
      return { ok: true, kind: "TANK", readingL: 0, addedL: round3(n * size), otherUseL: 0, raw: `${n} buckets of ${size} L` };
    }
  }
  return { ok: false, error: "This water point has not been set up." };
}

function unitWords(unit) {
  return { L: "litres", M3: "cubic metres", US_GAL: "US gallons", IMP_GAL: "imperial gallons", FT3: "cubic feet" }[unit] ?? unit;
}

/** Checks a water point set-up before it is saved. Returns { ok, point } with clean values, or { ok: false, error }. */
export function checkWaterPoint(input) {
  const name = typeof input?.name === "string" ? input.name.trim().slice(0, 80) : "";
  if (!name) return { ok: false, error: "Name the water point, for example House 1 meter." };
  const method = input?.method;
  if (!WATER_METHODS.includes(method)) return { ok: false, error: "Choose how this water point is read." };
  const point = { name, method };
  const batchIds = Array.isArray(input.batchIds) ? input.batchIds.filter((b) => typeof b === "string" && b).slice(0, 20) : [];
  if (batchIds.length) point.batchIds = batchIds;
  if (method === "METER" || method === "AUTO_FILL_TANK") {
    const unit = input.unit ?? "L";
    if (!WATER_UNITS.includes(unit)) return { ok: false, error: "Choose the unit the meter shows." };
    point.unit = unit;
  }
  if (method === "TANK" || method === "AUTO_FILL_TANK") {
    if (input.shape) {
      const test = tankLitresAtDepth(input.shape, 0);
      if (!test.ok) return test;
      point.shape = input.shape;
    } else if (method === "TANK") return { ok: false, error: "Set the tank's shape and size, or calibrate it with buckets." };
  }
  if (method === "DRINKERS") {
    const unit = input.capacityUnit ?? "L";
    const cap = toLitres(input.capacity, unit);
    if (!(cap > 0) || cap > 500) return { ok: false, error: "Give one drinker's size (for example 1.5 US gallons)." };
    const count = num(input.count);
    if (!(Number.isInteger(count) && count >= 1 && count <= 500)) return { ok: false, error: "Give how many of these drinkers there are." };
    point.capacityL = cap;
    point.count = count;
  }
  if (method === "BUCKETS") {
    const size = toLitres(input.bucket, input.bucketUnit ?? "L");
    if (!(size > 0) || size > 200) return { ok: false, error: "Give the bucket's size." };
    point.bucketL = size;
  }
  return { ok: true, point };
}
