// §46 financial overview against a real database: every record in the period is read, from this farm only, with the
// money rules of lib/finance-overview.mjs (completed sales only, household never revenue, each cost once).
// Needs a disposable database (its name must end in _test), after `npx prisma db push`:
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/finance-overview.db.mjs
import test from "node:test";
import assert from "node:assert/strict";

const databaseUrl = new URL(process.env.DATABASE_URL ?? "postgresql://localhost");
if (!/^\/[A-Za-z0-9_]+_test$/.test(databaseUrl.pathname)) {
  console.error("Refusing: DATABASE_URL must name a disposable database ending in _test.");
  process.exit(2);
}
process.env.AUTH_SECRET ??= "t".repeat(40);

const { prisma } = await import("../lib/prisma.ts");
const { runAsFarm, runUnscoped } = await import("../lib/farm-scope.ts");
const { financeOverview } = await import("../lib/finance-overview-data.ts");

const A = "finance-farm-a", B = "finance-farm-b";
const d = (day) => new Date(day + "T00:00:00.000Z");

// Feed and bedding purchases keep a plain farmId with no relation to Farm, so deleting the farm does not remove them;
// CI runs this file twice against one database, so clear them by hand or the second run counts them twice.
async function clear() {
  await prisma.feedPurchase.deleteMany({ where: { farmId: { in: [A, B] } } });
  await prisma.beddingPurchase.deleteMany({ where: { OR: [{ farmId: { in: [A, B] } }, { batch: { farmId: { in: [A, B] } } }] } });
  await prisma.farm.deleteMany({ where: { id: { in: [A, B] } } });
}

async function reset() {
  await runUnscoped(async () => {
    await clear();
    await prisma.farm.create({ data: { id: A, name: "Finance farm A" } });
    await prisma.farm.create({ data: { id: B, name: "Finance farm B" } });
  });
}

async function sale(farmId, day, orderStatus, items) {
  const totalMinor = items.reduce((s, i) => s + i.totalMinor, 0);
  return prisma.sale.create({ data: { farmId, date: d(day), totalMinor, amountPaidMinor: orderStatus === "COMPLETED" ? totalMinor : 0, orderStatus,
    items: { create: items.map((i) => ({ description: i.description, quantity: 1, unitPriceMinor: i.totalMinor, totalMinor: i.totalMinor, liveBirds: i.liveBirds })) } } });
}

test.before(async () => {
  await reset();
  await runAsFarm(A, async () => {
    const flock = await prisma.batch.create({ data: { name: "Finance flock", startDate: d("2026-11-03"), initialChicks: 100, chickCostMinor: 150, status: "ACTIVE" } });
    await prisma.batch.create({ data: { name: "Older flock", startDate: d("2026-09-01"), initialChicks: 50, chickCostMinor: 100, status: "ACTIVE" } });
    await sale(A, "2026-11-10", "COMPLETED", [{ description: "Live birds", totalMinor: 30000, liveBirds: true }, { description: "Eggs", totalMinor: 2000, liveBirds: false }]);
    await sale(A, "2026-11-12", "CONFIRMED", [{ description: "Open order", totalMinor: 4000, liveBirds: false }]);
    await sale(A, "2026-11-12", "CANCELLED", [{ description: "Cancelled", totalMinor: 9000, liveBirds: false }]);
    await sale(A, "2026-12-01", "COMPLETED", [{ description: "Next month", totalMinor: 7777, liveBirds: false }]);
    await prisma.feedPurchase.create({ data: { farmId: A, date: d("2026-11-04"), feedType: "Starter", bagSizeKg: 25, quantityBags: 4, unitCostMinor: 6250 } });
    await prisma.beddingPurchase.create({ data: { batchId: flock.id, date: d("2026-11-04"), material: "Shavings", quantity: 2, unit: "bale", unitCostMinor: 1500 } });
    await prisma.expense.create({ data: { farmId: A, date: d("2026-11-20"), category: "Veterinary", description: "Visit", amountMinor: 8000 } });
    await prisma.expense.create({ data: { farmId: A, date: d("2026-11-21"), category: "Plan", description: "Estimate only", amountMinor: 50000, recordStatus: "ESTIMATE" } });
    await prisma.slaughterEvent.create({ data: { batchId: flock.id, date: d("2026-11-28"), sentQuantity: 10, slaughtered: 10, slaughterCostMinor: 5000 } });
    await prisma.transportationExpense.create({ data: { farmId: A, date: d("2026-11-28"), purpose: "To processor", actualCashMinor: 2500, economicMinor: 4000 } });
    await prisma.householdConsumption.create({ data: { batchId: flock.id, date: d("2026-11-15"), product: "Whole chicken", quantity: 2, estimatedValueMinor: 3000 } });
  });
  await runAsFarm(B, () => sale(B, "2026-11-10", "COMPLETED", [{ description: "Other farm", totalMinor: 123456, liveBirds: true }]));
});
test.after(async () => { await runUnscoped(clear); await prisma.$disconnect(); });

test("November for farm A: completed sales only, each cost once, household apart, nothing from farm B", async () => {
  const r = await runAsFarm(A, () => financeOverview("2026-11-01", "2026-11-30"));
  assert.deepEqual(r.sales, { count: 1, totalMinor: 32000, liveBirdsMinor: 30000, productsMinor: 2000, notItemisedMinor: 0, paidMinor: 32000, unpaidMinor: 0 });
  assert.deepEqual(r.openOrders, { count: 1, totalMinor: 4000 });
  assert.deepEqual(r.costs, { feedMinor: 25000, beddingMinor: 3000, chicksMinor: 15000, expensesMinor: 8000, slaughterMinor: 5000, transportMinor: 2500, totalMinor: 58500 });
  assert.deepEqual(r.household, { count: 1, estimatedValueMinor: 3000, cashReceivedMinor: 0 });
  assert.equal(r.resultMinor, 32000 - 58500);
  assert.equal(r.complete, true);
});

test("the period's last day is included and the next day is not", async () => {
  const r = await runAsFarm(A, () => financeOverview("2026-11-28", "2026-11-30"));
  assert.equal(r.costs.slaughterMinor, 5000);
  const dec = await runAsFarm(A, () => financeOverview("2026-12-01", "2026-12-31"));
  assert.equal(dec.sales.totalMinor, 7777);
  assert.equal(dec.costs.totalMinor, 0);
});
