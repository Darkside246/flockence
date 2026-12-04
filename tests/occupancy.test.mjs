import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { birdBalance } from "../lib/farm-engine.mjs";
import { UNASSIGNED, flockLocation, occupancyFor, penOccupancy } from "../lib/occupancy.mjs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const flock = (over) => ({ id: "f1", name: "Batch A", status: "ACTIVE", productionType: "BROILER", placementHouse: "House 1", liveBirdCount: 100, houses: [{ name: "House 1", birds: 100 }], houseWarning: null, ...over });

test("birds by house come from the flock ledger split, grouped per pen", () => {
  const occ = penOccupancy([{ name: "House 1" }, { name: "House 2" }], [
    flock({}),
    flock({ id: "f2", name: "Layers B", productionType: "LAYER", placementHouse: "House 2", liveBirdCount: 250, houses: [{ name: "house 2", birds: 200 }, { name: "House 1", birds: 50 }] }),
  ]);
  assert.deepEqual(occ.map((r) => [r.name, r.birds]), [["House 1", 150], ["House 2", 200]]);
  assert.deepEqual(occupancyFor(occ, " house 1 ").flocks.map((f) => [f.name, f.kind, f.birds]), [["Batch A", "Broiler", 100], ["Layers B", "Layer", 50]]);
});

test("the split matches the farm engine for a real move between houses", () => {
  const bal = birdBalance({ initialBirds: 100, placementHouse: "House 1", events: [
    { type: "TRANSFER_OUT", quantity: 40, date: "2026-11-02", fromHouse: "House 1" },
    { type: "TRANSFER_IN", quantity: 40, date: "2026-11-02", toHouse: "House 2" },
    { type: "MORTALITY", quantity: 5, date: "2026-11-03", house: "House 2" },
  ] });
  assert.equal(bal.ok, true);
  const occ = penOccupancy([{ name: "House 1" }, { name: "House 2" }], [flock({ liveBirdCount: bal.live, houses: bal.houses })]);
  assert.deepEqual(occ.map((r) => [r.name, r.birds]), [["House 1", 60], ["House 2", 35]]);
  assert.equal(occ.reduce((s, r) => s + r.birds, 0), bal.live, "no competing population: the houses add up to the flock");
});

test("a flock whose records do not add up is listed as not counted, never as 0", () => {
  const occ = penOccupancy([{ name: "House 1" }], [flock({ liveBirdCount: null, houses: null })]);
  const r = occupancyFor(occ, "House 1");
  assert.equal(r.complete, false);
  assert.deepEqual(r.notCounted.map((f) => f.name), ["Batch A"]);
  assert.equal(r.flocks.length, 0);
  assert.match(read("app/housing/page.tsx"), /r\.flocks\.length===0&&!r\.complete\?"Not known"/);
});

test("closed flocks are left out; empty pens stay listed; unassigned birds come last", () => {
  const occ = penOccupancy([{ name: "Pen 9" }], [
    flock({ status: "CLOSED" }),
    flock({ id: "f3", name: "No house", placementHouse: null, houses: [{ name: UNASSIGNED, birds: 30 }], liveBirdCount: 30 }),
    flock({ id: "f4", name: "Old name", placementHouse: "Shed", houses: [{ name: "Shed", birds: 10 }], liveBirdCount: 10 }),
  ]);
  assert.deepEqual(occ.map((r) => [r.name, r.saved, r.birds]), [["Pen 9", true, 0], ["Shed", false, 10], [UNASSIGNED, false, 30]]);
});

test("a head count that differs from the events is explained, not hidden", () => {
  const occ = penOccupancy([{ name: "House 1" }], [flock({ liveBirdCount: 95, houses: [{ name: "House 1", birds: 100 }] })]);
  assert.match(occupancyFor(occ, "House 1").warnings[0], /follows the recorded events \(100 birds\); the latest head count gives 95/);
});

test("where a flock is, in words", () => {
  assert.equal(flockLocation(flock({})), "House 1");
  assert.equal(flockLocation(flock({ houses: [{ name: "House 1", birds: 40 }, { name: "House 2", birds: 1200 }] })), "House 1 (40), House 2 (1,200)");
  assert.equal(flockLocation(flock({ liveBirdCount: null, houses: null })), "House 1");
  assert.equal(flockLocation(flock({ liveBirdCount: null, houses: null, placementHouse: null })), null);
});

test("the housing page reads occupancy from the flock records, and the capacity check uses it", () => {
  const page = read("app/housing/page.tsx");
  assert.match(page, /penOccupancy\(pens,flocks\)/);
  assert.match(page, /const birdsForCheck=fromRecords\?\(penOcc\?\.birds\?\?0\):n\(birds\)/);
  assert.doesNotMatch(page, /n\(birds\)>0/, "the checks use the record-based number");
  assert.match(page, /Birds to plan for \(optional\)/, "a planning number is kept apart from the measured one");
  const api = read("app/api/batches/route.ts");
  assert.match(api, /houses: counted != null && balance\.ok \? balance\.houses : null/);
  assert.match(read("app/batches/page.tsx"), /flockLocation\(/);
});
