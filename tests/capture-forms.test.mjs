import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CAPTURE_FORMS, captureForm, checkCaptureValues, formsForFarm, LOSS_KINDS, DISPOSAL_METHODS, FEED_UNITS } from "../lib/capture-forms.mjs";

const context = {
  flocks: [{ id: "flock1", label: "Broilers - House A" }, { id: "flock2", label: "Layers - House B" }],
  feeds: [{ id: "feed1", label: "Starter" }],
  measures: [{ id: "scoop1", label: "Scoop" }],
  today: "2026-12-08",
};
const mortality = captureForm("mortality", 1);
const feed = captureForm("feed-usage", 1);

test("the published forms are the two slice-1 forms, each with a version", () => {
  assert.deepEqual(CAPTURE_FORMS.map((f) => `${f.id}.v${f.version}`), ["mortality.v1", "feed-usage.v1"]);
  assert.equal(captureForm("mortality", 2), null);
  assert.equal(captureForm("nothing"), null);
});

test("the form choices match the app routes they stand for", () => {
  const mortalityRoute = readFileSync(new URL("../app/api/mortality/route.ts", import.meta.url), "utf8");
  assert.match(mortalityRoute, new RegExp(`LOSS_KINDS = \\[${LOSS_KINDS.map((k) => `"${k}"`).join(", ")}\\]`));
  assert.match(mortalityRoute, new RegExp(`DISPOSAL_METHODS = \\[${DISPOSAL_METHODS.map((k) => `"${k}"`).join(", ")}\\]`));
  const feedEntry = readFileSync(new URL("../lib/feed-entry.ts", import.meta.url), "utf8");
  assert.match(feedEntry, new RegExp(`FEED_UNITS = \\[${FEED_UNITS.map((k) => `"${k}"`).join(", ")}\\]`));
});

test("farm choices are filled in by friendly name, never just an id", () => {
  const forms = formsForFarm(context);
  const flockField = forms[0].fields.find((f) => f.key === "batchId");
  assert.deepEqual(flockField.options, [{ value: "flock1", label: "Broilers - House A" }, { value: "flock2", label: "Layers - House B" }]);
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
