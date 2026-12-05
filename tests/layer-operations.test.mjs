// Directive §43, Production workspace: layer operations grouped across the existing egg pages, and loose and packed
// egg stock read from the records that already exist.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LAYER_OPERATIONS, currentLayerOperation, eggStockSummary } from "../lib/layer-operations.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("the §43 layer operations are all there, each on a page that already exists", () => {
  assert.deepEqual(LAYER_OPERATIONS.map((op) => op.label), [
    "Egg collection & grading", "Egg packing", "Loose & packed stock", "Collection history", "Production indicators",
  ]);
  for (const op of LAYER_OPERATIONS) {
    assert.ok(op.href.startsWith(op.path), op.key);
    read("app" + op.path + "/page.tsx");
  }
  assert.equal(currentLayerOperation("/layers"), "collection");
  assert.equal(currentLayerOperation("/layers/packing"), "packing");
  assert.equal(currentLayerOperation("/layers/performance"), "indicators");
  assert.equal(currentLayerOperation("/batches"), null);
});

test("loose stock adds up the graded lots by grade, in grade order", () => {
  const s = eggStockSummary([
    { grade: "LARGE", availableEggs: 120 }, { grade: "SMALL", availableEggs: 30 },
    { grade: "LARGE", availableEggs: 60 }, { grade: "MEDIUM", availableEggs: 0 },
  ]);
  assert.deepEqual(s.loose, [{ grade: "SMALL", eggs: 30, lots: 1 }, { grade: "LARGE", eggs: 180, lots: 2 }]);
  assert.equal(s.looseEggs, 210);
});

test("packed stock is grouped by grade and carton size, and eggs are cartons times size", () => {
  const s = eggStockSummary([], [
    { grade: "LARGE", packSize: 30, cartons: 4 }, { grade: "LARGE", packSize: 12, cartons: 10 },
    { grade: "LARGE", packSize: 30, cartons: 2 }, { grade: "JUMBO", packSize: 6, cartons: 5 },
  ]);
  assert.deepEqual(s.packed, [
    { grade: "LARGE", packSize: 12, cartons: 10, eggs: 120, lots: 1 },
    { grade: "LARGE", packSize: 30, cartons: 6, eggs: 180, lots: 2 },
    { grade: "JUMBO", packSize: 6, cartons: 5, eggs: 30, lots: 1 },
  ]);
  assert.equal(s.packedCartons, 21);
  assert.equal(s.packedEggs, 330);
});

test("empty, unknown or broken rows are left out rather than guessed", () => {
  const s = eggStockSummary(
    [{ grade: "LARGE", availableEggs: -5 }, { grade: "HUGE", availableEggs: 10 }, { grade: "SMALL", availableEggs: "x" }],
    [{ grade: "LARGE", packSize: 0, cartons: 3 }, { grade: "LARGE", packSize: 12, cartons: 0 }, { grade: "NOPE", packSize: 12, cartons: 1 }],
  );
  assert.deepEqual(s, { loose: [], looseEggs: 0, packed: [], packedCartons: 0, packedEggs: 0 });
  assert.deepEqual(eggStockSummary(), { loose: [], looseEggs: 0, packed: [], packedCartons: 0, packedEggs: 0 });
});

test("the egg pages share the sub-navigation, and the stock view reads, never writes", () => {
  for (const page of ["app/layers/page.tsx", "app/layers/packing/page.tsx"]) {
    assert.match(read(page), /<LayerOpsNav\/>/, page);
  }
  // Layer performance lives under Intelligence & reports in the main menu, so it shows that one sub-navigation only
  // (owner, 4 Dec 2026). The egg pages still link to it as "Production indicators", and its header links back.
  const performance = read("app/layers/performance/page.tsx");
  assert.doesNotMatch(performance, /<LayerOpsNav\/>/);
  assert.match(performance, /<IntelligenceNav \/>/);
  assert.match(performance, /href="\/layers">Daily egg round<\/a>/);
  assert.ok(LAYER_OPERATIONS.some((op) => op.href === "/layers/performance"), "the egg menu still links to it");
  const eggs = read("app/layers/page.tsx");
  assert.match(eggs, /id="collection"/);
  assert.match(eggs, /id="history"/);
  const packing = read("app/layers/packing/page.tsx");
  assert.match(packing, /id="egg-stock"/);
  assert.match(packing, /eggStockSummary\(lots, packedLots\)/);
  const route = read("app/api/egg-packs/route.ts");
  assert.match(route, /packedLots \}\);/);
  assert.match(route, /outputInventoryItem: \{ is: \{ status: "AVAILABLE", quantity: \{ gt: 0 \}, product: \{ farmId: currentFarmId\(\) \} \} \}/, "farm-scoped carton lots on hand");
});
