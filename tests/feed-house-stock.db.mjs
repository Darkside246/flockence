// Directive §63 (feed issue versus consumption) against a real database, owner decision D-14: feed put out to a house
// stays farm stock until a weighed leftover shows it was eaten. Runs through lib/feed-ledger.ts feedStore.
// Needs a disposable database (its name must end in _test), after `npx prisma db push`:
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/feed-house-stock.db.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const databaseUrl = new URL(process.env.DATABASE_URL ?? "postgresql://localhost");
if (!/^\/[A-Za-z0-9_]+_test$/.test(databaseUrl.pathname)) {
  console.error("Refusing: DATABASE_URL must name a disposable database ending in _test.");
  process.exit(2);
}
process.env.AUTH_SECRET ??= "t".repeat(40);

const { prisma } = await import("../lib/prisma.ts");
const { runAsFarm, runUnscoped } = await import("../lib/farm-scope.ts");
const { feedStore } = await import("../lib/feed-ledger.ts");

const A = "feed-house-" + randomUUID().slice(0, 6);
const day = (s) => new Date(s + "T00:00:00.000Z");
const store = () => prisma.$transaction((tx) => feedStore(tx, A));

test.before(() => runUnscoped(() => prisma.farm.create({ data: { id: A, name: "Feed house farm" } })));
test.after(async () => {
  await runUnscoped(async () => {
    await prisma.feedPurchase.deleteMany({ where: { farmId: A } });
    await prisma.farm.deleteMany({ where: { id: A } });
  });
  await prisma.$disconnect();
});

test("§63: issuing moves feed to the house; recorded consumption reduces the farm total once", async () => {
  await runAsFarm(A, async () => {
    const flock = await prisma.batch.create({ data: { name: "House 1 broilers", startDate: day("2026-11-20"), initialChicks: 500, chickCostMinor: 0, status: "ACTIVE", placementHouse: "House 1" } });
    await prisma.feedPurchase.create({ data: { farmId: A, date: day("2026-11-25"), feedType: "Grower", bagSizeKg: 50, quantityBags: 4, unitCostMinor: 0 } });
    let s = await store();
    assert.deepEqual([s.inStoreKg, s.inHousesKg, s.farmTotalKg], [200, 0, 200]);

    const issue = await prisma.feedUsage.create({ data: { batchId: flock.id, date: day("2026-12-01"), feedType: "Grower", quantityKg: 100, costMinor: 0 } });
    s = await store();
    assert.equal(s.inStoreKg, 100, "warehouse stock becomes 100 kg");
    assert.equal(s.inHousesKg, 100, "house stock becomes 100 kg");
    assert.equal(s.farmTotalKg, 200, "total farm stock stays 200 kg");
    assert.equal(s.houses[0].house, "House 1");

    // Actual consumption recorded: the leftover is weighed and nothing is left.
    await prisma.feedUsage.update({ where: { id: issue.id }, data: { leftoverKg: 0 } });
    s = await store();
    assert.deepEqual([s.inStoreKg, s.inHousesKg, s.farmTotalKg], [100, 0, 100], "total becomes 100 kg, no duplicate deduction");
    assert.equal(s.houses[0].status, "MEASURED");
  });
});
