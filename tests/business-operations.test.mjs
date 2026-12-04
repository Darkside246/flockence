// Directive §46, Business & finances workspace: the existing Finances sections under one sub-navigation, and one
// transaction history that keeps live bird and product sales apart, never counts household use as revenue, and
// invents no totals.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BUSINESS_OPERATIONS, SOURCE_LIMITS, saleKind, transactionHistory } from "../lib/business-operations.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("every §46 operation points at a section that exists", () => {
  for (const op of BUSINESS_OPERATIONS) {
    const [path, hash] = op.href.split("#");
    const page = read("app" + path + "/page.tsx");
    assert.match(page, new RegExp(`id="${hash}"`), op.href);
  }
  assert.match(read("app/finances/page.tsx"), /<TransactionHistory id="history"/);
});

test("the caps match what the list endpoints return", () => {
  assert.match(read("app/api/feed/route.ts"), new RegExp(`take: ${SOURCE_LIMITS.feed},`));
  assert.match(read("app/api/expenses/route.ts"), new RegExp(`take: ${SOURCE_LIMITS.expenses} \\}`));
  assert.match(read("app/api/sales/route.ts"), new RegExp(`take: ${SOURCE_LIMITS.sales} \\}`));
  assert.doesNotMatch(read("app/api/household/route.ts").split("export async function POST")[0], /take:/);
});

test("live bird sales and product sales stay distinct", () => {
  assert.equal(saleKind([{ liveBirds: true }]), "SALE_LIVE_BIRDS");
  assert.equal(saleKind([{ liveBirds: false }, {}]), "SALE_PRODUCTS");
  assert.equal(saleKind([{ liveBirds: true }, { liveBirds: false }]), "SALE_MIXED");
  assert.equal(saleKind(undefined), "SALE_PRODUCTS");
});

test("one history, newest first: money out, money in, and household use that is never revenue", () => {
  const { since, rows } = transactionHistory({
    feed: [{ id: "f1", date: "2026-12-01T00:00:00.000Z", feedType: "Starter", quantityBags: "4", unitCostMinor: 6250, supplier: { name: "Mill" } }],
    expenses: [{ id: "e1", date: "2026-12-03T00:00:00.000Z", description: "Vet visit", category: "Veterinary", amountMinor: 15000 }],
    sales: [{ id: "s1", date: "2026-12-02T00:00:00.000Z", totalMinor: 40000, amountPaidMinor: 10000, items: [{ description: "20 live birds", liveBirds: true }] }],
    household: [{ id: "h1", date: "2026-12-02T00:00:00.000Z", quantity: "2", liveBirds: false, estimatedValueMinor: 3000, batch: { name: "Flock A" } }],
  });
  assert.equal(since, null);
  assert.deepEqual(rows.map((r) => [r.date, r.kind, r.flow, r.amountMinor]), [
    ["2026-12-03", "EXPENSE", "out", 15000],
    ["2026-12-02", "HOUSEHOLD", "none", 3000],
    ["2026-12-02", "SALE_LIVE_BIRDS", "in", 40000],
    ["2026-12-01", "FEED_PURCHASE", "out", 25000],
  ]);
  assert.equal(rows[1].detail, "Not revenue");
  assert.equal(rows[2].paidMinor, 10000);
  assert.equal(rows[2].detail, "Part paid");
  assert.equal(rows[3].detail, "Mill");
});

test("when a capped list came back full, older rows are dropped so the history has no silent gap", () => {
  const expenses = Array.from({ length: SOURCE_LIMITS.expenses }, (_, i) => ({ id: "e" + i, date: new Date(Date.UTC(2026, 11, 4) - i * 86_400_000 / 4).toISOString(), amountMinor: 100 }));
  const oldest = expenses.at(-1).date.slice(0, 10);
  const { since, rows } = transactionHistory({
    expenses,
    sales: [{ id: "old", date: "2026-10-01T00:00:00.000Z", totalMinor: 999, amountPaidMinor: 999, items: [] }],
  });
  assert.equal(since, oldest);
  assert.ok(rows.every((r) => r.date >= oldest));
  assert.ok(!rows.some((r) => r.id === "sale:old"), "an older sale would sit in a gap of unseen expenses");
  assert.deepEqual(transactionHistory({ feed: "nope" }), { since: null, rows: [] });
});

test("nothing is added up, and the pages show the sub-navigation", () => {
  const lib = read("lib/business-operations.mjs");
  assert.doesNotMatch(lib.split("export function transactionHistory")[1], /\btotal(Minor)?\s*\+=|reduce\(/, "no running totals");
  assert.match(read("app/finances/page.tsx"), /<BusinessOpsNav \/>/);
  assert.match(read("app/reports/page.tsx"), /<IntelligenceNav\/>/, "Reports carries the §47 nav; Finances still links to its profitability table");
});
