// Directive §46 financial overview: completed sales against recorded costs for a period, on a cash basis, with
// household use, open orders and missing prices kept out of the result.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { periodRange, summariseFinance, FINANCE_PERIODS } from "../lib/finance-overview.mjs";
import { transactionHistory } from "../lib/business-operations.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("periods are whole calendar days for the farm's today", () => {
  assert.deepEqual(periodRange("this-month", "2026-12-04"), { from: "2026-12-01", to: "2026-12-04" });
  assert.deepEqual(periodRange("last-month", "2026-12-04"), { from: "2026-11-01", to: "2026-11-30" });
  assert.deepEqual(periodRange("last-month", "2026-01-15"), { from: "2025-12-01", to: "2025-12-31" });
  assert.deepEqual(periodRange("last-month", "2028-03-01"), { from: "2028-02-01", to: "2028-02-29" }, "leap year");
  assert.deepEqual(periodRange("last-30-days", "2026-12-04"), { from: "2026-11-05", to: "2026-12-04" });
  assert.deepEqual(periodRange("this-year", "2026-12-04"), { from: "2026-01-01", to: "2026-12-04" });
  assert.equal(periodRange("forever", "2026-12-04"), null);
  assert.equal(periodRange("this-month", "yesterday"), null);
  for (const p of FINANCE_PERIODS) assert.ok(periodRange(p.key, "2026-12-04"), p.key);
});

test("revenue is completed sales only, split into live birds and products; open orders apart, cancelled left out", () => {
  const r = summariseFinance({
    sales: [
      { orderStatus: "COMPLETED", totalMinor: 40000, amountPaidMinor: 40000, items: [{ totalMinor: 40000, liveBirds: true }] },
      { orderStatus: "COMPLETED", totalMinor: 12000, amountPaidMinor: 5000, items: [{ totalMinor: 7000, liveBirds: false }, { totalMinor: 5000, liveBirds: true }] },
      { orderStatus: "CONFIRMED", totalMinor: 9000, amountPaidMinor: 0, items: [{ totalMinor: 9000, liveBirds: false }] },
      { orderStatus: "CANCELLED", totalMinor: 99999, amountPaidMinor: 0, items: [{ totalMinor: 99999, liveBirds: false }] },
    ],
  });
  assert.deepEqual(r.sales, { count: 2, totalMinor: 52000, liveBirdsMinor: 45000, productsMinor: 7000, notItemisedMinor: 0, paidMinor: 45000, unpaidMinor: 7000 });
  assert.deepEqual(r.openOrders, { count: 1, totalMinor: 9000 });
});

test("each cost comes from its own records, added once; the result is sales less costs", () => {
  const r = summariseFinance({
    sales: [{ orderStatus: "COMPLETED", totalMinor: 100000, amountPaidMinor: 100000, items: [{ totalMinor: 100000, liveBirds: true }] }],
    feedPurchases: [{ quantityBags: 4, unitCostMinor: 6250 }, { quantityBags: 0.5, unitCostMinor: 6251 }],
    bedding: [{ quantity: 3, unitCostMinor: 1500 }],
    chicks: [{ initialChicks: 200, chickCostMinor: 150 }],
    expenses: [{ amountMinor: 8000 }],
    slaughter: [{ slaughterCostMinor: 5000 }],
    transport: [{ actualCashMinor: 2500 }],
  });
  assert.deepEqual(r.costs, { feedMinor: 28126, beddingMinor: 4500, chicksMinor: 30000, expensesMinor: 8000, slaughterMinor: 5000, transportMinor: 2500, totalMinor: 78126 });
  assert.equal(r.resultMinor, 100000 - 78126);
  assert.equal(r.complete, true);
});

test("household use is never revenue and stays out of the result", () => {
  const r = summariseFinance({ household: [{ estimatedValueMinor: 3000, cashReceivedMinor: 500 }, { estimatedValueMinor: 1200, cashReceivedMinor: 0 }] });
  assert.deepEqual(r.household, { count: 2, estimatedValueMinor: 4200, cashReceivedMinor: 500 });
  assert.equal(r.sales.totalMinor, 0);
  assert.equal(r.resultMinor, 0);
});

test("missing prices are listed and the result is marked incomplete, not presented as profit", () => {
  const r = summariseFinance({
    chicks: [{ initialChicks: 300, chickCostMinor: 0 }, { initialChicks: 0, chickCostMinor: 0 }],
    feedPurchases: [{ quantityBags: 2, unitCostMinor: 0 }],
    sales: [{ orderStatus: "COMPLETED", totalMinor: 500, amountPaidMinor: 0, items: [] }],
  });
  assert.equal(r.complete, false);
  assert.deepEqual(r.gaps.map((g) => [g.key, g.count]), [["chick-price", 1], ["feed-price", 1], ["sale-items", 1]]);
  assert.equal(r.sales.notItemisedMinor, 500);
  assert.deepEqual(summariseFinance({ sales: "nope" }).sales.count, 0);
});

test("the server loads every record in the period, farm-scoped, with no row cap", () => {
  const data = read("lib/finance-overview-data.ts");
  assert.doesNotMatch(data, /take:/);
  assert.match(data, /prisma\.sale\.findMany\(\{ where: \{ farmId, recordStatus: "ACTUAL", date \}/);
  assert.match(data, /prisma\.expense\.findMany\(\{ where: \{ farmId, recordStatus: "ACTUAL", date \}/);
  for (const table of ["feedPurchase", "beddingPurchase", "batch", "slaughterEvent", "transportationExpense", "householdConsumption"]) assert.match(data, new RegExp(`prisma\\.${table}\\.findMany`), table);
  const route = read("app/api/finance-overview/route.ts");
  assert.match(route, /currentUserOrResponse\(request\)/);
  assert.doesNotMatch(route, /export async function (POST|PUT|PATCH|DELETE)/, "read-only");
  assert.match(read("app/finances/page.tsx"), /<FinancialOverview id="overview"/);
});

test("transaction history: open orders move no money and cancelled orders are left out", () => {
  const { rows } = transactionHistory({ sales: [
    { id: "a", date: "2026-12-03", orderStatus: "COMPLETED", totalMinor: 1000, amountPaidMinor: 1000, items: [{ description: "Eggs" }] },
    { id: "b", date: "2026-12-03", orderStatus: "OUT_FOR_DELIVERY", totalMinor: 2000, amountPaidMinor: 0, items: [] },
    { id: "c", date: "2026-12-03", orderStatus: "CANCELLED", totalMinor: 3000, amountPaidMinor: 0, items: [] },
  ] });
  assert.deepEqual(rows.map((r) => [r.id, r.kind, r.flow]), [["sale:a", "SALE_PRODUCTS", "in"], ["sale:b", "ORDER_OPEN", "none"]]);
  assert.match(rows[1].detail, /out for delivery/);
});
