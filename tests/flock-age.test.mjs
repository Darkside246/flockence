// Owner, 4 Dec 2026: birds are not always day-old chicks. A farmer gives a hatch date, or the date bought and the age
// then (13-week started pullets, point-of-lay hens); the hatch date is estimated from them and labelled as an estimate.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveFlockAge, ageAtPurchaseWeeks } from "../lib/flock-age.mjs";
import { layerHatch, layerPlan } from "../lib/layer-planning.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const d = (s) => new Date(s + "T00:00:00.000Z");

test("a real hatch date wins and is a record", () => {
  assert.deepEqual(resolveFlockAge({ hatchDate: d("2026-01-01"), purchaseDate: d("2026-04-01"), ageAtPurchaseWeeks: 13 }), { hatchDate: d("2026-01-01"), source: "HATCH_DATE" });
});

test("bought older: the hatch date is the date bought less the age then, marked as an estimate", () => {
  const r = resolveFlockAge({ hatchDate: null, purchaseDate: d("2026-11-01"), ageAtPurchaseWeeks: 13 });
  assert.equal(r.source, "PURCHASE_AGE_ESTIMATE");
  assert.equal(r.hatchDate.toISOString().slice(0, 10), "2026-08-02");
  assert.equal(ageAtPurchaseWeeks(r.hatchDate, d("2026-11-01")), 13, "shown back as the age when bought");
  assert.equal(resolveFlockAge({ hatchDate: null, purchaseDate: d("2026-11-01"), ageAtPurchaseWeeks: 0 }).source, "PURCHASE_AGE_ESTIMATE", "0 = day-old");
});

test("without an age the purchase date is used as before; a bad or orphaned age is refused with a reason", () => {
  assert.deepEqual(resolveFlockAge({ hatchDate: null, purchaseDate: d("2026-11-01") }), { hatchDate: null, source: "PURCHASE_DATE_ESTIMATE" });
  assert.match(resolveFlockAge({ hatchDate: null, purchaseDate: d("2026-11-01"), ageAtPurchaseWeeks: 13.5 }).error, /whole number of weeks/);
  assert.match(resolveFlockAge({ hatchDate: null, purchaseDate: d("2026-11-01"), ageAtPurchaseWeeks: 200 }).error, /0 to 150/);
  assert.match(resolveFlockAge({ hatchDate: null, purchaseDate: null, ageAtPurchaseWeeks: 13 }).error, /date the birds were bought/);
});

test("layer planning counts point-of-lay birds from their estimated hatch date, labelled estimated", () => {
  const batch = { id: "p", name: "Point of lay", hatchDate: "2026-07-05", purchaseDate: "2026-11-15", lifecycleDateSource: "PURCHASE_AGE_ESTIMATE" };
  assert.equal(layerHatch(batch).basis, "estimated");
  const plan = layerPlan({ batch, today: "2026-12-04T12:00:00Z" });
  assert.equal(plan.ageWeeks, 21, "bought at 19 weeks three weeks ago, not 3 weeks old");
  assert.equal(plan.ageBasis, "estimated");
});

test("create, edit and Farm setup all use the same rule; the edit dialog keeps an estimate an estimate", () => {
  const api = read("app/api/batches/route.ts");
  assert.equal((api.match(/resolveFlockAge\(\{ hatchDate:/g) || []).length, 2, "POST and PUT");
  assert.equal((api.match(/lifecycleDateSource: age\.source/g) || []).length, 2);
  assert.match(read("lib/farm-setup-flocks.ts"), /resolveFlockAge\(\{ hatchDate: null, purchaseDate: placementDate, ageAtPurchaseWeeks:/);
  const dialog = read("components/flock-edit-dialog.tsx");
  assert.match(dialog, /flock\.lifecycleDateSource === "PURCHASE_AGE_ESTIMATE"\s*\? \{ hatchDate: "", purchaseDate:/);
  const form = read("app/batches/page.tsx");
  assert.match(form, /How did these birds arrive\?/);
  assert.match(form, /Age when bought \(weeks\)/);
  assert.match(read("lib/lifecycle.ts"), /input\.dateSource === "PURCHASE_AGE_ESTIMATE"\) return "PURCHASE_AGE_ESTIMATE"/);
});
