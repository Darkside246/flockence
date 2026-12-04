// Directive §43, Production workspace: broiler operations named in the §43 groups on Farm operations, and each
// flock's harvests summarised from the slaughter records that already exist.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BROILER_OPERATIONS, opsTabForHash, broilerHarvestHistory } from "../lib/broiler-operations.mjs";

const page = readFileSync(new URL("../app/operations/page.tsx", import.meta.url), "utf8");
const tabs = ["round", "records", "harvest", "byproducts", "transport"];

test("the §43 broiler operations are all there, each opening a Farm operations tab that exists", () => {
  assert.deepEqual(BROILER_OPERATIONS.map((op) => op.label), [
    "Growth", "Harvesting & slaughter records", "Processing & outputs", "Food safety", "Production history", "By-products", "Transport",
  ]);
  for (const op of BROILER_OPERATIONS) {
    assert.ok(tabs.includes(op.tab), op.key);
    assert.equal(opsTabForHash(op.href, tabs), op.tab, op.href);
    assert.match(page, new RegExp(`\\["${op.tab}",`), "tab exists on the page: " + op.tab);
    const anchor = op.href.slice(1);
    if (anchor !== op.tab) assert.match(page, new RegExp(`id="${anchor}"`), "section anchor on the page: " + anchor);
  }
});

test("a link opens its tab, or the tab its section is on; anything else is ignored", () => {
  assert.equal(opsTabForHash("#harvest", tabs), "harvest");
  assert.equal(opsTabForHash("harvest-history", tabs), "harvest");
  assert.equal(opsTabForHash("#records-growth", tabs), "records");
  assert.equal(opsTabForHash("#harvesting", tabs), null, "a prefix without the dash is not a section");
  assert.equal(opsTabForHash("#elsewhere", tabs), null);
  assert.equal(opsTabForHash("", tabs), null);
  assert.equal(opsTabForHash(undefined, tabs), null);
});

test("history adds up each flock's harvests, newest flock first", () => {
  const rows = broilerHarvestHistory([
    { batchId: "a", batch: { name: "Flock A" }, date: "2026-11-10T00:00:00.000Z", sentQuantity: 500, slaughtered: 490, condemned: 6, deadOnArrival: 3, rejected: 1, liveWeightKg: "1250.5", dressedWeightKg: "900" },
    { batchId: "b", batch: { name: "Flock B" }, date: "2026-11-20T00:00:00.000Z", sentQuantity: 200, slaughtered: 200, liveWeightKg: 520 },
    { batchId: "a", batch: { name: "Flock A" }, date: "2026-11-12T00:00:00.000Z", sentQuantity: 300, slaughtered: 298, condemned: 2, liveWeightKg: 760.25, dressedWeightKg: null },
  ]);
  assert.deepEqual(rows.map((r) => r.batchId), ["b", "a"]);
  const a = rows[1];
  assert.deepEqual(
    { harvests: a.harvests, firstDate: a.firstDate, lastDate: a.lastDate, sent: a.sent, slaughtered: a.slaughtered, condemned: a.condemned, deadOnArrival: a.deadOnArrival, rejected: a.rejected },
    { harvests: 2, firstDate: "2026-11-10", lastDate: "2026-11-12", sent: 800, slaughtered: 788, condemned: 8, deadOnArrival: 3, rejected: 1 },
  );
  assert.equal(a.liveKg, 2010.75);
  assert.equal(a.liveKgMissing, 0);
  assert.equal(a.dressedKg, 900);
  assert.equal(a.dressedKgMissing, 1, "a harvest without a dressed weight is counted, not estimated");
  assert.equal(a.unreconciled, 0);
  assert.equal(rows[0].dressedKgMissing, 1);
});

test("a harvest whose birds do not add up is flagged, and bad input never throws", () => {
  const [row] = broilerHarvestHistory([{ batchId: "c", date: "2026-11-01", sentQuantity: 100, slaughtered: 90, condemned: 5 }]);
  assert.equal(row.unreconciled, 1);
  assert.equal(row.batchName, "Flock");
  assert.deepEqual(broilerHarvestHistory({ error: "not a list" }), []);
  assert.deepEqual(broilerHarvestHistory([null, { date: "2026-11-01" }]), []);
});

test("Farm operations shows the broiler sub-navigation and history, and its forms are unchanged", () => {
  assert.match(page, /<BroilerOpsNav tab=\{tab\}\/>/);
  assert.match(page, /<BroilerHistory id="harvest-history" events=\{slaughterEvents\}\/>/);
  assert.match(page, /<SlaughterForm batches=\{broilerBatches\}/);
  assert.match(page, /<ProcessingPack batches=\{broilerBatches\} slaughterEvents=\{slaughterEvents\}\/>/);
  assert.match(page, /<FoodSafetyChecklist\/>/);
  assert.match(page, /opsTabForHash\(h,opsTabs\.map/);
});
