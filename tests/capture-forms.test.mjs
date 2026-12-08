import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CAPTURE_FORMS, addEggsToDay, captureForm, checkCaptureValues, formsForFarm, saleableEggs, LOSS_KINDS, DISPOSAL_METHODS, FEED_UNITS, WATER_KINDS, EGG_OTHER_KINDS } from "../lib/capture-forms.mjs";
import { validateEggCollectionInput } from "../lib/poultry-metrics.mjs";

const context = {
  flocks: [{ id: "flock1", label: "Broilers - House A" }, { id: "flock2", label: "Layers - House B", layer: true }],
  feeds: [{ id: "feed1", label: "Starter" }],
  measures: [{ id: "scoop1", label: "Scoop" }],
  waterSources: [{ source: "Main meter", kind: "METER" }, { source: "Roof tank", kind: "TANK" }],
  today: "2026-12-08",
  now: "2026-12-08T15:00:00.000Z",
};
const mortality = captureForm("mortality", 1);
const feed = captureForm("feed-usage", 1);
const eggs = captureForm("egg-collection", 1);
const water = captureForm("water-reading", 1);

test("the published forms are the slice-1 forms, each with a version", () => {
  assert.deepEqual(CAPTURE_FORMS.map((f) => `${f.id}.v${f.version}`), ["mortality.v1", "feed-usage.v1", "egg-collection.v1", "water-reading.v1"]);
  assert.equal(captureForm("mortality", 2), null);
  assert.equal(captureForm("nothing"), null);
});

test("the form choices match the app routes they stand for", () => {
  const mortalityRoute = readFileSync(new URL("../app/api/mortality/route.ts", import.meta.url), "utf8");
  assert.match(mortalityRoute, new RegExp(`LOSS_KINDS = \\[${LOSS_KINDS.map((k) => `"${k}"`).join(", ")}\\]`));
  assert.match(mortalityRoute, new RegExp(`DISPOSAL_METHODS = \\[${DISPOSAL_METHODS.map((k) => `"${k}"`).join(", ")}\\]`));
  const feedEntry = readFileSync(new URL("../lib/feed-entry.ts", import.meta.url), "utf8");
  assert.match(feedEntry, new RegExp(`FEED_UNITS = \\[${FEED_UNITS.map((k) => `"${k}"`).join(", ")}\\]`));
  const waterRoute = readFileSync(new URL("../app/api/water-readings/route.ts", import.meta.url), "utf8");
  assert.deepEqual([...WATER_KINDS].sort(), ["METER", "TANK"]);
  assert.match(waterRoute, /input\.kind === "TANK" \? "TANK" : "METER"/);
  assert.match(waterRoute, /slice\(0, 80\)/);
  const metrics = readFileSync(new URL("../lib/poultry-metrics.mjs", import.meta.url), "utf8");
  const names = (re) => JSON.parse("[" + metrics.match(re)[1] + "]");
  const outcome = names(/const OUTCOME_FIELDS = Object\.freeze\(\[([^\]]+)\]\)/);
  const extra = names(/const EXTRA_OUTCOME_FIELDS = Object\.freeze\(\[([^\]]+)\]\)/);
  assert.deepEqual([...EGG_OTHER_KINDS.map(([k]) => k)].sort(), [...outcome.filter((k) => k !== "saleableEggs"), ...extra].sort(), "every egg kind but saleable is asked");
});

test("farm choices are filled in by friendly name, never just an id", () => {
  const forms = formsForFarm(context);
  const flockField = forms[0].fields.find((f) => f.key === "batchId");
  assert.deepEqual(flockField.options, [{ value: "flock1", label: "Broilers - House A", layer: false }, { value: "flock2", label: "Layers - House B", layer: true }]);
  const eggForm = forms.find((f) => f.id === "egg-collection");
  assert.deepEqual(eggForm.fields.find((f) => f.key === "batchId").options, [{ value: "flock2", label: "Layers - House B" }]);
  const waterForm = forms.find((f) => f.id === "water-reading");
  assert.deepEqual(waterForm.fields.find((f) => f.key === "source").options.map((o) => o.value), ["Main meter", "Roof tank"]);
  assert.equal(forms[0].fields.find((f) => f.key === "quantity").options, undefined);
});

test("a complete loss passes; the cause is never assumed and the kind defaults to died", () => {
  const r = checkCaptureValues(mortality, { batchId: "flock1", date: "2026-12-08", quantity: "3" }, context);
  assert.equal(r.complete, true);
  assert.deepEqual(r.values, { batchId: "flock1", date: "2026-12-08", quantity: 3, kind: "DIED" });
  assert.equal(r.values.reason, undefined);
});

test("required answers are listed as missing; optional ones may be skipped", () => {
  const r = checkCaptureValues(mortality, { batchId: "flock1" }, context);
  assert.deepEqual(r.missing, ["date", "quantity"]);
  assert.equal(r.complete, false);
});

test("bad answers are explained, not guessed", () => {
  const r = checkCaptureValues(mortality, { batchId: "other-farm", date: "2026-12-09", quantity: "2.5", kind: "sleeping", surprise: 1 }, context);
  assert.equal(r.errors.batchId, "That is not one of this farm's choices.");
  assert.equal(r.errors.date, "That day has not happened yet.");
  assert.equal(r.errors.quantity, "Give a whole number.");
  assert.match(r.errors.kind, /^Choose one of: died, culled, missing\.$/);
  assert.equal(r.errors.surprise, "This form has no such question.");
  assert.equal(checkCaptureValues(mortality, { batchId: "flock1", date: "2026-02-30", quantity: 0 }, context).errors.date, "Give the date as a real day (YYYY-MM-DD).");
  assert.equal(checkCaptureValues(mortality, { batchId: "flock1", date: "2026-12-01", quantity: 0 }, context).errors.quantity, "Give a number of 1 or more.");
});

test("feed: a measure is required only when the unit is a measure", () => {
  const kg = checkCaptureValues(feed, { batchId: "flock1", date: "2026-12-08", amount: "12.5", unit: "kg" }, context);
  assert.equal(kg.complete, true);
  assert.deepEqual(kg.values, { batchId: "flock1", date: "2026-12-08", amount: 12.5, unit: "KG" });
  const measure = checkCaptureValues(feed, { batchId: "flock1", date: "2026-12-08", amount: 3, unit: "MEASURE" }, context);
  assert.deepEqual(measure.missing, ["measureId"]);
  const withMeasure = checkCaptureValues(feed, { batchId: "flock1", date: "2026-12-08", amount: 3, unit: "MEASURE", measureId: "scoop1" }, context);
  assert.equal(withMeasure.complete, true);
});

test("feed: zero, negative and absurd amounts are refused", () => {
  assert.equal(checkCaptureValues(feed, { batchId: "flock1", date: "2026-12-08", amount: 0, unit: "KG" }, context).errors.amount, "Give a number above zero.");
  assert.equal(checkCaptureValues(feed, { batchId: "flock1", date: "2026-12-08", amount: "-2", unit: "KG" }, context).errors.amount, "Give a number.");
  assert.equal(checkCaptureValues(feed, { batchId: "flock1", date: "2026-12-08", amount: 200000, unit: "KG" }, context).errors.amount, "That number is too large. Check it.");
});

test("text answers are trimmed and kept to the app's length limits", () => {
  const r = checkCaptureValues(mortality, { batchId: "flock1", date: "2026-12-08", quantity: 1, reason: "  heat  ", notes: "x".repeat(1001) }, context);
  assert.equal(r.values.reason, "heat");
  assert.equal(r.errors.notes, "Keep it to 1000 characters.");
});

test("the capture routes are signed, off by default and on every plan", () => {
  const helper = readFileSync(new URL("../lib/oriya-capture.ts", import.meta.url), "utf8");
  assert.match(helper, /process\.env\.ORIYA_CAPTURE === "on"/);
  assert.match(helper, /verifyOriyaSignature\(/);
  assert.match(helper, /claimOriyaRequestId\(/);
  assert.match(helper, /runAsFarm\(/);
  assert.doesNotMatch(helper, /premiumFeatureResponse\(/);
  for (const name of ["forms", "check"]) {
    const route = readFileSync(new URL(`../app/api/integrations/oriya/capture/${name}/route.ts`, import.meta.url), "utf8");
    assert.match(route, /signedCapture\(/);
    assert.match(route, /actorMayRecord\(/);
    assert.doesNotMatch(route, /\.(create|createMany|update|upsert|delete|deleteMany)\(/, `${name} must not write`);
  }
});

test("eggs: only layer flocks, skipped kinds count as none, saleable is the remainder", () => {
  assert.equal(checkCaptureValues(eggs, { batchId: "flock1", date: "2026-12-08", totalEggs: 10 }, context).errors.batchId, "That flock is not a layer flock.");
  const r = checkCaptureValues(eggs, { batchId: "flock2", date: "2026-12-08", totalEggs: "300", crackedEggs: 4, dirtyEggs: "6" }, context);
  assert.equal(r.complete, true);
  assert.equal(r.values.floorEggs, 0);
  assert.equal(r.values.hatchingEggs, 0);
  assert.equal(saleableEggs(r.values), 290);
  assert.equal(saleableEggs({ ...r.values, rejectedEggs: 400 }), null);
  assert.deepEqual(checkCaptureValues(eggs, { batchId: "flock2" }, context).missing, ["date", "totalEggs"]);
});

test("eggs: what capture would save passes the app's own egg check", () => {
  const r = checkCaptureValues(eggs, { batchId: "flock2", date: "2026-12-08", totalEggs: 300, crackedEggs: 4, householdEggs: 6 }, context);
  const saleable = saleableEggs(r.values);
  const app = validateEggCollectionInput({ ...r.values, liveHens: 320, saleableEggs: saleable, grades: [{ grade: "UNGRADED", quantity: saleable }] });
  assert.equal(app.valid, true, app.errors?.join(" "));
  assert.equal(app.value.saleableEggs, 290);
});

test("water: tank top-ups only for tanks, a known name is matched, the time needs its zone", () => {
  const meter = checkCaptureValues(water, { source: "main METER", kind: "meter", readingL: "12500", addedL: 50 }, context);
  assert.equal(meter.values.source, "Main meter");
  assert.equal(meter.errors.addedL, "This question does not apply to that answer.");
  const tank = checkCaptureValues(water, { source: "New tank", kind: "TANK", readingL: 800, addedL: 200, readAt: "2026-12-08T07:30-04:00" }, context);
  assert.equal(tank.complete, true);
  assert.equal(tank.values.source, "New tank");
  assert.equal(tank.values.readAt, "2026-12-08T11:30:00.000Z");
  assert.match(checkCaptureValues(water, { source: "Roof tank", kind: "TANK", readingL: 1, readAt: "2026-12-08 07:30" }, context).errors.readAt, /time zone/);
  assert.equal(checkCaptureValues(water, { source: "Roof tank", kind: "TANK", readingL: 1, readAt: "2026-12-09T07:30Z" }, context).errors.readAt, "That time has not happened yet.");
  assert.deepEqual(checkCaptureValues(water, { readingL: 5 }, context).missing, ["source", "kind"]);
});

test("the check route warns that a second egg collection replaces the first", () => {
  const route = readFileSync(new URL("../app/api/integrations/oriya/capture/check/route.ts", import.meta.url), "utf8");
  assert.match(route, /Saving REPLACES/);
  assert.match(route, /ledgerHensOnDate\(/);
  assert.match(route, /validateEggCollectionInput\(/);
  assert.match(route, /isCollectionDateWithinWithdrawal\(/);
});

test("eggs: adding a later collection sums every count and keeps the size split", () => {
  const morning = { totalEggs: 180, saleableEggs: 170, crackedEggs: 4, dirtyEggs: 6, grades: [{ grade: "LARGE", quantity: 100 }, { grade: "MEDIUM", quantity: 70 }] };
  const afternoon = checkCaptureValues(eggs, { batchId: "flock2", date: "2026-12-08", totalEggs: 120, crackedEggs: 2, mode: "add" }, context).values;
  assert.equal(afternoon.mode, "ADD");
  const day = addEggsToDay(morning, afternoon);
  assert.equal(day.totalEggs, 300);
  assert.equal(day.saleableEggs, 288);
  assert.equal(day.crackedEggs, 6);
  assert.equal(day.dirtyEggs, 6);
  assert.deepEqual(day.grades, [{ grade: "LARGE", quantity: 100 }, { grade: "MEDIUM", quantity: 70 }, { grade: "UNGRADED", quantity: 118 }]);
  const app = validateEggCollectionInput({ ...day, liveHens: 320 });
  assert.equal(app.valid, true, app.errors?.join(" "));
  assert.equal(addEggsToDay(morning, { totalEggs: 5, rejectedEggs: 9 }), null);
});

test("the check route asks add-or-replace with the numbers and never guesses", () => {
  const route = readFileSync(new URL("../app/api/integrations/oriya/capture/check/route.ts", import.meta.url), "utf8");
  assert.match(route, /checked\.missing\.push\("mode"\)/);
  assert.match(route, /addEggsToDay\(existing, v\)/);
  assert.match(route, /day total \$\{existing\.totalEggs \+ n\}/);
  assert.equal(eggs.fields.find((f) => f.key === "mode").default, undefined, "no default: the farmer chooses");
});
