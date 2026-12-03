// Layer period indicators (Phase 3b, KI-05): hand-worked examples for each function moved out of the layer
// performance route.
import test from "node:test";
import assert from "node:assert/strict";
import { eggMassPerHenDay, henHousedPer100, perDozenSaleable } from "../lib/layer-metrics.mjs";
import { stockingDensity } from "../lib/housing-metrics.mjs";

test("henHousedPer100: eggs to date per 100 hens first placed (as the page has always shown it)", () => {
  assert.equal(henHousedPer100(25_000, 1000), 2500);
  assert.equal(henHousedPer100(0, 1000), 0);
  assert.equal(henHousedPer100(100, 0), null, "no hens placed: not known");
  assert.equal(henHousedPer100(-1, 1000), null);
});

test("eggMassPerHenDay: weighted by eggs, divided by hen-days; blank if any day lacks a weight", () => {
  // Day 1: 900 eggs × 60 g by 1000 hens; day 2: 950 eggs × 62 g by 990 hens.
  const days = [{ totalEggs: 900, averageEggWeightG: 60, liveHens: 1000 }, { totalEggs: 950, averageEggWeightG: 62, liveHens: 990 }];
  assert.equal(eggMassPerHenDay(days), (900 * 60 + 950 * 62) / 1990);
  assert.equal(eggMassPerHenDay([{ totalEggs: 900, averageEggWeightG: null, liveHens: 1000 }]), null);
  assert.equal(eggMassPerHenDay([...days, { totalEggs: 10, averageEggWeightG: null, liveHens: 1000 }]), null);
  assert.equal(eggMassPerHenDay([]), null);
  assert.equal(eggMassPerHenDay([{ totalEggs: 0, averageEggWeightG: 60, liveHens: 0 }]), null);
});

test("perDozenSaleable: feed kg or cost per dozen saleable eggs", () => {
  assert.equal(perDozenSaleable(110, 920), 110 / (920 / 12));
  assert.equal(perDozenSaleable(1200, 120), 120, "1,200 minor units over 10 dozen");
  assert.equal(perDozenSaleable(110, 0), null, "no saleable eggs: not known");
  assert.equal(perDozenSaleable(0, 120), 0);
});

test("stockingDensity: biomass ÷ usable area; unknown is null, never 0", () => {
  assert.equal(stockingDensity({ liveBirds: 1000, avgWeightKg: 2.5, areaM2: 100 }), 25);
  assert.equal(stockingDensity({ liveBirds: 1000, avgWeightKg: 2.5, areaM2: 0 }), null);
  assert.equal(stockingDensity({ liveBirds: 1000, avgWeightKg: null, areaM2: 100 }), null);
  assert.equal(stockingDensity({ liveBirds: 0, avgWeightKg: 2.5, areaM2: 100 }), null);
});
