// Flockence 2.0 formula registry: every entry is complete and points at a real implementation, and the directive's
// acceptance arithmetic (§62, §64, §65, §66, §71, §74) holds on the existing pure engine functions.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { FORMULAS, FORMULA_IDS, formulaById, formulasWithDuplicates } from "../lib/formula-registry.mjs";
import { livabilityPercent, weightUniformity } from "../lib/flock-math.mjs";
import { birdBalance, classifyEggs, feedBalance, feedToKg, henDayProduction, feedConversion, feedCoverage, perBirdDay } from "../lib/farm-engine.mjs";
import { buildEggPackingPlan } from "../lib/poultry-metrics.mjs";
import { epef } from "../lib/economics-rules.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REQUIRED = ["id", "version", "name", "purpose", "inputs", "output", "categories", "breeds", "ages", "stages", "systems", "period", "inclusion", "source", "assumptions", "validRange", "missingData", "precision", "validation", "tests", "duplicates"];

test("every registry entry carries the fields the directive requires", () => {
  for (const f of FORMULAS) {
    for (const key of REQUIRED) assert.ok(f[key] !== undefined && f[key] !== "", `${f.id} lacks ${key}`);
    assert.match(f.id, /^[a-z]+\.[a-z_]+$/, `${f.id} id format`);
    assert.ok(Number.isInteger(f.version) && f.version >= 1, `${f.id} version`);
    assert.ok(f.inputs.length > 0 && f.inputs.every((i) => i.name && i.unit && i.source), `${f.id} inputs need name, unit and source`);
    assert.ok(f.categories.length > 0 && f.categories.every((c) => c === "BROILER" || c === "LAYER"), `${f.id} categories`);
  }
  assert.equal(new Set(FORMULA_IDS).size, FORMULA_IDS.length, "ids are unique");
  assert.equal(formulaById("flock.livability")?.export, "livabilityPercent");
  assert.equal(formulaById("no.such_metric"), null);
});

test("every registered implementation exists, and every inline one says where it lives", async () => {
  for (const f of FORMULAS) {
    if (f.module === null) {
      assert.ok(f.location && f.consolidate, `${f.id} is inline: needs location and a consolidation note`);
      assert.ok(fs.existsSync(path.join(root, f.location.split(" ")[0])), `${f.id} location file exists`);
      continue;
    }
    const mod = await import(pathToFileURL(path.join(root, f.module)).href);
    assert.equal(typeof mod[f.export], "function", `${f.id}: ${f.module} exports ${f.export}`);
  }
});

test("every test file a formula cites exists and mentions the formula", () => {
  for (const f of FORMULAS) for (const t of f.tests) {
    const file = path.join(root, t);
    assert.ok(fs.existsSync(file), `${f.id} cites missing ${t}`);
    if (f.export) assert.ok(fs.readFileSync(file, "utf8").includes(f.export), `${t} does not exercise ${f.export} (${f.id})`);
  }
});

test("listed duplicates name a real file", () => {
  for (const f of formulasWithDuplicates()) for (const d of f.duplicates) {
    assert.ok(fs.existsSync(path.join(root, d.location.split(" ")[0])), `${f.id} duplicate ${d.location}`);
  }
});

// ---- Directive acceptance arithmetic on the authoritative pure functions ------------------------------------

test("§64 mortality: 1,000 placed, one death → 999 live, no second count needed", () => {
  const b = birdBalance({ initialBirds: 1000, events: [{ type: "MORTALITY", quantity: 1, date: "2026-12-01" }] });
  assert.equal(b.ok, true);
  assert.equal(b.live, 999);
  assert.equal(b.mortality, 1);
});

test("§65 transfer: 100 birds between houses keeps the flock total and books no mortality", () => {
  const b = birdBalance({
    initialBirds: 1000, placementHouse: "House A",
    events: [{ type: "TRANSFER_OUT", quantity: 100, date: "2026-12-01", fromHouse: "House A" }, { type: "TRANSFER_IN", quantity: 100, date: "2026-12-01", toHouse: "House B" }],
  });
  assert.equal(b.live, 1000);
  assert.equal(b.mortality, 0);
  assert.deepEqual(Object.fromEntries(b.houses.map((h) => [h.name, h.birds])), { "House A": 900, "House B": 100 });
});

test("§62 feed: four 50 kg bags → 200 kg; 100 kg out → 100 kg in store; a bag without its weight is refused", () => {
  const bought = feedToKg(4, "BAG", { bagKg: 50 });
  assert.deepEqual([bought.ok, bought.kg], [true, 200]);
  assert.equal(feedToKg(4, "BAG").ok, false, "no 50 kg default");
  const f = feedBalance({ receivedKg: [bought.kg], issues: [{ issuedKg: 100, leftoverKg: 0 }] });
  assert.equal(f.storeClosingKg, 100);
  assert.equal(f.consumedKg, 100);
});

test("§16/§66 eggs: 950 collected, 30 rejected → 920 saleable; packing 900 leaves 20 loose and creates no eggs", () => {
  const c = classifyEggs({ collected: 950, cracked: 30 });
  assert.equal(c.saleable, 920);
  const plan = buildEggPackingPlan(30, 30, [{ inventoryItemId: "lot-1", availableEggs: 920, collectionDate: "2026-12-01" }]);
  assert.equal(plan.valid, true);
  assert.equal(plan.totalEggs, 900);
  assert.equal(c.saleable - plan.totalEggs, 20);
  assert.equal(buildEggPackingPlan(30, 31, [{ inventoryItemId: "lot-1", availableEggs: 920, collectionDate: "2026-12-01" }]).valid, false, "cannot pack eggs that do not exist");
});

test("§71 insufficient data: unavailable, never zero", () => {
  assert.equal(henDayProduction(100, 0).ok, false);
  assert.equal(feedConversion({ feedKg: 100 }).status, "MISSING");
  assert.equal(feedCoverage({ storeKg: 100, dailyUseKg: 0 }).status, "MISSING");
  assert.equal(perBirdDay(10, 0), null);
  assert.equal(livabilityPercent({ joined: 0, losses: 0 }), null);
  assert.equal(livabilityPercent({ joined: 100, losses: null }), null);
  assert.equal(weightUniformity([2.1]).status, "MISSING");
  assert.equal(weightUniformity([2.1, 0]).status, "UNVERIFIED");
  assert.equal(epef({ livabilityPercent: 95, liveWeightKg: 2.4, ageDays: 0, fcr: 1.6 }), null);
});

test("§74 reference examples worked by hand", () => {
  // Livability: 1,000 joined, 30 lost → 97 %.
  assert.equal(livabilityPercent({ joined: 1000, losses: 30 }), 97);
  // 1 lost of 3 → 66.666…% rounded once to 66.67.
  assert.equal(livabilityPercent({ joined: 3, losses: 1 }), 66.67);
  // Hen-day: 920 eggs over 1,000 hen-days → 92 %.
  assert.equal(henDayProduction(920, 1000).percent, 92);
  // EPEF: 95 % × 2.4 kg ÷ (35 d × 1.6) × 100 = 407.14… → 407.
  assert.equal(epef({ livabilityPercent: 95, liveWeightKg: 2.4, ageDays: 35, fcr: 1.6 }), 407);
  // CV: weights 1.8, 2.0, 2.2 kg → mean 2.0, sample SD 0.2, CV 10 %; all three within ±10 % of the mean.
  const u = weightUniformity([1.8, 2.0, 2.2]);
  assert.deepEqual([u.meanKg, u.sdKg, u.cvPercent, u.uniformityPercent], [2, 0.2, 10, 100]);
  // 2.4 kg is 20 % above a 2.0 kg mean, so 3 of 4 inside the band.
  assert.equal(weightUniformity([1.9, 2.0, 2.1, 2.4]).uniformityPercent, 75);
});
