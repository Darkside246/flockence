// Directive §67 (harvest and processing) against a real database, through the slaughter route the app uses:
// the live population drops by the birds sent; the dressed birds become one stock lot from the recorded output; a
// retry with the same submission id does not stock them twice; the lot, the output, the slaughter and the flock stay
// linked for traceability.
// Needs a disposable database (its name must end in _test), after `npx prisma db push`:
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/harvest-processing.db.mjs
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
const { loadFlockLedger } = await import("../lib/flock-ledger.ts");
const slaughter = await import("../app/api/slaughter/route.ts");

const A = "harvest-" + randomUUID().slice(0, 6);
// The farm's calendar date (America/Barbados), as the routes use: a UTC date is "tomorrow" there after 8 pm.
const today = calendarDateInTimeZone(new Date());
let cookie = "", flockId = "", storeId = "";

test.before(async () => {
  await runUnscoped(() => prisma.farm.create({ data: { id: A, name: "Harvest farm" } }));
  await runAsFarm(A, async () => {
    const user = await prisma.user.create({ data: { name: "Owner", email: `${A}@example.test`, role: "OWNER" } });
    flockId = (await prisma.batch.create({ data: { name: "Broilers Nov", startDate: new Date(Date.now() - 40 * 86400000), initialChicks: 500, chickCostMinor: 0, status: "ACTIVE", productionType: "BROILER" } })).id;
    storeId = (await prisma.storageLocation.create({ data: { farmId: A, name: "Chiller 1", type: "CHILLER" } })).id;
    cookie = `${SESSION_COOKIE}=${encodeURIComponent((await createSession(user.id)).token)}`;
  });
});
test.after(async () => {
  await runUnscoped(async () => {
    await prisma.inventoryItem.deleteMany({ where: { product: { farmId: A } } });
    await prisma.farm.deleteMany({ where: { id: A } });
  });
  await prisma.$disconnect();
});

test("§67: a harvest reduces the flock once and stocks the verified output once, all linked", async () => {
  const body = {
    batchId: flockId, date: today, sentQuantity: 200, slaughtered: 198, condemned: 2, deadOnArrival: 0, rejected: 0,
    liveWeightKg: 500, dressedWeightKg: 360, dressedDefinition: "CARCASS", stockNow: true, storageLocationId: storeId,
    slaughterCostMinor: 0, submissionId: "harvest-" + randomUUID(),
  };
  const send = async () => {
    const r = await slaughter.POST(new Request("http://flockence.test/api/slaughter", { method: "POST", headers: { "Content-Type": "application/json", cookie }, body: JSON.stringify(body) }));
    const data = await r.json();
    assert.ok(r.ok, `slaughter ${r.status}: ${JSON.stringify(data)}`);
    return data;
  };
  const first = await send();
  await send(); // the same harvest sent again (a retry)

  await runAsFarm(A, async () => {
    const ledger = await prisma.$transaction((tx) => loadFlockLedger(tx, flockId));
    assert.equal(ledger.balance.live, 300, "500 placed − 200 sent");
    const [events, lots, outputs, moves] = await Promise.all([
      prisma.slaughterEvent.findMany({ where: { batchId: flockId } }),
      prisma.inventoryItem.findMany({ where: { product: { farmId: A } }, include: { product: true } }),
      prisma.processingOutput.findMany({ where: { batchId: flockId } }),
      prisma.inventoryMovement.findMany({ where: { farmId: A, movementType: "PRODUCTION" } }),
    ]);
    assert.equal(events.length, 1, "one harvest");
    assert.equal(lots.length, 1, "one stock lot");
    assert.equal(Number(lots[0].quantity), 198, "stock from the verified output: slaughtered birds, not birds sent");
    assert.equal(Number(lots[0].weightKg), 360);
    assert.equal(outputs.length, 1, "one processing output");
    assert.equal(moves.length, 1, "one production movement");
    // Traceability: lot → flock, output → slaughter and lot, movement → lot.
    assert.equal(lots[0].batchId, flockId);
    assert.equal(outputs[0].slaughterEventId, events[0].id);
    assert.equal(outputs[0].lotCode, lots[0].lotCode);
    assert.equal(moves[0].inventoryItemId, lots[0].id);
    assert.equal(first.id, events[0].id);
  });
});
