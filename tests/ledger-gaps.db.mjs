// AgriData 1b against a real database: live-bird dispositions, flock split and merge, paired farm-to-farm transfers,
// feed stock counts and slaughter cancellation. Every balance comes from the existing ledgers; transfers conserve birds
// across farms; failures roll back; one farm never reads or changes another farm's records.
// Needs a disposable database (its name must end in _test), after `npx prisma db push`:
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/ledger-gaps.db.mjs
// Run it again with FARM_RLS_DATABASE_URL set to check the restricted (row-security) database mode.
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
const { loadFlockLedger } = await import("../lib/flock-ledger.ts");
const gaps = await import("../lib/ledger-gaps.ts");
const { LedgerGapError } = gaps;

const run = randomUUID().slice(0, 6);
const A = "gap-a-" + run, B = "gap-b-" + run, C = "gap-c-" + run;
const users = {};

test.before(async () => {
  await runUnscoped(async () => {
    for (const [id, name] of [[A, "Gap farm A"], [B, "Gap farm B"], [C, "Gap farm C"]]) await prisma.farm.create({ data: { id, name } });
  });
  for (const farm of [A, B, C]) users[farm] = (await runAsFarm(farm, () => prisma.user.create({ data: { name: "Owner", email: `${farm}@example.test`, role: "OWNER" } }))).id;
});
// Same order as lib/farm-deletion.ts: stock lots (held by a RESTRICT relation to products) and purchases go first.
test.after(async () => {
  await runUnscoped(async () => {
    const farms = { in: [A, B, C] };
    await prisma.inventoryItem.deleteMany({ where: { product: { farmId: farms } } });
    await prisma.feedPurchase.deleteMany({ where: { OR: [{ farmId: farms }, { batch: { farmId: farms } }] } });
    await prisma.farm.deleteMany({ where: { id: farms } });
  });
  await prisma.$disconnect();
});

const day = (s) => new Date(s + "T00:00:00.000Z");
const flock = (name, birds = 100, start = "2026-09-01") => prisma.batch.create({ data: { name, startDate: day(start), initialChicks: birds, chickCostMinor: 0, status: "ACTIVE" } });
const live = (batchId, asOf) => prisma.$transaction(async (tx) => (await loadFlockLedger(tx, batchId, asOf)).balance.live);
const isGap = (pattern) => (e) => e instanceof LedgerGapError && (!pattern || pattern.test(e.message));

// ---- 1. Live-bird dispositions ------------------------------------------------------------------------------------

test("a live sale and household use each reduce the flock exactly once; cancelling gives the birds back", async () => {
  await runAsFarm(A, async () => {
    const b = await flock("Live sale flock");
    await prisma.$transaction((tx) => gaps.recordLiveDisposition(tx, { batchId: b.id, type: "LIVE_SALE", date: day("2026-10-01"), quantity: 12, referenceType: "SALE_ITEM", reference: "sale-line-1", userId: users[A] }));
    await prisma.$transaction((tx) => gaps.recordLiveDisposition(tx, { batchId: b.id, type: "HOUSEHOLD", date: day("2026-10-02"), quantity: 3, referenceType: "HOUSEHOLD", reference: "house-1", userId: users[A] }));
    assert.equal(await live(b.id), 85);
    const ledger = await prisma.$transaction((tx) => loadFlockLedger(tx, b.id));
    assert.equal(ledger.balance.liveSales, 12);
    assert.equal(ledger.balance.household, 3);
    assert.equal(ledger.balance.mortality, 0, "never folded into losses");
    await prisma.$transaction((tx) => gaps.voidLiveDispositions(tx, "SALE_ITEM", ["sale-line-1"], users[A], "Order cancelled"));
    assert.equal(await live(b.id), 97);
    await prisma.$transaction((tx) => gaps.voidLiveDispositions(tx, "SALE_ITEM", ["sale-line-1"], users[A], "Order cancelled"));
    assert.equal(await live(b.id), 97, "cancelling twice changes nothing");
  });
});

test("selling more live birds than the flock has is refused and writes nothing", async () => {
  await runAsFarm(A, async () => {
    const b = await flock("Small flock", 5);
    await assert.rejects(() => prisma.$transaction((tx) => gaps.recordLiveDisposition(tx, { batchId: b.id, type: "LIVE_SALE", date: day("2026-10-01"), quantity: 6, referenceType: "SALE_ITEM", reference: "x" })), isGap());
    assert.equal(await prisma.birdMovement.count({ where: { batchId: b.id } }), 0);
  });
});

test("a processed-meat sale line does not touch the live-bird count", async () => {
  await runAsFarm(A, async () => {
    const b = await flock("Meat flock");
    await prisma.sale.create({ data: { date: day("2026-10-03"), totalMinor: 1000, items: { create: [{ batchId: b.id, description: "Whole dressed chicken", quantity: 4, unitPriceMinor: 250, totalMinor: 1000, liveBirds: false }] } } });
    assert.equal(await live(b.id), 100);
  });
});

// ---- 2. Split and merge ---------------------------------------------------------------------------------------------

test("a split conserves birds across the source, a new flock and an existing flock, and keeps earlier counts", async () => {
  await runAsFarm(A, async () => {
    const source = await flock("Split source", 100);
    const existing = await flock("Split target", 50);
    const r = await gaps.recordLineage({ kind: "SPLIT", date: day("2026-10-10"), sources: [{ batchId: source.id, quantity: 0 }], targets: [{ name: "Split child", quantity: 30 }, { existingBatchId: existing.id, quantity: 20 }] }, users[A]);
    const child = r.targets.find((id) => id !== existing.id);
    assert.equal(await live(source.id), 50);
    assert.equal(await live(existing.id), 70);
    assert.equal(await live(child), 30);
    assert.equal(50 + 70 + 30, 100 + 50, "no birds created or lost");
    assert.equal(await live(source.id, day("2026-10-09")), 100, "as-of before the split is unchanged");
    const row = await prisma.batch.findFirst({ where: { id: child } });
    assert.equal(row.derivedFromLineageId, r.lineageId);
    assert.equal(row.initialChicks, 30);
    assert.ok(row.hatchDate, "the birds keep their age");
    assert.equal(await prisma.birdMovement.count({ where: { referenceType: "LINEAGE", reference: r.lineageId } }), 3);
  });
});

test("a merge conserves birds and empty sources close", async () => {
  await runAsFarm(A, async () => {
    const one = await flock("Merge one", 40), two = await flock("Merge two", 25);
    const r = await gaps.recordLineage({ kind: "MERGE", date: day("2026-10-11"), sources: [{ batchId: one.id, quantity: 40 }, { batchId: two.id, quantity: 20 }], targets: [{ name: "Merged", quantity: 0 }] }, users[A]);
    assert.equal(await live(r.targets[0]), 60);
    assert.equal(await live(one.id), 0);
    assert.equal(await live(two.id), 5);
    assert.equal((await prisma.batch.findFirst({ where: { id: one.id } })).status, "CLOSED");
  });
});

test("a split that asks for more birds than the source has rolls back completely", async () => {
  await runAsFarm(A, async () => {
    const source = await flock("Short source", 10);
    const lineagesBefore = await prisma.flockLineage.count();
    const flocksBefore = await prisma.batch.count();
    await assert.rejects(() => gaps.recordLineage({ kind: "SPLIT", date: day("2026-10-12"), sources: [{ batchId: source.id, quantity: 0 }], targets: [{ name: "Too many", quantity: 11 }] }, users[A]), isGap(/had 10 birds/));
    assert.equal(await prisma.flockLineage.count(), lineagesBefore);
    assert.equal(await prisma.batch.count(), flocksBefore);
    assert.equal(await live(source.id), 10);
  });
});

// ---- 3. Farm-to-farm bird transfers ---------------------------------------------------------------------------------

test("an internal transfer is paired once, idempotent, and counted once across the two farms", async () => {
  const src = await runAsFarm(A, () => flock("Sender flock", 100));
  const dst = await runAsFarm(B, () => flock("Receiver flock", 20));
  const sid = randomUUID();
  const sent = await runAsFarm(A, () => gaps.dispatchTransfer({ kind: "BIRDS", date: day("2026-10-15"), external: false, batchId: src.id, quantity: 10, submissionId: sid }, users[A]));
  const again = await runAsFarm(A, () => gaps.dispatchTransfer({ kind: "BIRDS", date: day("2026-10-15"), external: false, batchId: src.id, quantity: 10, submissionId: sid }, users[A]));
  assert.equal(again.repeated, true);
  assert.equal(again.transfer.reference, sent.transfer.reference);
  const ref = sent.transfer.reference;
  assert.equal(await runAsFarm(A, () => live(src.id)), 90);

  const listed = await runAsFarm(A, () => gaps.listTransfers());
  assert.equal(listed.find((t) => t.reference === ref).state, "IN_TRANSIT");

  const got = await runAsFarm(B, () => gaps.receiveTransfer({ reference: ref, date: day("2026-10-15"), receivedQuantity: 10, batchId: dst.id }, users[B]));
  assert.equal(got.transfer.status, "RECEIVED");
  const twice = await runAsFarm(B, () => gaps.receiveTransfer({ reference: ref, date: day("2026-10-15"), receivedQuantity: 10, batchId: dst.id }, users[B]));
  assert.equal(twice.repeated, true);
  assert.equal(await runAsFarm(B, () => live(dst.id)), 30);
  assert.equal(await runAsFarm(A, () => live(src.id)) + await runAsFarm(B, () => live(dst.id)), 120, "counted once across farms");

  const third = await runAsFarm(C, () => flock("Third flock", 5));
  await assert.rejects(() => runAsFarm(C, () => gaps.receiveTransfer({ reference: ref, date: day("2026-10-16"), receivedQuantity: 10, batchId: third.id }, users[C])), isGap());
  assert.equal(await runAsFarm(C, () => live(third.id)), 5);
  await assert.rejects(() => runAsFarm(A, () => gaps.receiveTransfer({ reference: ref, date: day("2026-10-16"), receivedQuantity: 1, batchId: src.id }, users[A])), isGap());
  const view = await runAsFarm(A, () => gaps.listTransfers());
  assert.equal(view.find((t) => t.reference === ref).state, "RECEIVED");
});

test("partial, rejected and late receipts stay visible; returned birds come back only when the sender confirms", async () => {
  const src = await runAsFarm(A, () => flock("Partial sender", 50));
  const dst = await runAsFarm(B, () => flock("Partial receiver", 0));
  const { transfer } = await runAsFarm(A, () => gaps.dispatchTransfer({ kind: "BIRDS", date: day("2026-10-20"), external: false, batchId: src.id, quantity: 10 }, users[A]));
  await assert.rejects(() => runAsFarm(B, () => gaps.receiveTransfer({ reference: transfer.reference, date: day("2026-10-22"), receivedQuantity: 7, batchId: dst.id }, users[B])), isGap(/say why/));
  await runAsFarm(B, () => gaps.receiveTransfer({ reference: transfer.reference, date: day("2026-10-22"), receivedQuantity: 7, reason: "REJECTED_RETURNED", batchId: dst.id }, users[B]));
  assert.equal(await runAsFarm(B, () => live(dst.id)), 7);
  assert.equal(await runAsFarm(A, () => live(src.id)), 40, "returned birds are not back until confirmed");
  const senderView = (await runAsFarm(A, () => gaps.listTransfers())).find((t) => t.reference === transfer.reference);
  assert.equal(senderView.state, "PARTIAL");
  assert.equal(senderView.unresolved, 3);
  assert.equal(senderView.otherSideReason, "REJECTED_RETURNED");
  await runAsFarm(A, () => gaps.confirmTransferReturn(transfer.reference, 3, day("2026-10-23"), users[A]));
  assert.equal(await runAsFarm(A, () => live(src.id)), 43);
  assert.equal((await runAsFarm(A, () => gaps.listTransfers())).find((t) => t.reference === transfer.reference).unresolved, 0, "confirmed returns are no longer unresolved");
  await assert.rejects(() => runAsFarm(A, () => gaps.confirmTransferReturn(transfer.reference, 1, day("2026-10-23"), users[A])), isGap());

  const died = await runAsFarm(A, () => gaps.dispatchTransfer({ kind: "BIRDS", date: day("2026-10-24"), external: false, batchId: src.id, quantity: 5 }, users[A]));
  await runAsFarm(B, () => gaps.receiveTransfer({ reference: died.transfer.reference, date: day("2026-10-25"), receivedQuantity: 4, reason: "DIED_IN_TRANSIT", batchId: dst.id }, users[B]));
  const receiverView = (await runAsFarm(B, () => gaps.listTransfers())).find((t) => t.reference === died.transfer.reference);
  assert.equal(receiverView.deadOnArrival, 1, "a bird that died on the road is dead on arrival");
  assert.equal(receiverView.unresolved, 0);
  assert.equal((await runAsFarm(A, () => gaps.listTransfers())).find((t) => t.reference === died.transfer.reference).deadOnArrival, 1, "the sender sees the transit loss too");
  await assert.rejects(() => runAsFarm(A, () => gaps.confirmTransferReturn(died.transfer.reference, 1, day("2026-10-25"), users[A])), isGap());
});

test("an outside transfer is never matched; a cancelled one gives the birds back and cannot then be received", async () => {
  const src = await runAsFarm(A, () => flock("Outside sender", 30));
  const dst = await runAsFarm(B, () => flock("Would-be receiver", 0));
  const outside = await runAsFarm(A, () => gaps.dispatchTransfer({ kind: "BIRDS", date: day("2026-10-26"), external: true, counterpartName: "Neighbour not on Flockence", batchId: src.id, quantity: 4 }, users[A]));
  assert.equal(outside.transfer.status, "EXTERNAL");
  await assert.rejects(() => runAsFarm(B, () => gaps.receiveTransfer({ reference: outside.transfer.reference, date: day("2026-10-26"), receivedQuantity: 4, batchId: dst.id }, users[B])), isGap(/outside Flockence/));
  assert.equal((await runAsFarm(A, () => gaps.listTransfers())).find((t) => t.reference === outside.transfer.reference).state, "EXTERNAL");

  const pending = await runAsFarm(A, () => gaps.dispatchTransfer({ kind: "BIRDS", date: day("2026-10-27"), external: false, batchId: src.id, quantity: 6 }, users[A]));
  assert.equal(await runAsFarm(A, () => live(src.id)), 20);
  await runAsFarm(A, () => gaps.cancelTransfer(pending.transfer.reference, "Truck broke down", users[A]));
  assert.equal(await runAsFarm(A, () => live(src.id)), 26);
  const again = await runAsFarm(A, () => gaps.cancelTransfer(pending.transfer.reference, "Truck broke down", users[A]));
  assert.equal(again.repeated, true);
  assert.equal(await runAsFarm(A, () => live(src.id)), 26);
  await assert.rejects(() => runAsFarm(B, () => gaps.receiveTransfer({ reference: pending.transfer.reference, date: day("2026-10-28"), receivedQuantity: 6, batchId: dst.id }, users[B])), isGap());
  assert.equal(await runAsFarm(B, () => live(dst.id)), 0);
});

test("a received transfer cannot be cancelled by the sender", async () => {
  const src = await runAsFarm(A, () => flock("Late cancel sender", 10));
  const dst = await runAsFarm(B, () => flock("Late cancel receiver", 0));
  const { transfer } = await runAsFarm(A, () => gaps.dispatchTransfer({ kind: "BIRDS", date: day("2026-10-29"), external: false, batchId: src.id, quantity: 2 }, users[A]));
  await runAsFarm(B, () => gaps.receiveTransfer({ reference: transfer.reference, date: day("2026-10-29"), receivedQuantity: 2, batchId: dst.id }, users[B]));
  await assert.rejects(() => runAsFarm(A, () => gaps.cancelTransfer(transfer.reference, "Changed my mind", users[A])), isGap(/already received/));
  assert.equal(await runAsFarm(A, () => live(src.id)), 8);
});

test("transfers stay inside their farm: another farm cannot list or cancel them", async () => {
  const src = await runAsFarm(A, () => flock("Private sender", 10));
  const { transfer } = await runAsFarm(A, () => gaps.dispatchTransfer({ kind: "BIRDS", date: day("2026-10-30"), external: false, batchId: src.id, quantity: 1 }, users[A]));
  const cList = await runAsFarm(C, () => gaps.listTransfers());
  assert.ok(!cList.some((t) => t.reference === transfer.reference));
  await assert.rejects(() => runAsFarm(C, () => gaps.cancelTransfer(transfer.reference, "Not mine", users[C])), isGap(/not found/i));
  assert.equal(await runAsFarm(C, () => prisma.farmTransfer.count({ where: { reference: transfer.reference } })), 0);
});

// ---- 4. Feed stock counts and feed transfers ------------------------------------------------------------------------

test("feed counts reconcile purchases, transfers, issues and returns; a gap needs a reason; no opening count means not reconciled", async () => {
  await runAsFarm(A, async () => {
    const b = await flock("Feed flock");
    const first = await gaps.recordStockCount({ feedType: "Grower", quantity: 4, unit: "BAG:25", countedAt: new Date("2026-11-01T08:00:00Z") }, users[A]);
    assert.equal(first.reconciliation.status, "NOT_RECONCILED");
    assert.equal(first.reconciliation.bookKg, null);
    await prisma.feedPurchase.create({ data: { date: new Date("2026-11-02T10:00:00Z"), feedType: "Grower", bagSizeKg: "22.680", quantityBags: "2.000", unitCostMinor: 5000 } });
    await prisma.feedUsage.create({ data: { batchId: b.id, date: new Date("2026-11-03T07:00:00Z"), feedType: "Grower", quantityKg: "30", returnedKg: "5", spillageKg: "2", leftoverKg: "4", costMinor: 0 } });
    // book = 100 + 45.36 − 30 + 5 = 120.36 (spillage and leftovers are in the feeders, not the store)
    await assert.rejects(() => gaps.recordStockCount({ feedType: "grower", quantity: 110, unit: "KG", countedAt: new Date("2026-11-04T08:00:00Z") }, users[A]), isGap(/120.36/));
    const second = await gaps.recordStockCount({ feedType: "grower", quantity: 110, unit: "KG", countedAt: new Date("2026-11-04T08:00:00Z"), reason: "Rats got into two bags" }, users[A]);
    assert.equal(second.reconciliation.status, "RECONCILED");
    assert.equal(second.reconciliation.bookKg, 120.36);
    assert.equal(second.reconciliation.varianceKg, -10.36);
    assert.equal(second.count.enteredUnit, "KG");
    const report = await gaps.feedStoreReport();
    const grower = report.find((f) => f.feedType.toLowerCase() === "grower");
    assert.equal(grower.periods[0].status, "NOT_RECONCILED");
    assert.equal(grower.periods[1].varianceKg, -10.36);
    assert.equal(grower.periods.at(-1).status, "NOT_RECONCILED", "the open period after the last count is not reconciled yet");
    assert.equal(await prisma.feedStockCount.count(), 2, "earlier counts are never changed");
  });
});

test("a feed transfer moves kilograms from one store to the other and shows any shortfall", async () => {
  const sent = await runAsFarm(A, () => gaps.dispatchTransfer({ kind: "FEED", date: new Date("2026-11-05T09:00:00Z"), external: false, quantity: 2, unit: "BAG:25", feedType: "Finisher" }, users[A]));
  assert.equal(Number(sent.transfer.quantity), 50);
  await runAsFarm(B, () => gaps.receiveTransfer({ reference: sent.transfer.reference, date: new Date("2026-11-05T12:00:00Z"), receivedQuantity: 48, reason: "SPOILED" }, users[B]));
  await runAsFarm(A, () => gaps.recordStockCount({ feedType: "Finisher", quantity: 100, unit: "KG", countedAt: new Date("2026-11-05T08:00:00Z") }, users[A]));
  const a = await runAsFarm(A, () => gaps.recordStockCount({ feedType: "Finisher", quantity: 50, unit: "KG", countedAt: new Date("2026-11-06T08:00:00Z") }, users[A]));
  assert.equal(a.reconciliation.transferredOutKg, 50);
  assert.equal(a.reconciliation.varianceKg, 0);
  await runAsFarm(B, () => gaps.recordStockCount({ feedType: "Finisher", quantity: 0, unit: "KG", countedAt: new Date("2026-11-05T08:00:00Z") }, users[B]));
  const b = await runAsFarm(B, () => gaps.recordStockCount({ feedType: "Finisher", quantity: 48, unit: "KG", countedAt: new Date("2026-11-06T08:00:00Z") }, users[B]));
  assert.equal(b.reconciliation.transferredInKg, 48);
  assert.equal(b.reconciliation.varianceKg, 0);
  const view = (await runAsFarm(A, () => gaps.listTransfers())).find((t) => t.reference === sent.transfer.reference);
  assert.equal(view.unresolved, 2);
});

// ---- 5. Slaughter cancellation ---------------------------------------------------------------------------------------

async function slaughterWithStock(name) {
  const b = await flock(name, 100);
  const event = await prisma.slaughterEvent.create({ data: { batchId: b.id, date: day("2026-10-20"), sentQuantity: 40, slaughtered: 38, condemned: 1, deadOnArrival: 1, slaughterCostMinor: 0, dressedWeightKg: "70.000" } });
  const product = await prisma.product.upsert({ where: { farmId_name: { farmId: currentFarm(), name: "Whole dressed chicken" } }, update: {}, create: { name: "Whole dressed chicken", unit: "each" } });
  const item = await prisma.inventoryItem.create({ data: { productId: product.id, batchId: b.id, quantity: 38, weightKg: "70.000" } });
  await prisma.processingOutput.create({ data: { batchId: b.id, slaughterEventId: event.id, productName: "Whole dressed chicken", category: "CARCASS", quantity: 38, unit: "each", weightKg: "70.000", inventoryItemId: item.id } });
  await prisma.inventoryMovement.create({ data: { inventoryItemId: item.id, productId: product.id, batchId: b.id, date: day("2026-10-20"), movementType: "PRODUCTION", quantity: 38, unit: "each" } });
  return { b, event, item };
}
let currentFarm = () => A;

test("cancelling a slaughter reverses its own stock lot, restores the birds and is safe to repeat", async () => {
  currentFarm = () => A;
  await runAsFarm(A, async () => {
    const { b, event, item } = await slaughterWithStock("Cancel slaughter flock");
    assert.equal(await live(b.id), 60);
    const result = await gaps.cancelSlaughter(event.id, "Entered against the wrong flock", users[A]);
    assert.equal(result.liveBirdsNow, 100);
    assert.equal(result.stockLotsReversed, 1);
    const lot = await prisma.inventoryItem.findFirst({ where: { id: item.id } });
    assert.equal(Number(lot.quantity), 0);
    assert.equal(lot.status, "DISPOSED");
    const reversal = await prisma.inventoryMovement.findFirst({ where: { inventoryItemId: item.id, movementType: "ADJUSTMENT" } });
    assert.equal(Number(reversal.quantity), -38);
    assert.equal(reversal.referenceType, "SLAUGHTER_CANCELLED");
    assert.equal(await prisma.voidedRecord.count({ where: { entityId: event.id } }), 1);
    assert.equal(await prisma.processingOutput.count({ where: { slaughterEventId: event.id } }), 0);
    assert.equal((await prisma.batch.findFirst({ where: { id: b.id } })).status, "ACTIVE");
    const again = await gaps.cancelSlaughter(event.id, "Entered against the wrong flock", users[A]);
    assert.equal(again.repeated, true);
    assert.equal(await prisma.inventoryMovement.count({ where: { inventoryItemId: item.id, movementType: "ADJUSTMENT" } }), 1, "no double reversal");
  });
});

test("a slaughter whose meat has been sold cannot be cancelled, and nothing changes", async () => {
  currentFarm = () => A;
  await runAsFarm(A, async () => {
    const { b, event, item } = await slaughterWithStock("Sold slaughter flock");
    await prisma.inventoryItem.update({ where: { id: item.id }, data: { quantity: 30 } });
    await prisma.inventoryMovement.create({ data: { inventoryItemId: item.id, productId: item.productId, batchId: b.id, date: day("2026-10-21"), movementType: "SALE", quantity: 8, unit: "each" } });
    await assert.rejects(() => gaps.cancelSlaughter(event.id, "Mistake", users[A]), isGap(/already been sold/));
    assert.equal(await prisma.slaughterEvent.count({ where: { id: event.id } }), 1);
    assert.equal(Number((await prisma.inventoryItem.findFirst({ where: { id: item.id } })).quantity), 30);
    assert.equal(await live(b.id), 60);
    assert.equal(await prisma.voidedRecord.count({ where: { entityId: event.id } }), 0);
  });
});

test("another farm cannot cancel a slaughter, and sees none of the new records", async () => {
  currentFarm = () => A;
  const { event } = await runAsFarm(A, () => slaughterWithStock("Private slaughter flock"));
  await assert.rejects(() => runAsFarm(C, () => gaps.cancelSlaughter(event.id, "Not mine", users[C])), isGap(/not found/i));
  await runAsFarm(C, async () => {
    assert.equal(await prisma.flockLineage.count(), 0);
    assert.equal(await prisma.feedStockCount.count(), 0);
    assert.equal(await prisma.slaughterEvent.count({ where: { id: event.id } }), 0);
  });
  assert.equal(await runAsFarm(A, () => prisma.slaughterEvent.count({ where: { id: event.id } })), 1);
});

// ---- Owner's decisions (Dec 2026) -------------------------------------------------------------------------------------

test("live birds on an order stay reserved until it is out for delivery or completed, and come back if it goes back", async () => {
  await runAsFarm(A, async () => {
    const b = await flock("Order flock", 100);
    const sale = await prisma.sale.create({ data: { date: day("2026-10-05"), totalMinor: 2000, orderStatus: "NEW", items: { create: [{ batchId: b.id, description: "Live birds", quantity: 10, unitPriceMinor: 200, totalMinor: 2000, liveBirds: true }] } }, include: { items: true } });
    const at = (status) => prisma.$transaction((tx) => gaps.syncLiveSale(tx, { ...sale, orderStatus: status }, users[A], new Date("2026-10-06T12:00:00Z")));
    await at("NEW");
    assert.equal(await live(b.id), 100, "reserved, still on the farm");
    assert.equal((await gaps.reservedLiveBirds([b.id]))[b.id], 10);
    await at("OUT_FOR_DELIVERY");
    assert.equal(await live(b.id), 90);
    await at("OUT_FOR_DELIVERY");
    assert.equal(await live(b.id), 90, "repeating changes nothing");
    await at("READY");
    assert.equal(await live(b.id), 100, "moved back: the birds return");
    await at("COMPLETED");
    assert.equal(await live(b.id), 90);
    await at("CANCELLED");
    assert.equal(await live(b.id), 100);
  });
});

test("a split can be reversed while nothing was recorded since; afterwards it is refused", async () => {
  await runAsFarm(A, async () => {
    const source = await flock("Reverse source", 80);
    const r = await gaps.recordLineage({ kind: "SPLIT", date: day("2026-10-12"), sources: [{ batchId: source.id, quantity: 0 }], targets: [{ name: "Reverse child", quantity: 30 }] }, users[A]);
    assert.equal(await live(source.id), 50);
    const listed = (await gaps.listLineages()).find((l) => l.id === r.lineageId);
    assert.equal(listed.canReverse, true);
    const done = await gaps.reverseLineage(r.lineageId, "Entered the wrong pen", users[A]);
    assert.equal(done.removedFlocks, 1);
    assert.equal(await live(source.id), 80, "the birds are back");
    assert.equal(await prisma.batch.count({ where: { id: r.targets[0] } }), 0, "the flock it created is gone");
    assert.equal(await prisma.voidedRecord.count({ where: { entity: "Batch", entityId: r.targets[0] } }), 1, "and kept in the cancelled history");
    assert.equal((await gaps.reverseLineage(r.lineageId, "Again", users[A])).repeated, true);

    const r2 = await gaps.recordLineage({ kind: "SPLIT", date: day("2026-10-13"), sources: [{ batchId: source.id, quantity: 0 }], targets: [{ name: "Kept child", quantity: 20 }] }, users[A]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    await prisma.mortalityEvent.create({ data: { batchId: r2.targets[0], date: day("2026-10-14"), quantity: 1 } });
    await assert.rejects(() => gaps.reverseLineage(r2.lineageId, "Too late", users[A]), isGap(/recorded on these flocks after it/));
    assert.equal(await live(source.id), 60);
  });
});
