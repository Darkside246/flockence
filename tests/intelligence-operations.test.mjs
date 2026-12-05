// Directive §47, Intelligence & reports workspace: the existing analysis pages under one sub-navigation, with farm data
// still limited to owners and supervisors, forecasts marked apart from actual records, and nothing new calculated.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { INTELLIGENCE_OPERATIONS, FARM_DATA_ROLES, visibleIntelligenceOperations, performanceViewForHash, currentIntelligenceOperation } from "../lib/intelligence-operations.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const page = (path) => read("app" + path + "/page.tsx");

test("every §47 operation points at a page and a section that exist", () => {
  const farmDataTabs = page("/farm-data").match(/const tabs = (\[.*\]) as const;/)[1];
  for (const op of INTELLIGENCE_OPERATIONS) {
    const [path, hash] = op.href.split("#");
    const source = page(path);
    if (!hash) continue;
    if (path === "/farm-data") assert.match(farmDataTabs, new RegExp(`\\["${hash}",`), op.href);
    else if (path === "/performance") assert.equal(performanceViewForHash(hash), hash, op.href);
    else assert.match(source, new RegExp(`id="${hash}"`), op.href);
  }
  assert.match(page("/performance"), /id="production"/);
});

test("all six pages named in §47 carry the sub-navigation", () => {
  for (const path of ["/performance", "/layers/performance", "/planning", "/trace", "/reports", "/farm-data"]) {
    assert.match(page(path), /<IntelligenceNav ?\/>/, path);
    assert.ok(INTELLIGENCE_OPERATIONS.some((op) => op.href.split("#")[0] === path), path + " is in the list");
  }
});

test("farm data links stay with owners and supervisors, and sharing also needs agridata", () => {
  const keys = (s) => visibleIntelligenceOperations(s).map((op) => op.key);
  assert.deepEqual(FARM_DATA_ROLES, ["OWNER", "MANAGER"]);
  assert.match(page("/farm-data"), /const allowed = session\?\.role === "OWNER" \|\| session\?\.role === "MANAGER";/, "the page rule the list mirrors");
  for (const role of ["WORKER", "READ_ONLY", undefined]) {
    assert.ok(!keys({ role, agridata: true }).some((k) => ["quality", "census", "sharing"].includes(k)), String(role));
  }
  assert.ok(keys({ role: "MANAGER" }).includes("quality"));
  assert.ok(!keys({ role: "OWNER" }).includes("sharing"));
  assert.ok(keys({ role: "OWNER", agridata: true }).includes("sharing"));
  assert.equal(keys(null).length, INTELLIGENCE_OPERATIONS.filter((op) => !op.access).length);
});

test("the production view follows the hash, and the nav marks where the person is", () => {
  assert.equal(performanceViewForHash("#layers"), "layers");
  assert.equal(performanceViewForHash("#broilers"), "broilers");
  assert.equal(performanceViewForHash(""), "broilers");
  assert.equal(performanceViewForHash(undefined), "broilers");
  assert.equal(currentIntelligenceOperation("/planning", "#forecasts"), "forecasts");
  assert.equal(currentIntelligenceOperation("/planning", ""), "planning");
  assert.equal(currentIntelligenceOperation("/reports", "#exports"), "exports");
  assert.equal(currentIntelligenceOperation("/layers/performance", ""), "layers");
  assert.equal(currentIntelligenceOperation("/finances", "#overview"), null);
});

test("planning marks its forecasts apart from what was recorded", () => {
  const planning = page("/planning");
  assert.match(planning, /id="forecasts"/);
  assert.equal((planning.match(/<span className="ds-chip plain">Forecast<\/span><\/th>/g) || []).length, 2, "both projected columns");
  assert.match(planning, /an actual slaughter record always replaces them/);
});

test("what §47 must preserve is still there: selectors, window, trace lookup and exports", () => {
  assert.match(page("/performance"), /aria-label="Production system"/);
  assert.match(page("/layers/performance"), /Up to 90 days\./);
  const trace = page("/trace");
  assert.match(trace, /placeholder="Paste a trace code"/);
  assert.match(trace, /format=csv/);
  const reports = page("/reports");
  for (const type of ["batches", "sales", "inventory", "temperatures", "farm"]) assert.match(reports, new RegExp(`/api/export\\?type=${type}"`), type);
  const lib = read("lib/intelligence-operations.mjs");
  assert.doesNotMatch(lib, /fetch\(|prisma/, "the nav reads nothing and calculates nothing");
});

test("Farm data shows one navigation: the §47 menu opens its panels, the repeated tab bar is gone (owner, 4 Dec 2026)", () => {
  const farm = readFileSync(new URL("../app/farm-data/page.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(farm, /role="tablist"/);
  for (const t of ["quality", "census", "sharing"]) assert.match(farm, new RegExp(`<div role="region" id="panel-${t}" aria-label=\\{label\\("${t}"\\)\\}`));
  assert.match(farm, /window\.addEventListener\("hashchange", pick\)/, "menu links still open the right panel");
});
