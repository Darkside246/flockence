// One egg collection per flock per day. A second save must say whether it ADDS eggs to the day or EDITS the day's
// figures; nothing is overwritten silently (egg form, Quick log, Record activity and WhatsApp capture alike).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { addEggCollections, validateEggCollectionInput } from "../lib/poultry-metrics.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const route = read("app/api/egg-collections/route.ts");

const morning = {
  totalEggs: 180, saleableEggs: 170, dirtyEggs: 6, crackedEggs: 4, floorEggs: 0, rejectedEggs: 0,
  brokenEggs: 0, householdEggs: 0, hatchingEggs: 0, averageEggWeightG: "61.50", notes: "Round 1",
  grades: [{ grade: "LARGE", quantity: 100 }, { grade: "MEDIUM", quantity: 70 }, { grade: "UNGRADED", quantity: 0 }],
};
const afternoonInput = {
  liveHens: 320, totalEggs: 120, saleableEggs: 116, dirtyEggs: 0, crackedEggs: 2, floorEggs: 2, rejectedEggs: 0,
  notes: "Round 2", grades: [{ grade: "UNGRADED", quantity: 116 }],
};

test("adding a round sums every count, keeps the size split and still adds up", () => {
  const afternoon = validateEggCollectionInput(afternoonInput);
  assert.equal(afternoon.valid, true);
  const day = addEggCollections(morning, afternoon.value);
  assert.equal(day.totalEggs, 300);
  assert.equal(day.saleableEggs, 286);
  assert.equal(day.crackedEggs, 6);
  assert.equal(day.floorEggs, 2);
  const byGrade = Object.fromEntries(day.grades.map((g) => [g.grade, g.quantity]));
  assert.equal(byGrade.LARGE, 100);
  assert.equal(byGrade.MEDIUM, 70);
  assert.equal(byGrade.UNGRADED, 116);
  assert.equal(day.averageEggWeightG, 61.5, "the weight is kept when the new round has none");
  assert.equal(day.notes, "Round 1 | Round 2");
  const check = validateEggCollectionInput({ ...day, liveHens: 320 });
  assert.equal(check.valid, true, check.errors?.join(" "));
});

test("an added round that was sized lands in its own sizes", () => {
  const sized = validateEggCollectionInput({ ...afternoonInput, grades: [{ grade: "LARGE", quantity: 60 }, { grade: "UNGRADED", quantity: 56 }] });
  const day = addEggCollections(morning, sized.value);
  const byGrade = Object.fromEntries(day.grades.map((g) => [g.grade, g.quantity]));
  assert.equal(byGrade.LARGE, 160);
  assert.equal(byGrade.UNGRADED, 56);
});

test("the route never overwrites a day silently", () => {
  assert.match(route, /if \(existing && !mode\) throw new CollectionExistsError\(existing\)/);
  assert.match(route, /code: "EGG_COLLECTION_EXISTS", existing: collectionSummary/);
  // An edit needs the version the person saw; a newer change is refused, not overwritten.
  assert.match(route, /mode === "EDIT" && !expectedUpdatedAt/);
  assert.match(route, /existing\.updatedAt\.toISOString\(\) !== expectedUpdatedAt/);
  // Offline entries keep their own rule: an existing day is a conflict to review online.
  assert.match(route, /if \(syncId && existing\) throw new Error\("OFFLINE_EGG_CONFLICT/);
  assert.match(route, /if \(syncId && mode\)/);
});

test("adding is worked out under the flock lock and cannot be applied twice", () => {
  assert.match(route, /mode === "ADD" && !submissionId/);
  const lock = route.indexOf("await lockFlockOperations(tx, [batchId]);");
  const receipt = route.indexOf("const receipt = await tx.setting.findUnique({ where: { farmId_key: { farmId: currentFarmId(), key: addReceiptKey } } });");
  const add = route.indexOf("addEggCollections(existing, entered)");
  assert.ok(receipt > 0 && lock > receipt && add > lock, "receipt checked, then the flock locked, then the day re-read and added");
  assert.match(route, /tx\.setting\.create\(\{ data: \{ farmId: currentFarmId\(\), key: addReceiptKey, value: collection\.id \} \}\)/);
});

test("the figures before an addition or edit are kept with who changed them", () => {
  assert.match(route, /action: mode === "ADD" \? "EGG_COLLECTION_ADDED_TO" : "EGG_COLLECTION_EDITED"/);
  assert.match(route, /beforeJson: JSON\.stringify\(collectionSummary\(existing\)\)/);
});

test("the egg form and Quick log send their choice and never a silent replace", () => {
  const page = read("app/layers/page.tsx");
  assert.match(page, /\.\.\.\(mode === "ADD" \? \{ mode, submissionId: addKey \} : \{\}\)/);
  assert.match(page, /\.\.\.\(mode === "EDIT" \? \{ mode, expectedUpdatedAt: selectedCollection\?\.updatedAt \} : \{\}\)/);
  assert.match(page, /conflict\?\.code === "EGG_COLLECTION_EXISTS"/);
  assert.match(page, /keepTyped\.current = true/, "the farmer's typed numbers survive a conflict");
  const quick = read("components/quick-log.tsx");
  assert.match(quick, /\.\.\.\(e\.eggMode === "ADD" \? \{ mode: "ADD", submissionId \} : \{\}\)/);
  assert.match(quick, /export function entryAfterError/);
  assert.match(read("components/record-activity.tsx"), /entryAfterError\(c\.entry, err\)/);
});
