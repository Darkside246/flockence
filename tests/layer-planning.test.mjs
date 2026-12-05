// Owner, 4 Dec 2026: layer flocks are planned over about two years (broilers over six weeks). Age and stage, weekly
// laying rate against the flock's own best week, planned end of lay and replacement order dates.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LAYER_PLANNING_DEFAULTS, layerPlanningSettings, invalidLayerPlanningFields, layerHatch, expectedLayerStage, weeklyHenDay, layerPlan } from "../lib/layer-planning.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const today = "2026-12-04T12:00:00Z";
const day = (n) => new Date(Date.parse(today) - n * 86_400_000);

test("defaults follow the owner: end of lay at about two years (100 weeks), lay at 18 weeks, 4 weeks to get chicks", () => {
  assert.deepEqual({ ...LAYER_PLANNING_DEFAULTS }, { endOfLayWeeks: 100, pointOfLayWeeks: 18, orderLeadWeeks: 4 });
  assert.deepEqual(layerPlanningSettings({ endOfLayWeeks: 90, pointOfLayWeeks: 19, orderLeadWeeks: 6 }), { endOfLayWeeks: 90, pointOfLayWeeks: 19, orderLeadWeeks: 6 });
  assert.deepEqual(layerPlanningSettings({ endOfLayWeeks: 9999 }), { ...LAYER_PLANNING_DEFAULTS }, "out of range falls back");
  assert.deepEqual(invalidLayerPlanningFields({ endOfLayWeeks: 90, pointOfLayWeeks: 30, orderLeadWeeks: 4 }), ["pointOfLayWeeks"]);
  assert.deepEqual(invalidLayerPlanningFields({ endOfLayWeeks: 90, pointOfLayWeeks: 18, orderLeadWeeks: 4 }), []);
});

test("age is recorded from the hatch date, estimated from the setup age, or unknown, never guessed", () => {
  assert.equal(layerHatch({ hatchDate: "2025-01-01" }).basis, "recorded");
  const est = layerHatch({ startDate: "2026-11-27", placementNotes: "Initial pen: House 2. Approximate age at setup: 20 weeks" });
  assert.equal(est.basis, "estimated");
  assert.equal(est.hatch.toISOString().slice(0, 10), "2026-07-10");
  assert.deepEqual(layerHatch({ startDate: "2026-11-27" }), { hatch: null, basis: null });
  assert.equal(layerPlan({ batch: { id: "a", name: "A", startDate: "2026-01-01" }, today }).ageWeeks, null);
});

test("stage by age uses the farm's planning ages", () => {
  assert.equal(expectedLayerStage(3).key, "chick");
  assert.equal(expectedLayerStage(10).key, "grower");
  assert.equal(expectedLayerStage(18).key, "point-of-lay");
  assert.equal(expectedLayerStage(25).key, "peak");
  assert.equal(expectedLayerStage(60).key, "laying");
  assert.equal(expectedLayerStage(100).key, "end");
  assert.equal(expectedLayerStage(85, { endOfLayWeeks: 80, pointOfLayWeeks: 18, orderLeadWeeks: 4 }).key, "end");
  assert.equal(expectedLayerStage(null), null);
});

test("weekly laying rate: eggs ÷ hen-days, a week with no collection is not recorded (null), never 0", () => {
  const weeks = weeklyHenDay([{ date: day(1), totalEggs: 360, liveHens: 400 }, { date: day(2), totalEggs: 340, liveHens: 400 }], today, 3);
  assert.equal(weeks.length, 3);
  assert.equal(weeks[2].rate, 87.5);
  assert.equal(weeks[0].rate, null);
  assert.equal(weeks[0].days, 0);
});

test("the plan flags a drop from the flock's own best week, missing records, and the replacement order time", () => {
  const cols = [];
  for (let d = 0; d < 60; d++) cols.push({ date: day(d), totalEggs: d < 7 ? 300 : 360, liveHens: 400 });
  const p = layerPlan({ batch: { id: "x", name: "L", hatchDate: "2025-03-01", layerStage: "LAYING" }, collections: cols, today });
  assert.equal(p.bestRate, 90);
  assert.equal(p.latestRate, 75);
  assert.equal(p.dropFromBest, 15);
  assert.ok(p.flags.some((f) => f.key === "drop"));
  assert.equal(p.endOfLay, "2027-01-30");
  assert.equal(p.orderChicksBy, "2026-08-29", "end of lay − 18 weeks to lay − 4 weeks to get chicks");
  assert.equal(p.orderPulletsBy, "2027-01-02");
  assert.ok(p.flags.some((f) => f.key === "order"), "past the chick order date, before end of lay");
  const quiet = layerPlan({ batch: { id: "y", name: "Q", hatchDate: "2026-01-01" }, collections: [], today });
  assert.ok(quiet.flags.some((f) => f.key === "records"), "laying age with no collections");
  const old = layerPlan({ batch: { id: "z", name: "O", hatchDate: "2024-06-01" }, collections: [], today });
  assert.ok(old.flags.some((f) => f.key === "end"));
});

test("the API reads layer flocks for anyone on the farm; only the owner or a supervisor saves the planning ages", () => {
  const api = read("app/api/planning/layers/route.ts");
  assert.match(api, /export async function GET[^]*currentUserOrResponse\(request\)/);
  assert.match(api, /export async function PUT[^]*currentUserOrRoleResponse\(request, \["OWNER", "MANAGER"\]\)/);
  assert.match(api, /status: \{ in: \["PLANNED", "ACTIVE"\] \}/);
  assert.doesNotMatch(api, /prisma\.batch\.(update|create|delete)|eggCollection\.(update|create|delete)/, "nothing on a flock or record changes");
});

test("Planning shows layer flocks to farms with layers and the broiler sections to farms with broilers", () => {
  const page = read("app/planning/page.tsx");
  assert.match(page, /\{layers&&<LayerPlanning\/>\}/);
  assert.match(page, /\{broilers&&<>/);
  const ui = read("components/layer-planning.tsx");
  assert.match(ui, /Planned end of lay <span className="ds-chip plain">Forecast<\/span>/);
  assert.match(ui, /canEdit && form \?/);
});

test("the setup age is read from where Farm setup writes it (placement notes)", () => {
  assert.match(read("lib/farm-setup-flocks.ts"), /"Approximate age at setup: " \+ flock\.approximateAgeWeeks \+ " weeks"/);
  assert.match(read("lib/farm-setup-flocks.ts"), /placementNotes: placementNotes \|\| null/);
  assert.match(read("app/api/planning/layers/route.ts"), /placementNotes: true/);
});
