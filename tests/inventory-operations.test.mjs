// Directive §45, Inventory & supplies workspace: the existing inventory, supplier and movement pages under one
// sub-navigation, and current stock by product from the inventory records the page already loads.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { INVENTORY_OPERATIONS, visibleInventoryOperations, currentInventoryOperation, stockByProduct } from "../lib/inventory-operations.mjs";
import { visibleWorkspaces } from "../lib/nav-config.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("every §45 operation points at a page and section that exist", () => {
  for (const op of INVENTORY_OPERATIONS) {
    const page = read("app" + op.path + "/page.tsx");
    const hash = op.href.split("#")[1];
    if (!hash) continue;
    if (op.path === "/movements") assert.match(page, new RegExp(`\\["${hash}",`), op.href + " is a Movements tab");
    else assert.match(page, new RegExp(`id="${hash}"`), op.href + " is a section on " + op.path);
  }
  assert.match(read("app/inventory/page.tsx"), /id="stock"/);
  assert.match(read("app/inventory/page.tsx"), /id="temperature"/);
  assert.match(read("app/inventory/page.tsx"), /<StockByProduct id="by-product" items=\{data\}\/>/);
  assert.equal(currentInventoryOperation("/suppliers"), "suppliers");
  assert.equal(currentInventoryOperation("/batches"), null);
});

test("Movements links follow the main menu's rule: owners and supervisors, with movements switched on", () => {
  const keys = (p) => visibleInventoryOperations(p).map((op) => op.key);
  assert.deepEqual(keys({ agridata: true, role: "OWNER" }), ["stock", "by-product", "cold-chain", "suppliers", "feed", "transfers"]);
  assert.deepEqual(keys({ agridata: true, role: "MANAGER" }), ["stock", "by-product", "cold-chain", "suppliers", "feed", "transfers"]);
  assert.deepEqual(keys({ agridata: true, role: "WORKER" }), ["stock", "by-product", "cold-chain", "suppliers"]);
  assert.deepEqual(keys({ agridata: false, role: "OWNER" }), ["stock", "by-product", "cold-chain", "suppliers"]);
  assert.deepEqual(keys(), ["stock", "by-product", "cold-chain", "suppliers"]);
  // Same rule as the main menu, which since Phase 6a lives in lib/nav-config.mjs: the sub-navigation shows Movements
  // exactly when the main menu does.
  const menuHasMovements = (p) => visibleWorkspaces(p).some((w) => w.items.some(([, href]) => href === "/movements"));
  for (const p of [{ agridata: true, role: "OWNER" }, { agridata: true, role: "MANAGER" }, { agridata: true, role: "WORKER" }, { agridata: true, role: "READ_ONLY" }, { agridata: false, role: "OWNER" }, {}]) {
    assert.equal(keys(p).includes("transfers"), menuHasMovements(p), "same rule as the main menu: " + JSON.stringify(p));
  }
});

const lot = (name, unit, quantity, status = "AVAILABLE", extra = {}) => ({ product: { name, unit }, quantity: String(quantity), status, ...extra });

test("available stock adds up per product and unit; reserved and condemned are kept apart", () => {
  const rows = stockByProduct([
    lot("Whole chicken", "each", 40, "AVAILABLE", { weightKg: "80.5", useByDate: "2026-12-10T00:00:00.000Z" }),
    lot("Whole chicken", "each", 10, "AVAILABLE", { weightKg: null, useByDate: "2026-12-07T00:00:00.000Z" }),
    lot("Whole chicken", "each", 5, "RESERVED"),
    lot("Whole chicken", "each", 3, "CONDEMNED"),
    lot("Whole chicken", "each", 0, "AVAILABLE"),
    lot("Whole chicken", "each", 12, "SOLD"),
    lot("Feet", "kg", 6.25, "AVAILABLE", { weightKg: 6.25 }),
  ], "2026-12-04");
  assert.deepEqual(rows.map((r) => r.product), ["Feet", "Whole chicken"]);
  const chicken = rows[1];
  assert.equal(chicken.availableLots, 2);
  assert.equal(chicken.available, 50);
  assert.equal(chicken.reserved, 5);
  assert.equal(chicken.condemnedLots, 1, "condemned is never available");
  assert.equal(chicken.weightKg, 80.5);
  assert.equal(chicken.lotsWithoutWeight, 1, "an unweighed lot is counted, not estimated");
  assert.equal(chicken.nearestUseBy, "2026-12-07");
  assert.equal(rows[0].available, 6.25);
});

test("lots past their use-by are flagged and the product is listed first; missing dates are not guessed", () => {
  const rows = stockByProduct([
    lot("Eggs", "egg", 100, "AVAILABLE", { useByDate: "2026-12-01T00:00:00.000Z" }),
    lot("Eggs", "egg", 50, "AVAILABLE", { useByDate: "2026-12-20T00:00:00.000Z" }),
    lot("Breast", "kg", 4, "AVAILABLE"),
  ], "2026-12-04");
  assert.equal(rows[0].product, "Eggs");
  assert.equal(rows[0].pastUseByLots, 1);
  assert.equal(rows[0].nearestUseBy, "2026-12-20");
  assert.equal(rows[1].nearestUseBy, null);
  assert.deepEqual(stockByProduct({ not: "a list" }, "2026-12-04"), []);
  assert.deepEqual(stockByProduct([{ quantity: 1, status: "AVAILABLE" }], "2026-12-04"), []);
});

test("Inventory, Suppliers and Movements show the sub-navigation; the summary adds no cost total", () => {
  for (const page of ["app/inventory/page.tsx", "app/suppliers/page.tsx", "app/movements/page.tsx"]) {
    assert.match(read(page), /<InventoryOpsNav ?\/>/, page);
  }
  assert.doesNotMatch(read("lib/inventory-operations.mjs"), /costBasis/);
  assert.match(read("app/movements/page.tsx"), /addEventListener\("hashchange", pick\)/);
});
