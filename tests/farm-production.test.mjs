// Owner, 4 Dec 2026: each farm sees its own operation type. A layer farm sees no broiler screens and a broiler farm no
// layer screens; a running flock is never hidden; a new farm sees both until it chooses; a new owner is asked at once.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { farmProduction, flockKind, operationFromProfile } from "../lib/farm-production.mjs";
import { visibleWorkspaces } from "../lib/nav-config.mjs";
import { visibleIntelligenceOperations } from "../lib/intelligence-operations.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const L = { productionType: "LAYER", species: "CHICKEN" };
const B = { productionType: "BROILER", species: "CHICKEN" };

test("the Farm setup choice decides, and a planned or active flock of the other kind is still shown", () => {
  assert.deepEqual(farmProduction("LAYER", []), { broilers: false, layers: true });
  assert.deepEqual(farmProduction("BROILER", [B]), { broilers: true, layers: false });
  assert.deepEqual(farmProduction("BOTH", []), { broilers: true, layers: true });
  assert.deepEqual(farmProduction("LAYER", [B]), { broilers: true, layers: true }, "a running broiler flock is never hidden");
});

test("a new farm sees both until it chooses; with no choice, its current flocks decide", () => {
  assert.deepEqual(farmProduction(null, []), { broilers: true, layers: true });
  assert.deepEqual(farmProduction("OTHER", []), { broilers: true, layers: true });
  assert.deepEqual(farmProduction(null, [L]), { broilers: false, layers: true });
  assert.equal(operationFromProfile('{"operation":"LAYER"}'), "LAYER");
  assert.equal(operationFromProfile("not json"), null);
  assert.equal(flockKind({ productionType: null, species: "BROILER_CHICKEN" }), "broilers");
});

test("the API passes it with the sign-in check, counting planned and active flocks only", () => {
  const me = read("app/api/auth/me/route.ts");
  assert.match(me, /loadFarmProduction\(user\.farmId\)/);
  assert.match(me, /dashboardCamerasHidden, production, agridata/);
  const data = read("lib/farm-production-data.ts");
  assert.match(data, /status: \{ in: \["PLANNED", "ACTIVE"\] \}/);
  assert.match(data, /farmProduction\(operationFromProfile\(profileRow\?\.value\), currentFlocks\)/);
});

test("menus follow it: no egg pages for a broiler-only farm, no broiler performance for a layer-only farm", () => {
  const hrefs = (production) => visibleWorkspaces({ role: "OWNER", production }).flatMap((w) => w.items.map(([, h]) => h));
  for (const h of ["/layers", "/layers/packing", "/layers/performance"]) {
    assert.ok(!hrefs({ broilers: true, layers: false }).includes(h), h);
    assert.ok(hrefs({ broilers: false, layers: true }).includes(h), h);
    assert.ok(hrefs(undefined).includes(h), "unknown shows everything: " + h);
  }
  const intel = (production) => visibleIntelligenceOperations({ role: "OWNER", production }).map((o) => o.key);
  assert.ok(!intel({ broilers: false, layers: true }).includes("broilers"));
  assert.ok(!intel({ broilers: true, layers: false }).includes("layers"));
});

test("the dashboard and Performance show only the farm's kinds", () => {
  const page = read("app/page.tsx");
  assert.match(page, /const LAYER_ACTIONS = new Set<string>\(\["Record eggs", "Pack eggs"\]\);/);
  assert.match(page, /actions=\{quickShown\}/);
  assert.match(page, /broilers=\{production\.broilers\} layers=\{production\.layers\}/);
  assert.match(page, /"timeline": production\.broilers \?/);
  assert.match(read("components/production-panels.tsx"), /\{broilers && <div className="card cx-prod-card">[^]*\{layers && <div className="card cx-prod-card">/);
  assert.match(read("app/performance/page.tsx"), /\{!only && <div className="segmented"/);
});

test("a new farm owner goes straight to Farm setup, where the first question is what the farm raises", () => {
  assert.match(read("components/auth-form.tsx"), /window\.location\.href=data\.user\?\.role==="OWNER"\?"\/farm-setup":"\/"/);
  assert.match(read("components/free-signup-form.tsx"), /router\.replace\("\/farm-setup"\)/);
  assert.match(read("app/farm-setup/page.tsx"), /What type of poultry do you manage\?/);
});
