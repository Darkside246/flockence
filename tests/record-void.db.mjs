// Cancelling records (AgriData 1a) against a real database: the record moves whole to VoidedRecord, totals follow,
// a failure rolls everything back, and one farm can never read or cancel another farm's records.
// Needs a disposable database (its name must end in _test), after `npx prisma db push`:
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/record-void.db.mjs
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
const { voidRecord, wasVoided, voidedRecords, restoreRecord, VoidError } = await import("../lib/record-void.ts");
const { loadFlockLedger } = await import("../lib/flock-ledger.ts");

const A = "void-farm-a", B = "void-farm-b";
let userA, userB;

async function reset() {
  await runUnscoped(async () => {
    await prisma.farm.deleteMany({ where: { id: { in: [A, B] } } });
    await prisma.farm.create({ data: { id: A, name: "Void farm A" } });
    await prisma.farm.create({ data: { id: B, name: "Void farm B" } });
  });
  userA = await runAsFarm(A, () => prisma.user.create({ data: { name: "Owner A", email: `void-a-${Date.now()}@example.test`, role: "OWNER" } }));
  userB = await runAsFarm(B, () => prisma.user.create({ data: { name: "Owner B", email: `void-b-${Date.now()}@example.test`, role: "OWNER" } }));
}
const flock = (name) => prisma.batch.create({ data: { name, startDate: new Date("2026-10-01"), initialChicks: 100, chickCostMinor: 0, status: "ACTIVE" } });
const live = (batchId) => prisma.$transaction(async (tx) => (await loadFlockLedger(tx, batchId)).balance.live);

test.before(reset);
test.after(async () => { await runUnscoped(() => prisma.farm.deleteMany({ where: { id: { in: [A, B] } } })); await prisma.$disconnect(); });

test("cancelling a loss moves it whole to VoidedRecord, writes an audit row and puts the birds back", async () => {
  await runAsFarm(A, async () => {
    const batch = await flock("Void flock 1");
    const loss = await prisma.mortalityEvent.create({ data: { batchId: batch.id, date: new Date("2026-10-05"), quantity: 5, kind: "DIED", reason: "heat" } });
    assert.equal(await live(batch.id), 95);

    const result = await voidRecord("MortalityEvent", loss.id, "Entered on the wrong flock", userA.id);
    assert.equal(result.liveBirdsBefore, 95);
    assert.equal(result.liveBirdsNow, 100);
    assert.equal(await live(batch.id), 100);
    assert.equal(await prisma.mortalityEvent.count({ where: { id: loss.id } }), 0);

    const kept = await prisma.voidedRecord.findFirst({ where: { entity: "MortalityEvent", entityId: loss.id } });
    assert.equal(kept.farmId, A);
    assert.equal(kept.batchId, batch.id);
    assert.equal(kept.reason, "Entered on the wrong flock");
    assert.equal(kept.voidedByUserId, userA.id);
    assert.equal(kept.snapshot.quantity, 5);
    assert.equal(kept.snapshot.reason, "heat");
    assert.equal(kept.snapshot.date, "2026-10-05T00:00:00.000Z");
    assert.equal(kept.snapshot.provenance, "SELF_REPORTED");

    const audit = await prisma.auditLog.findFirst({ where: { action: "VOID", entity: "MortalityEvent", entityId: loss.id } });
    assert.ok(audit);
    assert.equal(JSON.parse(audit.afterJson).liveBirds, 100);
    assert.equal(await wasVoided(prisma, "MortalityEvent", loss.id), true);
  });
});

test("cancelling the same record again finds nothing and changes nothing", async () => {
  await runAsFarm(A, async () => {
    const batch = await flock("Void flock 2");
    const loss = await prisma.mortalityEvent.create({ data: { batchId: batch.id, date: new Date("2026-10-06"), quantity: 3 } });
    await voidRecord("MortalityEvent", loss.id, "Typed twice", userA.id);
    await assert.rejects(() => voidRecord("MortalityEvent", loss.id, "Typed twice", userA.id), (e) => e instanceof VoidError && e.code === "NOT_FOUND");
    assert.equal(await prisma.voidedRecord.count({ where: { entityId: loss.id } }), 1);
    assert.equal(await live(batch.id), 100);
  });
});

test("a failure part-way rolls everything back: the record stays and nothing is half-cancelled", async () => {
  await runAsFarm(A, async () => {
    const batch = await flock("Void flock 3");
    const loss = await prisma.mortalityEvent.create({ data: { batchId: batch.id, date: new Date("2026-10-07"), quantity: 4 } });
    // A stale tombstone with the same id makes the VoidedRecord insert fail inside the transaction.
    await prisma.voidedRecord.create({ data: { entity: "MortalityEvent", entityId: loss.id, snapshot: {}, reason: "stale" } });
    await assert.rejects(() => voidRecord("MortalityEvent", loss.id, "Should roll back", userA.id));
    assert.equal(await prisma.mortalityEvent.count({ where: { id: loss.id } }), 1);
    assert.equal(await prisma.auditLog.count({ where: { action: "VOID", entityId: loss.id } }), 0);
    assert.equal(await live(batch.id), 96);
  });
});

test("feed use and feed purchases cancel the same way", async () => {
  await runAsFarm(A, async () => {
    const batch = await flock("Void flock 4");
    const use = await prisma.feedUsage.create({ data: { batchId: batch.id, date: new Date("2026-10-08"), feedType: "Starter", quantityKg: "12.500", costMinor: 1500 } });
    const bought = await prisma.feedPurchase.create({ data: { batchId: batch.id, date: new Date("2026-10-08"), feedType: "Starter", bagSizeKg: "25.000", quantityBags: "2.000", unitCostMinor: 5500 } });
    await voidRecord("FeedUsage", use.id, "Wrong pen", userA.id);
    await voidRecord("FeedPurchase", bought.id, "Supplier invoice entered twice", userA.id);
    assert.equal(await prisma.feedUsage.count({ where: { id: use.id } }), 0);
    assert.equal(await prisma.feedPurchase.count({ where: { id: bought.id } }), 0);
    const kept = await prisma.voidedRecord.findFirst({ where: { entityId: use.id } });
    assert.equal(kept.snapshot.quantityKg, "12.5");
    assert.equal((await voidedRecords()).length >= 2, true);
  });
});

test("daily-check records and missing reasons are refused before anything is touched", async () => {
  await runAsFarm(A, async () => {
    const batch = await flock("Void flock 5");
    const daily = await prisma.feedUsage.create({ data: { id: "daily:void-test-" + Date.now(), batchId: batch.id, date: new Date("2026-10-09"), feedType: "Starter", quantityKg: "5", costMinor: 0 } });
    await assert.rejects(() => voidRecord("FeedUsage", daily.id, "Not here", userA.id), (e) => e instanceof VoidError && e.code === "DAILY_CHECK");
    const loss = await prisma.mortalityEvent.create({ data: { batchId: batch.id, date: new Date("2026-10-09"), quantity: 1 } });
    await assert.rejects(() => voidRecord("MortalityEvent", loss.id, " ", userA.id), (e) => e instanceof VoidError && e.code === "REASON");
    assert.equal(await prisma.feedUsage.count({ where: { id: daily.id } }), 1);
    assert.equal(await prisma.mortalityEvent.count({ where: { id: loss.id } }), 1);
  });
});

test("one farm can neither cancel nor see another farm's records or cancellations", async () => {
  const { loss, batchId } = await runAsFarm(A, async () => {
    const batch = await flock("Void flock 6");
    const loss = await prisma.mortalityEvent.create({ data: { batchId: batch.id, date: new Date("2026-10-10"), quantity: 2 } });
    return { loss, batchId: batch.id };
  });
  await runAsFarm(B, async () => {
    await assert.rejects(() => voidRecord("MortalityEvent", loss.id, "Not my farm", userB.id), (e) => e instanceof VoidError && e.code === "NOT_FOUND");
    assert.equal(await prisma.voidedRecord.count(), 0);
    assert.equal(await wasVoided(prisma, "MortalityEvent", loss.id), false);
  });
  await runAsFarm(A, async () => {
    assert.equal(await prisma.mortalityEvent.count({ where: { id: loss.id } }), 1);
    await voidRecord("MortalityEvent", loss.id, "Real mistake", userA.id);
    assert.equal(await live(batchId), 100);
  });
  await runAsFarm(B, async () => {
    assert.equal(await prisma.voidedRecord.count(), 0);
    assert.deepEqual(await voidedRecords(), []);
  });
});

test("a cancelled record can be restored exactly as it was, once, and only by its own farm", async () => {
  const { loss, tomb, batchId } = await runAsFarm(A, async () => {
    const batch = await flock("Restore flock");
    const loss = await prisma.mortalityEvent.create({ data: { batchId: batch.id, date: new Date("2026-10-11"), quantity: 6, kind: "CULLED", reason: "weak" } });
    await voidRecord("MortalityEvent", loss.id, "Thought it was a mistake", userA.id);
    const tomb = await prisma.voidedRecord.findFirst({ where: { entityId: loss.id } });
    return { loss, tomb, batchId: batch.id };
  });
  await runAsFarm(B, () => assert.rejects(() => restoreRecord(tomb.id, userB.id), (e) => e instanceof VoidError && e.code === "NOT_FOUND"));
  await runAsFarm(A, async () => {
    const r = await restoreRecord(tomb.id, userA.id);
    assert.equal(r.liveBirdsNow, 94);
    const back = await prisma.mortalityEvent.findFirst({ where: { id: loss.id } });
    assert.equal(back.quantity, 6);
    assert.equal(back.kind, "CULLED");
    assert.equal(back.reason, "weak");
    assert.equal(back.date.toISOString(), loss.date.toISOString());
    assert.equal(await prisma.voidedRecord.count({ where: { id: tomb.id } }), 0);
    assert.equal(await prisma.auditLog.count({ where: { action: "RESTORE", entityId: loss.id } }), 1);
    await assert.rejects(() => restoreRecord(tomb.id, userA.id), (e) => e instanceof VoidError && e.code === "NOT_FOUND");
    assert.equal(await live(batchId), 94);
  });
});
