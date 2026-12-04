// Owner decision D-15 (KI-17): Flockence is for the Caribbean first. Broilers in open-sided houses get heat-stress
// guidance after brooding instead of the Ross whole-house target they cannot reach; controlled houses keep the target.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { extraWaterPercent, heatStressGuidance, usesHeatStressGuidance, OPEN_SIDED_BROODING_ENDS_DAY } from "../lib/heat-stress.mjs";
import { STOCKING_CEILING_KG_M2 } from "../lib/pen-layout-rules.mjs";

test("open-sided houses switch to heat-stress guidance when brooding ends; controlled houses never do", () => {
  assert.equal(OPEN_SIDED_BROODING_ENDS_DAY, 12, "Ross 2025 p. 16: open-sided houses go whole-house by 10-12 days");
  assert.equal(usesHeatStressGuidance({ housingMode: "OPEN_SIDED_HOT", ageDays: 11 }), false, "chicks still get the brooding target");
  assert.equal(usesHeatStressGuidance({ housingMode: "OPEN_SIDED_HOT", ageDays: 12 }), true);
  assert.equal(usesHeatStressGuidance({ housingMode: "OPEN_SIDED_GOOD", ageDays: 30 }), true);
  assert.equal(usesHeatStressGuidance({ housingMode: "CONTROLLED", ageDays: 30 }), false);
  assert.equal(usesHeatStressGuidance({ housingMode: "OPEN_SIDED_HOT", ageDays: null }), false);
  assert.equal(heatStressGuidance({ housingMode: "CONTROLLED", ageDays: 30 }), null);
});

test("water: about 6.5 % more for each °C above 21 °C (Ross 2025 p. 56); unknown temperature stays unknown", () => {
  assert.equal(extraWaterPercent(31), 65);
  assert.equal(extraWaterPercent(21), 0);
  assert.equal(extraWaterPercent(18), 0);
  assert.equal(extraWaterPercent(null), null);
  assert.equal(extraWaterPercent(""), null);
});

test("recorded panting or wing-spreading means act now, and says why", () => {
  const g = heatStressGuidance({ housingMode: "OPEN_SIDED_HOT", ageDays: 28, tempC: 31, rh: 80, panting: true, checkedRecently: true });
  assert.equal(g.level, "ACT");
  assert.match(g.reasons[0], /Panting recorded at the latest daily check/);
  assert.equal(g.extraWaterPercent, 65);
  const wings = heatStressGuidance({ housingMode: "OPEN_SIDED_HOT", ageDays: 28, wingSpreading: true, checkedRecently: true });
  assert.match(wings.reasons[0], /^Wing-spreading recorded/);
});

test("a house at or over the farm's heat line is a watch; no signs and no check is 'check the birds', never 'fine'", () => {
  assert.equal(heatStressGuidance({ housingMode: "OPEN_SIDED_HOT", ageDays: 20, tempC: 33, checkedRecently: true }).level, "WATCH");
  assert.equal(heatStressGuidance({ housingMode: "OPEN_SIDED_HOT", ageDays: 20, tempC: 29, checkedRecently: true }).level, "OK");
  const none = heatStressGuidance({ housingMode: "OPEN_SIDED_HOT", ageDays: 20 });
  assert.equal(none.level, "UNKNOWN");
  assert.match(none.reasons[0], /Look for panting and wing-spreading/);
});

test("stocking above the hot-climate maximum for the house type comes first in the actions (Ross 2025 p. 98)", () => {
  assert.deepEqual({ ...STOCKING_CEILING_KG_M2 }, { CONTROLLED: 30, OPEN_SIDED_GOOD: 25, OPEN_SIDED_HOT: 18 });
  const g = heatStressGuidance({ housingMode: "OPEN_SIDED_HOT", ageDays: 30, densityKgM2: 22.4, checkedRecently: true });
  assert.equal(g.level, "ACT");
  assert.match(g.actions[0].text, /18 kg\/m²/);
  assert.equal(g.actions[0].page, "p. 98");
  assert.equal(heatStressGuidance({ housingMode: "OPEN_SIDED_GOOD", ageDays: 30, densityKgM2: 22.4, checkedRecently: true }).level, "OK", "22.4 is under the 25 kg/m² maximum for a ventilated open-sided house");
});

test("birds above 3 kg in a hot open-sided house: watch, and an earlier harvest is suggested (Ross 2025 p. 98)", () => {
  const g = heatStressGuidance({ housingMode: "OPEN_SIDED_HOT", ageDays: 40, liveWeightKg: 3.2, checkedRecently: true });
  assert.equal(g.level, "WATCH");
  assert.ok(g.actions.some((a) => /earlier harvest/.test(a.text) && a.page === "p. 98"));
});

test("every action names the Ross 2025 page it comes from", () => {
  const g = heatStressGuidance({ housingMode: "OPEN_SIDED_HOT", ageDays: 30, densityKgM2: 30, liveWeightKg: 3.5 });
  for (const a of g.actions) assert.match(a.source, /^Ross Broiler Management Handbook 2025, pp?\. \d+/, a.text);
});

test("the flock page shows the guidance, and the house target is not shown when the guidance applies", () => {
  const insights = readFileSync(new URL("../lib/flock-insights.ts", import.meta.url), "utf8");
  assert.match(insights, /!heatMode \? broilerTargetTemp\(age\)/);
  const page = readFileSync(new URL("../components/flock-numbers.tsx", import.meta.url), "utf8");
  assert.match(page, /<HeatGuidancePanel g=\{data\.heatGuidance\} \/>/);
});
