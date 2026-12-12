import test from "node:test";
import assert from "node:assert/strict";
import { changedFields, combineWeights, mergeDailyCheck, mergeWeight } from "../lib/record-revision-rules.mjs";

// Inventory fix 1: a second save never silently replaces what was recorded.

test("changed fields: only what changed, bookkeeping ignored, Decimal-like values compared as text", () => {
  const dec = (v) => ({ toFixed: () => String(v), toString: () => String(v) });
  assert.deepEqual(changedFields({ a: 1, b: dec("2.5"), updatedAt: new Date(0) }, { a: 1, b: dec("2.75"), updatedAt: new Date() }), { b: ["2.5", "2.75"] });
  assert.equal(changedFields({ a: 1 }, { a: 1 }), null);
});

test("two weighings become one sample: birds added, average weighted, to the gram", () => {
  assert.deepEqual(combineWeights({ quantity: 50, avgWeightKg: 2.0 }, { quantity: 50, avgWeightKg: 2.2 }), { quantity: 100, avgWeightKg: 2.1 });
  assert.deepEqual(combineWeights({ quantity: 30, avgWeightKg: 1.5 }, { quantity: 10, avgWeightKg: 1.9 }), { quantity: 40, avgWeightKg: 1.6 });
});

test("a weight for a day that has one: a choice, then combined on Add or replaced on Edit", () => {
  const was = { quantity: 50, avgWeightKg: 2 }, now = { quantity: 50, avgWeightKg: 2.2 };
  assert.equal(mergeWeight(was, now, null).conflict, true);
  assert.deepEqual(mergeWeight(was, now, "ADD"), { value: { quantity: 100, avgWeightKg: 2.1 }, conflict: false, action: "ADD" });
  assert.deepEqual(mergeWeight(was, now, "EDIT"), { value: now, conflict: false, action: "EDIT" });
  assert.deepEqual(mergeWeight(null, now, null), { value: now, conflict: false, action: "CREATE" });
  // The same weighing again is no conflict and no change.
  assert.deepEqual(mergeWeight(was, { ...was }, null), { value: was, conflict: false, action: null });
});

test("afternoon save with blanks: nothing recorded is wiped, feed adds, notes add", () => {
  const morning = { temperatureC: "31.5", humidityPercent: "78", feedKg: "40", notes: "Morning round", pantingObserved: true, avgWeightKg: null, weightSampleQuantity: null };
  const r = mergeDailyCheck(morning, { temperatureC: null, feedKg: 25, notes: "Afternoon: two dead by the fan", pantingObserved: false }, null);
  assert.deepEqual(r.conflicts, []);
  assert.equal(r.values.temperatureC, 31.5);
  assert.equal(r.values.humidityPercent, 78);
  assert.equal(r.values.feedKg, 65);
  assert.equal(r.values.pantingObserved, true);
  assert.equal(r.values.notes, "Morning round\nAfternoon: two dead by the fan");
});

test("a different reading is refused without a choice; Add keeps the recorded one, Edit replaces it", () => {
  const was = { temperatureC: 30, litterCondition: "Dry" };
  const typed = { temperatureC: 34, litterCondition: "Wet" };
  const none = mergeDailyCheck(was, typed, null);
  assert.deepEqual(none.conflicts.map((c) => c.field), ["temperatureC", "litterCondition"]);
  const add = mergeDailyCheck(was, typed, "ADD");
  assert.equal(add.values.temperatureC, 30);
  assert.deepEqual(add.keptOut, { temperatureC: 34, litterCondition: "Wet" });
  const edit = mergeDailyCheck(was, typed, "EDIT");
  assert.equal(edit.values.temperatureC, 34);
  assert.equal(edit.values.litterCondition, "Wet");
});

test("blank still means unchanged on Edit; a field is emptied only when cleared on purpose", () => {
  const was = { temperatureC: 30, notes: "x", pantingObserved: true };
  assert.equal(mergeDailyCheck(was, {}, "EDIT").values.temperatureC, 30);
  const cleared = mergeDailyCheck(was, {}, "EDIT", { clear: ["temperatureC", "notes", "pantingObserved"] }).values;
  assert.equal(cleared.temperatureC, null);
  assert.equal(cleared.notes, null);
  assert.equal(cleared.pantingObserved, false);
  assert.equal(mergeDailyCheck(was, {}, null, { clear: ["temperatureC"] }).values.temperatureC, 30, "clear only applies to an Edit");
});

test("water from a meter reading adds to the day's water; typed water that differs is a choice", () => {
  assert.equal(mergeDailyCheck({ waterLiters: 120 }, { waterLiters: 80, waterFromMeter: true }, null).values.waterLiters, 200);
  assert.equal(mergeDailyCheck({ waterLiters: 120 }, { waterLiters: 80 }, null).conflicts[0].field, "waterLiters");
});

test("a weighing on a day that has one is a choice; Add combines it", () => {
  const was = { avgWeightKg: "2.000", weightSampleQuantity: 50 };
  assert.equal(mergeDailyCheck(was, { avgWeightKg: 2.2, weightSampleQuantity: 50 }, null).conflicts[0].field, "avgWeightKg");
  const add = mergeDailyCheck(was, { avgWeightKg: 2.2, weightSampleQuantity: 50 }, "ADD").values;
  assert.equal(add.avgWeightKg, 2.1);
  assert.equal(add.weightSampleQuantity, 100);
});
