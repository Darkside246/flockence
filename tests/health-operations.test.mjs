// Directive §44, Health & biosecurity workspace: the existing health and Farm Vision pages under one sub-navigation,
// and withdrawal checks per flock from the same rule the harvest and egg routes use.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HEALTH_OPERATIONS, healthTabForHash, currentHealthOperation, firstClearDay, withdrawalChecks } from "../lib/health-operations.mjs";
import { isCollectionDateWithinWithdrawal } from "../lib/poultry-metrics.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("the §44 operations are all there, each on a page or tab that already exists", () => {
  assert.deepEqual(HEALTH_OPERATIONS.map((op) => op.label), [
    "Health overview & cases", "New health problem", "Treatments", "Tests", "Withdrawal checks", "Farm Vision", "Vision reports",
  ]);
  const health = read("app/health/page.tsx");
  for (const op of HEALTH_OPERATIONS) {
    read("app" + op.path + "/page.tsx");
    const hash = op.href.split("#")[1];
    if (hash) assert.ok(healthTabForHash(hash), op.href);
  }
  for (const tab of ["overview", "new", "treatments", "tests"]) assert.match(health, new RegExp(`tab==="${tab}"`), tab + " has its content");
  assert.match(health, /<WithdrawalChecks id="withdrawal"/);
});

test("links open the right tab; withdrawal checks open the overview", () => {
  assert.equal(healthTabForHash("#tests"), "tests");
  assert.equal(healthTabForHash("withdrawal"), "overview");
  assert.equal(healthTabForHash("#cases"), null);
  assert.equal(healthTabForHash(undefined), null);
  assert.equal(currentHealthOperation("/health", "treatments"), "treatments");
  assert.equal(currentHealthOperation("/vision/reports"), "reports");
  assert.equal(currentHealthOperation("/health/tests"), null, "the test form is not the Tests tab");
});

test("'clears on' is the first day the existing withdrawal rule stops blocking", () => {
  const started = "2026-11-01T00:00:00.000Z";
  for (const clearsAt of ["2026-11-20T00:00:00.000Z", "2026-11-20T09:30:00.000Z", "2026-11-20T23:59:59.000Z"]) {
    const clear = firstClearDay(clearsAt);
    const before = new Date(Date.parse(clear + "T00:00:00Z") - 86_400_000).toISOString().slice(0, 10);
    assert.equal(isCollectionDateWithinWithdrawal(started, clearsAt, before + "T00:00:00.000Z"), true, `${clearsAt}: ${before} blocked`);
    assert.equal(isCollectionDateWithinWithdrawal(started, clearsAt, clear + "T00:00:00.000Z"), false, `${clearsAt}: ${clear} clear`);
  }
  assert.equal(firstClearDay("2026-11-20T00:00:00.000Z"), "2026-11-20");
  assert.equal(firstClearDay("2026-11-20T09:30:00.000Z"), "2026-11-21");
  assert.equal(firstClearDay(null), null);
  assert.equal(firstClearDay("not a date"), null);
});

test("withdrawal checks: one row per flock, held until its last treatment clears; no clearance date is listed first", () => {
  const rows = withdrawalChecks([
    { treatmentId: "t1", batchId: "a", batchName: "Flock A", productName: "Amoxicillin", clearsAt: "2026-12-10T00:00:00.000Z" },
    { treatmentId: "t2", batchId: "a", batchName: "Flock A", productName: "Tylosin", clearsAt: "2026-12-14T00:00:00.000Z" },
    { treatmentId: "t3", batchId: "b", batchName: "Flock B", productName: "Vitamins", clearsAt: null },
    { treatmentId: "t4", batchId: null, batchName: null, productName: "Water treatment", clearsAt: "2026-12-04T00:00:00.000Z" },
  ], "2026-12-04");
  assert.deepEqual(rows.map((r) => r.name), ["Flock B", "Flock A", "Farm-wide"]);
  assert.equal(rows[0].openEnded, true);
  assert.equal(rows[0].clearsOn, null);
  assert.equal(rows[1].clearsOn, "2026-12-14");
  assert.equal(rows[1].daysLeft, 10);
  assert.deepEqual(rows[1].treatments.map((t) => [t.productName, t.clearsOn, t.daysLeft]), [["Amoxicillin", "2026-12-10", 6], ["Tylosin", "2026-12-14", 10]]);
  assert.equal(rows[2].daysLeft, 0);
  assert.deepEqual(withdrawalChecks({ nope: 1 }, "2026-12-04"), []);
});

test("the server uses one withdrawal rule for a flock and for the whole farm, and the API exposes it read-only", () => {
  const lib = read("lib/withdrawal.ts");
  assert.equal((lib.match(/function withdrawalWhere\(/g) || []).length, 1);
  assert.match(lib, /where: \{ \.\.\.withdrawalWhere\(effectiveDate\), batchId \}/);
  assert.match(lib, /where: withdrawalWhere\(effectiveDate\),/);
  assert.match(lib, /\{ status: "ACTIVE" as const, withdrawalClearsAt: null \},\r?\n\s+\{ withdrawalClearsAt: \{ gt: dayStart \} \},/);
  const route = read("app/api/health/treatments/route.ts");
  assert.match(route, /searchParams\.get\("withdrawal"\) === "current"/);
  assert.match(route, /getFarmWithdrawalBlockers\(new Date\(today \+ "T00:00:00\.000Z"\)\)/);
});

test("every health and Farm Vision page shows the sub-navigation", () => {
  for (const page of ["app/health/page.tsx", "app/health/treatments/page.tsx", "app/health/tests/page.tsx", "app/vision/page.tsx", "app/vision/reports/page.tsx"]) {
    assert.match(read(page), /<HealthOpsNav( tab=\{tab\})?\/>/, page);
  }
});

test("Health shows one navigation: the §44 menu switches the tabs, the older tab bar is gone (owner, 4 Dec 2026)", () => {
  const page = read("app/health/page.tsx");
  assert.match(page, /<HealthOpsNav tab=\{tab\}\/>/);
  assert.doesNotMatch(page, /role="tablist" aria-label="Flock health"/);
  for (const t of ["overview", "new", "treatments", "tests"]) assert.equal(healthTabForHash(t), t, "the menu link #" + t + " opens its tab");
});
