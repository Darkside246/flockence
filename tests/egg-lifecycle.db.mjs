// Directive §66 (egg lifecycle) against a real database, through the same API routes the app uses:
// collect 950 with 30 rejected → 920 saleable; pack 900 → 20 loose + 900 packed; sell 300 packed → 620 saleable left
// (600 packed + 20 loose); revenue and stock change exactly once. A repeated sale with the same external id is not a
// second sale.
// Needs a disposable database (its name must end in _test), after `npx prisma db push`:
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/egg-lifecycle.db.mjs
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

const { prisma } = await import("../lib/prisma.ts");
const { runAsFarm, runUnscoped } = await import("../lib/farm-scope.ts");
const { createSession, SESSION_COOKIE } = await import("../lib/auth.ts");
const eggCollections = await import("../app/api/egg-collections/route.ts");
const eggPacks = await import("../app/api/egg-packs/route.ts");
const sales = await import("../app/api/sales/route.ts");

const A = "egg-life-" + randomUUID().slice(0, 6);
// The farm's calendar date (America/Barbados), as the routes use: a UTC date is "tomorrow" there after 8 pm.
const today = calendarDateInTimeZone(new Date());
let cookie = "", flockId = "";

const call = async (handler, path, body) => {
  const response = await handler(new Request("http://flockence.test" + path, { method: "POST", headers: { "Content-Type": "application/json", cookie }, body: JSON.stringify({ submissionId: randomUUID(), ...body }) }));
  const data = await response.json();
  assert.ok(response.ok, `${path} ${response.status}: ${JSON.stringify(data)}`);
  return data;
};
const loose = () => runAsFarm(A, async () => {
  const lots = await prisma.eggCollectionGrade.findMany({ where: { eggCollection: { farmId: A } }, include: { inventoryItem: true } });
  return lots.reduce((s, l) => s + Number(l.inventoryItem?.quantity ?? 0), 0);
});
const packed = () => runAsFarm(A, async () => {
  const items = await prisma.inventoryItem.findMany({ where: { product: { farmId: A }, storageState: "PACKED", lotCode: { startsWith: "EGG-PACK-" } }, include: { product: true } });
  return items.reduce((s, i) => s + Number(i.quantity) * Number(/Carton - (\d+)/.exec(i.product.name)?.[1] ?? 0), 0);
});

test.before(async () => {
  await runUnscoped(() => prisma.farm.create({ data: { id: A, name: "Egg lifecycle farm" } }));
  await runAsFarm(A, async () => {
    const user = await prisma.user.create({ data: { name: "Owner", email: `${A}@example.test`, role: "OWNER" } });
    const flock = await prisma.batch.create({ data: { name: "Hens A", startDate: new Date("2026-06-01T00:00:00Z"), initialChicks: 1000, chickCostMinor: 0, status: "ACTIVE", productionType: "LAYER", layerStage: "LAYING" } });
    flockId = flock.id;
    cookie = `${SESSION_COOKIE}=${encodeURIComponent((await createSession(user.id)).token)}`;
  });
});
test.after(async () => {
  await runUnscoped(async () => {
    // Same order as lib/farm-deletion.ts: pack inputs hold the egg lots, so they go first.
    await prisma.eggPackInput.deleteMany({ where: { inventoryItem: { product: { farmId: A } } } });
    await prisma.inventoryItem.deleteMany({ where: { product: { farmId: A } } });
    await prisma.farm.deleteMany({ where: { id: A } });
  });
  await prisma.$disconnect();
});

test("§66: collect, pack and sell eggs; every count and the revenue change exactly once", async () => {
  await call(eggCollections.POST, "/api/egg-collections", {
    batchId: flockId, date: today, liveHens: 1000, totalEggs: 950, saleableEggs: 920, rejectedEggs: 30,
    dirtyEggs: 0, crackedEggs: 0, floorEggs: 0, brokenEggs: 0, householdEggs: 0, hatchingEggs: 0,
    averageEggWeightG: null, notes: null, grades: [{ grade: "UNGRADED", quantity: 920 }],
  });
  assert.equal(await loose(), 920, "920 saleable eggs");

  await call(eggPacks.POST, "/api/egg-packs", { grade: "UNGRADED", date: today, packSize: 30, packCount: 30, sellingPriceMinor: 900 });
  assert.equal(await loose(), 20, "20 loose eggs");
  assert.equal(await packed(), 900, "900 packed eggs");

  const carton = await runAsFarm(A, () => prisma.inventoryItem.findFirst({ where: { product: { farmId: A }, lotCode: { startsWith: "EGG-PACK-" } } }));
  const externalId = "accept-66-" + randomUUID();
  const sale = { date: today, currency: "BBD", customerName: "Shop", externalId, amountPaidMinor: 9000, items: [{ inventoryItemId: carton.id, description: "Eggs, 30 a carton", quantity: 10, unitPriceMinor: 900 }] };
  await call(sales.POST, "/api/sales", sale);
  await call(sales.POST, "/api/sales", sale); // the same sale sent twice (a retry) is one sale

  assert.equal(await packed(), 600, "600 packed eggs");
  assert.equal(await loose(), 20, "20 loose eggs");
  assert.equal(await loose() + await packed(), 620, "620 saleable eggs remain");
  const [rows, moves] = await runAsFarm(A, () => Promise.all([
    prisma.sale.findMany({ where: { farmId: A } }),
    prisma.inventoryMovement.findMany({ where: { inventoryItemId: carton.id } }),
  ]));
  assert.equal(rows.length, 1, "one sale");
  assert.equal(rows[0].totalMinor, 9000, "revenue counted once");
  const saleMoves = moves.filter((m) => m.movementType === "SALE");
  assert.equal(saleMoves.length, 1, "stock taken out once for the sale");
});
