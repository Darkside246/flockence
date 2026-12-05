// AgriData 1e against a real database: cycle results, cash and full cost per kg with shared farm costs split by
// birds on the farm, early warnings and the comparison with past flocks. Run in normal and restricted modes.
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/flock-cycle.db.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { calendarDateInTimeZone } from "../lib/poultry-metrics.mjs";

const databaseUrl = new URL(process.env.DATABASE_URL ?? "postgresql://localhost");
if (!/^\/[A-Za-z0-9_]+_test$/.test(databaseUrl.pathname)) {
  console.error("Refusing: DATABASE_URL must name a disposable database ending in _test.");
  process.exit(2);
}
process.env.AUTH_SECRET ??= "t".repeat(40);
process.env.FARM_UTC_OFFSET = "-04:00";

const { prisma } = await import("../lib/prisma.ts");
const { runAsFarm, runUnscoped } = await import("../lib/farm-scope.ts");
const { farmCycles } = await import("../lib/flock-cycle.ts");

const run = randomUUID().slice(0, 6);
const A = "cyc-a-" + run, B = "cyc-b-" + run;
const DAY = 86_400_000;
// The farm's calendar date (America/Barbados), as the routes use: a UTC date is "tomorrow" there after 8 pm.
const today = new Date(calendarDateInTimeZone(new Date()) + "T00:00:00Z");
const ago = (n) => new Date(today.getTime() - n * DAY);

test.before(async () => { await runUnscoped(async () => { for (const id of [A, B]) await prisma.farm.create({ data: { id, name: "Cycle " + id } }); }); });
test.after(async () => { await runUnscoped(async () => { await prisma.feedPurchase.deleteMany({ where: { farmId: { in: [A, B] } } }); await prisma.farm.deleteMany({ where: { id: { in: [A, B] } } }); }); await prisma.$disconnect(); });

test("a finished cycle: livability, cycle FCR, EPEF, yield, and cash vs full cost per kg", async () => {
  await runAsFarm(A, async () => {
    const past = await prisma.batch.create({ data: { name: "Past flock", startDate: ago(60), hatchDate: ago(60), initialChicks: 1000, chickCostMinor: 150, status: "SLAUGHTERED", actualSlaughter: ago(20), productionType: "BROILER" } });
    await prisma.mortalityEvent.create({ data: { batchId: past.id, date: ago(50), quantity: 40 } });
    await prisma.feedUsage.create({ data: { batchId: past.id, date: ago(30), feedType: "Grower", quantityKg: "3840", costMinor: 384000 } });
    await prisma.slaughterEvent.create({ data: { batchId: past.id, date: ago(20), sentQuantity: 960, slaughtered: 960, condemned: 0, slaughterCostMinor: 96000, liveWeightKg: "2400", dressedWeightKg: "1800" } });
    // A farm-wide cost on a day only this flock was on the farm: all of it is this flock's.
    await prisma.expense.create({ data: { date: ago(30), category: "Utilities", description: "Electricity", amountMinor: 50000, economicCost: true } });
    await prisma.transportationExpense.create({ data: { batchId: past.id, date: ago(20), purpose: "To processor", actualCashMinor: 10000, economicMinor: 25000 } });

    const { cycles } = await farmCycles();
    const c = cycles.find((x) => x.name === "Past flock");
    assert.equal(c.livabilityPercent, 96);
    assert.equal(c.fcr, 1.6, "3,840 kg feed ÷ 2,400 kg live");
    assert.equal(c.avgLiveWeightKg, 2.5);
    assert.equal(c.ageDays, 40);
    assert.equal(c.epef, 375, "96 × 2.5 ÷ (40 × 1.6) × 100");
    assert.equal(c.slaughter.yieldPercent, 75);
    assert.equal(c.costs.sharedCashMinor, 50000);
    assert.equal(c.costs.cashMinor, 150000 + 384000 + 96000 + 10000 + 50000);
    assert.equal(c.costs.fullMinor, 150000 + 384000 + 96000 + 25000 + 50000);
    assert.equal(c.perKg.basis, "DRESSED");
    assert.equal(c.perKg.cashPerKgMinor, Math.round(690000 / 1800));
    assert.ok(c.perKg.missing.some((m) => /Unpaid labour/.test(m)));
  });
});

test("an active flock gets early warnings and a comparison with past flocks", async () => {
  await runAsFarm(A, async () => {
    const now = await prisma.batch.create({ data: { name: "Current flock", startDate: ago(9), hatchDate: ago(9), initialChicks: 1000, chickCostMinor: 150, status: "ACTIVE", productionType: "BROILER" } });
    for (const [n, litres, deaths] of [[8, 200, 1], [7, 205, 1], [6, 210, 1], [5, 200, 1], [4, 205, 1], [3, 200, 1], [2, 210, 1], [1, 120, 6]]) {
      await prisma.dailyFlockCheck.create({ data: { batchId: now.id, date: ago(n), liveCount: 1000, waterLiters: String(litres) } });
      await prisma.mortalityEvent.create({ data: { batchId: now.id, date: ago(n), quantity: deaths } });
    }
    const { cycles } = await farmCycles();
    const c = cycles.find((x) => x.name === "Current flock");
    const kinds = c.warnings.map((w) => w.kind);
    assert.ok(kinds.includes("WATER_DROP"), "water fell from about 204 L to 120 L");
    assert.ok(kinds.includes("DEATHS_RISING"), "6 against about 1 a day");
    assert.ok(c.warnings.every((w) => !/diagnos(is|ed) as/i.test(w.why)));
    assert.ok(c.comparison.find((r) => r.field === "mortalityPercent").pastCycles >= 1);
    assert.equal(c.perKg.cashPerKgMinor, null, "no weighing yet: no live kg, no cost per kg");
  });
});

test("another farm sees none of these cycles", async () => {
  await runAsFarm(B, async () => assert.deepEqual((await farmCycles()).cycles, []));
});

test("on a split, the source's costs follow the birds into the new flock, and the total is unchanged", async () => {
  const { recordLineage } = await import("../lib/ledger-gaps.ts");
  await runAsFarm(A, async () => {
    const user = await prisma.user.create({ data: { name: "Owner", email: `cyc-${run}@example.test`, role: "OWNER" } });
    const src = await prisma.batch.create({ data: { name: "Cost source", startDate: ago(20), hatchDate: ago(20), initialChicks: 1000, chickCostMinor: 100, status: "ACTIVE", productionType: "BROILER" } });
    const r = await recordLineage({ kind: "SPLIT", date: ago(10), sources: [{ batchId: src.id, quantity: 0 }], targets: [{ name: "Cost child", quantity: 400 }] }, user.id);
    const { cycles } = await farmCycles();
    const s = cycles.find((c) => c.id === src.id), k = cycles.find((c) => c.id === r.targets[0]);
    assert.ok(k.costs.splitTransferCashMinor > 0, "the new flock carries part of the chick cost");
    assert.equal(k.costs.splitTransferCashMinor, -s.costs.splitTransferCashMinor);
    assert.equal(k.costs.splitTransferCashMinor, 40000, "40% of the 1,000 chicks' cost");
    assert.equal(s.costs.cashMinor + k.costs.cashMinor, 100000, "nothing created or lost");
  });
});
