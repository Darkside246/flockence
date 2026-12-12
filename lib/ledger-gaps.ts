import { claimSubmission, keepSubmission } from "@/lib/submission";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { currentFarmId } from "@/lib/operations";
import { runUnscoped } from "@/lib/farm-scope";
import { lockFlockOperations } from "@/lib/poultry-lock";
import { closeIfEmpty, liveBirdsOn, loadFlockLedger, rebuildBirdProjections } from "@/lib/flock-ledger";
import { recordInventoryMovement } from "@/lib/inventory-ledger";
import { snapshotOf } from "@/lib/record-integrity-rules.mjs";
import {
  countNeedsReason, feedToKg, lineageCheck, newTransferReference, storeReconciliation, transferReceipt, validTransferReference,
  type LineageLeg, type StoreMovement,
} from "@/lib/ledger-gap-rules.mjs";

/**
 * AgriData 1b: the poultry ledger gaps, built on the existing ledgers. Every bird change is a BirdMovement that
 * lib/flock-ledger.ts reads; feed stock is reconciled from FeedPurchase, FeedUsage, FarmTransfer and FeedStockCount.
 * Nothing here keeps a second running total.
 */

type Tx = Prisma.TransactionClient;

// No constructor parameter properties: database tests run this file with Node's type stripping.
export class LedgerGapError extends Error {
  status: number;
  constructor(message: string, status = 409) { super(message); this.status = status; }
}

async function checkLedger(tx: Tx, batchId: string) {
  const after = await loadFlockLedger(tx, batchId);
  if (!after?.balance.ok) throw new LedgerGapError(after?.balance.error ?? "This does not fit the flock's other records.");
  await rebuildBirdProjections(tx, batchId);
  return after.balance.live as number;
}

async function ownBatch(tx: Tx, batchId: string) {
  const batch = await tx.batch.findFirst({ where: { id: batchId, farmId: currentFarmId() } });
  if (!batch) throw new LedgerGapError("Flock not found.", 404);
  return batch;
}

// ---------------------------------------------------------------------------------------------------------------
// 1. Live birds sold or taken for the household
// ---------------------------------------------------------------------------------------------------------------

/**
 * Live birds leaving the flock by sale or for the household, inside the caller's transaction (sale or household
 * record). Meat and eggs never come here: they leave stock, not the flock.
 */
export async function recordLiveDisposition(tx: Tx, input: {
  batchId: string; type: "LIVE_SALE" | "HOUSEHOLD"; date: Date; quantity: number;
  referenceType: "SALE_ITEM" | "HOUSEHOLD"; reference: string; userId?: string | null; notes?: string | null;
}) {
  if (!Number.isSafeInteger(input.quantity) || input.quantity < 1) throw new LedgerGapError("Live birds are counted in whole numbers above 0.", 400);
  await ownBatch(tx, input.batchId);
  await lockFlockOperations(tx, [input.batchId]);
  const live = await liveBirdsOn(tx, input.batchId, input.date);
  if (input.quantity > live) throw new LedgerGapError(`Only ${live} birds were in the flock on that date.`);
  const movement = await tx.birdMovement.create({ data: {
    farmId: currentFarmId(), batchId: input.batchId, date: input.date, type: input.type, quantity: input.quantity,
    referenceType: input.referenceType, reference: input.reference, createdByUserId: input.userId ?? null, notes: input.notes ?? null,
  } });
  const liveNow = await checkLedger(tx, input.batchId);
  await closeIfEmpty(tx, input.batchId, "CLOSED");
  return { movement, liveNow };
}

/** Order statuses at which live birds have physically left the farm: delivered, out for delivery, or collected. */
export const LIVE_BIRDS_LEAVE_AT = ["OUT_FOR_DELIVERY", "COMPLETED"];

/**
 * Keeps an order's live birds in step with its status (owner's decision, Dec 2026, following IFRS 15 "transfer of
 * control"): until the order is out for delivery or completed the birds are reserved and stay in the flock; at that
 * point they leave (dated that day); if the order goes back to an earlier status or is cancelled, they return.
 */
export async function syncLiveSale(tx: Tx, sale: { id: string; orderStatus: string; date: Date; items: Array<{ id: string; batchId: string | null; liveBirds: boolean; quantity: unknown; description: string }> }, userId: string | null, now = new Date()) {
  const lines = sale.items.filter((i) => i.liveBirds && i.batchId);
  if (!lines.length) return { left: 0, returned: 0 };
  const active = await tx.birdMovement.findMany({ where: { farmId: currentFarmId(), referenceType: "SALE_ITEM", reference: { in: lines.map((l) => l.id) }, voidedAt: null }, select: { reference: true } });
  const moved = new Set(active.map((a) => a.reference));
  if (LIVE_BIRDS_LEAVE_AT.includes(sale.orderStatus)) {
    let left = 0;
    // Leaving today (or on the sale date when it was recorded as already done in the past).
    const date = sale.date < now && sale.orderStatus === "COMPLETED" && !moved.size ? sale.date : now;
    for (const l of lines) if (!moved.has(l.id)) { await recordLiveDisposition(tx, { batchId: l.batchId!, type: "LIVE_SALE", date, quantity: Number(l.quantity), referenceType: "SALE_ITEM", reference: l.id, userId, notes: l.description }); left += 1; }
    return { left, returned: 0 };
  }
  const back = lines.filter((l) => moved.has(l.id)).map((l) => l.id);
  if (back.length) await voidLiveDispositions(tx, "SALE_ITEM", back, userId, sale.orderStatus === "CANCELLED" ? "Order cancelled" : `Order moved back to ${sale.orderStatus.toLowerCase().replace(/_/g, " ")}`);
  return { left: 0, returned: back.length };
}

/** Live birds reserved on orders that have not left yet, per flock. */
export async function reservedLiveBirds(batchIds?: string[]) {
  const lines = await prisma.saleItem.findMany({
    where: { liveBirds: true, batchId: batchIds ? { in: batchIds } : { not: null }, sale: { farmId: currentFarmId(), orderStatus: { in: ["NEW", "CONFIRMED", "PREPARING", "READY"] } } },
    select: { batchId: true, quantity: true },
  });
  const out: Record<string, number> = {};
  for (const l of lines) if (l.batchId) out[l.batchId] = (out[l.batchId] ?? 0) + Number(l.quantity);
  return out;
}

/** Cancels the live-bird movements of a sale or household record (e.g. the sale was cancelled). */
export async function voidLiveDispositions(tx: Tx, referenceType: "SALE_ITEM" | "HOUSEHOLD", references: string[], userId: string | null, why: string) {
  if (!references.length) return 0;
  const rows = await tx.birdMovement.findMany({ where: { farmId: currentFarmId(), referenceType, reference: { in: references }, voidedAt: null } });
  for (const batchId of [...new Set(rows.map((r) => r.batchId))]) await lockFlockOperations(tx, [batchId]);
  await tx.birdMovement.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { voidedAt: new Date(), voidReason: why.slice(0, 300), voidedByUserId: userId } });
  for (const batchId of [...new Set(rows.map((r) => r.batchId))]) {
    await checkLedger(tx, batchId);
    const batch = await tx.batch.findFirst({ where: { id: batchId }, select: { status: true } });
    const ledger = await loadFlockLedger(tx, batchId);
    if (batch?.status === "CLOSED" && (ledger?.balance.live ?? 0) > 0) await tx.batch.update({ where: { id: batchId }, data: { status: "ACTIVE" } });
  }
  return rows.length;
}

// ---------------------------------------------------------------------------------------------------------------
// 2. Flock split and merge
// ---------------------------------------------------------------------------------------------------------------

type NewTarget = { existingBatchId?: string | null; name?: string; house?: string | null; quantity: number };

/**
 * Splits one flock into others, or merges flocks into one, without creating or removing birds. Each leg is a
 * LINEAGE_OUT on its source and either a LINEAGE_IN on an existing target or the placement of a new target flock
 * (marked derivedFromLineageId, so its placement is never counted as new birds). Earlier records are not changed.
 */
export async function recordLineage(input: {
  kind: "SPLIT" | "MERGE"; date: Date; notes?: string | null;
  sources: Array<{ batchId: string; quantity: number }>; targets: NewTarget[];
}, userId: string, submission?: { key: string; input: unknown }) {
  const check = lineageCheck({ kind: input.kind, sources: input.sources as LineageLeg[], targets: input.targets as LineageLeg[] });
  if (!check.ok) throw new LedgerGapError(check.error, 400);
  const farmId = currentFarmId();
  return prisma.$transaction(async (tx) => {
    if (submission) await claimSubmission(tx, submission.key, "FlockLineage", submission.input);
    const sources = await Promise.all(input.sources.map((s) => ownBatch(tx, s.batchId)));
    const existing = await Promise.all(input.targets.filter((t) => t.existingBatchId).map((t) => ownBatch(tx, t.existingBatchId!)));
    await lockFlockOperations(tx, [...sources.map((b) => b.id), ...existing.map((b) => b.id)]);
    for (const b of [...sources, ...existing]) if (b.status !== "ACTIVE") throw new LedgerGapError(`${b.name} is not an active flock.`);
    for (const b of sources) if (input.date < b.startDate) throw new LedgerGapError(`${b.name} did not exist yet on that date.`);

    // What each source gives: a split sends every target's birds from the one source; a merge takes each source's own.
    const outs = input.kind === "SPLIT"
      ? input.targets.map((t) => ({ batchId: sources[0].id, quantity: t.quantity, target: t }))
      : input.sources.map((s) => ({ batchId: s.batchId, quantity: s.quantity, target: input.targets[0] }));
    for (const b of sources) {
      const leaving = outs.filter((o) => o.batchId === b.id).reduce((s, o) => s + o.quantity, 0);
      const live = await liveBirdsOn(tx, b.id, input.date);
      if (leaving > live) throw new LedgerGapError(`${b.name} had ${live} birds on that date, so ${leaving} cannot move.`);
    }

    const lineage = await tx.flockLineage.create({ data: { farmId, kind: input.kind, date: input.date, notes: input.notes ?? null, createdByUserId: userId } });
    const template = sources[0];
    const targetIds = new Map<NewTarget, string>();
    for (const t of input.targets) {
      if (t.existingBatchId) { targetIds.set(t, t.existingBatchId); continue; }
      const birds = input.kind === "SPLIT" ? t.quantity : check.total;
      const name = (t.name ?? "").trim().slice(0, 120) || `${template.name} (${input.kind === "SPLIT" ? "split" : "merged"} ${input.date.toISOString().slice(0, 10)})`;
      // The new flock keeps the birds' age: their hatch date (or the source's start date) carries over.
      const child = await tx.batch.create({ data: {
        farmId, name, startDate: input.date, status: "ACTIVE", initialChicks: birds, derivedFromLineageId: lineage.id, chickCostMinor: 0,
        species: template.species, productionType: template.productionType, layerStage: template.layerStage, breed: template.breed,
        strain: template.strain, sex: template.sex, hatchery: template.hatchery, supplierId: template.supplierId,
        hatchDate: template.hatchDate ?? template.startDate, lifecycleDateSource: "HATCH_DATE",
        targetSlaughterAgeDays: template.targetSlaughterAgeDays, slaughterDecisionMode: template.slaughterDecisionMode,
        targetLiveWeightKg: template.targetLiveWeightKg, targetDressedWeightKg: template.targetDressedWeightKg,
        expectedSlaughter: template.expectedSlaughter, placementHouse: t.house ?? null,
        placementNotes: `${input.kind === "SPLIT" ? "Split from" : "Merged from"} ${sources.map((s) => s.name).join(", ")} (lineage ${lineage.id}).`,
      } });
      targetIds.set(t, child.id);
    }
    for (const o of outs) {
      const targetId = targetIds.get(o.target)!;
      await tx.birdMovement.create({ data: { farmId, batchId: o.batchId, date: input.date, type: "LINEAGE_OUT", quantity: o.quantity, referenceType: "LINEAGE", reference: lineage.id, createdByUserId: userId, notes: `To ${targetId}` } });
      if (o.target.existingBatchId) {
        await tx.birdMovement.create({ data: { farmId, batchId: targetId, date: input.date, type: "LINEAGE_IN", quantity: o.quantity, referenceType: "LINEAGE", reference: lineage.id, createdByUserId: userId, toHouse: o.target.house ?? null, notes: `From ${o.batchId}` } });
      }
    }
    const balances: Record<string, number> = {};
    for (const id of new Set([...sources.map((s) => s.id), ...targetIds.values()])) balances[id] = await checkLedger(tx, id);
    for (const s of sources) await closeIfEmpty(tx, s.id, "CLOSED");
    await tx.auditLog.create({ data: { farmId, userId, action: input.kind, entity: "FlockLineage", entityId: lineage.id, afterJson: JSON.stringify({ outs: outs.map((o) => ({ from: o.batchId, to: targetIds.get(o.target), birds: o.quantity })), balances }) } });
    if (submission) await keepSubmission(tx, submission.key, "FlockLineage", lineage.id, submission.input);
    return { lineageId: lineage.id, targets: [...targetIds.values()], balances };
  });
}

/** Recent splits and merges, with whether each can still be reversed. */
export async function listLineages() {
  const farmId = currentFarmId();
  const rows = await prisma.flockLineage.findMany({ where: { farmId }, orderBy: { createdAt: "desc" }, take: 30 });
  return Promise.all(rows.map(async (l) => {
    const legs = await prisma.birdMovement.findMany({ where: { farmId, referenceType: "LINEAGE", reference: l.id }, select: { batchId: true, type: true, quantity: true, voidedAt: true } });
    const created = await prisma.batch.findMany({ where: { farmId, derivedFromLineageId: l.id }, select: { id: true, name: true, initialChicks: true } });
    const blocker = l.reversedAt ? null : await prisma.$transaction((tx) => reversalBlocker(tx, l));
    return { ...l, legs, created, canReverse: !l.reversedAt && !blocker, blocker };
  }));
}

/** Why a split or merge cannot be reversed, or null: anything recorded on its flocks after it was entered blocks it. */
async function reversalBlocker(tx: Tx, lineage: { id: string; createdAt: Date }) {
  const farmId = currentFarmId();
  const legs = await tx.birdMovement.findMany({ where: { farmId, referenceType: "LINEAGE", reference: lineage.id, voidedAt: null }, select: { batchId: true } });
  const created = await tx.batch.findMany({ where: { farmId, derivedFromLineageId: lineage.id }, select: { id: true } });
  const ids = [...new Set([...legs.map((l) => l.batchId), ...created.map((c) => c.id)])];
  const after = { gt: lineage.createdAt };
  const checks: Array<[string, Promise<number>]> = [
    ["a loss", tx.mortalityEvent.count({ where: { batchId: { in: ids }, createdAt: after } })],
    ["a bird movement", tx.birdMovement.count({ where: { batchId: { in: ids }, createdAt: after, OR: [{ referenceType: null }, { NOT: { referenceType: "LINEAGE", reference: lineage.id } }] } })],
    ["a slaughter", tx.slaughterEvent.count({ where: { batchId: { in: ids }, createdAt: after } })],
    ["feed put out", tx.feedUsage.count({ where: { batchId: { in: ids }, createdAt: after } })],
    ["a daily check", tx.dailyFlockCheck.count({ where: { batchId: { in: ids }, createdAt: after } })],
    ["a weighing", tx.weightRecord.count({ where: { batchId: { in: ids }, createdAt: after } })],
    ["a sale", tx.saleItem.count({ where: { batchId: { in: ids }, sale: { createdAt: after } } })],
    ["a head count", tx.birdCount.count({ where: { batchId: { in: ids }, createdAt: after, NOT: { note: { startsWith: "Calculated after" } } } })],
    ["a transfer", tx.farmTransfer.count({ where: { batchId: { in: ids }, createdAt: after } })],
  ];
  for (const [what, count] of checks) if ((await count) > 0) return `${what[0].toUpperCase() + what.slice(1)} was recorded on these flocks after it. Record a split or merge back instead.`;
  return null;
}

/**
 * Reverses a split or merge (owner's decision, Dec 2026, as farm and accounting systems do): only while nothing was
 * recorded on its flocks since. The legs are voided (kept, with the reason), flocks it created are removed (kept whole
 * in VoidedRecord; they have no other records by then), and the birds are back where they were. Repeating is harmless.
 */
export async function reverseLineage(lineageId: string, reason: string, userId: string) {
  const why = reason.trim().replace(/\s+/g, " ").slice(0, 300);
  if (why.length < 3) throw new LedgerGapError("Say why the split or merge is being reversed.", 400);
  const farmId = currentFarmId();
  return prisma.$transaction(async (tx) => {
    const lineage = await tx.flockLineage.findFirst({ where: { id: lineageId, farmId } });
    if (!lineage) throw new LedgerGapError("Split or merge not found.", 404);
    if (lineage.reversedAt) return { reversed: true, repeated: true };
    const legs = await tx.birdMovement.findMany({ where: { farmId, referenceType: "LINEAGE", reference: lineage.id, voidedAt: null } });
    const created = await tx.batch.findMany({ where: { farmId, derivedFromLineageId: lineage.id } });
    await lockFlockOperations(tx, [...legs.map((l) => l.batchId), ...created.map((c) => c.id)]);
    const blocker = await reversalBlocker(tx, lineage);
    if (blocker) throw new LedgerGapError(blocker);
    const now = new Date();
    await tx.birdMovement.updateMany({ where: { id: { in: legs.map((l) => l.id) } }, data: { voidedAt: now, voidReason: `Split or merge reversed: ${why}`, voidedByUserId: userId } });
    for (const b of created) {
      await tx.voidedRecord.create({ data: { farmId, entity: "Batch", entityId: b.id, batchId: b.id, snapshot: snapshotOf(b as unknown as Record<string, unknown>) as Prisma.InputJsonValue, reason: `Split or merge reversed: ${why}`, voidedByUserId: userId } });
      await tx.flockDayFact.deleteMany({ where: { batchId: b.id } });
      await tx.batch.delete({ where: { id: b.id } });
    }
    const balances: Record<string, number> = {};
    for (const id of new Set(legs.map((l) => l.batchId).filter((id) => !created.some((c) => c.id === id)))) {
      balances[id] = await checkLedger(tx, id);
      const batch = await tx.batch.findFirst({ where: { id }, select: { status: true } });
      if (batch?.status === "CLOSED" && balances[id] > 0) await tx.batch.update({ where: { id }, data: { status: "ACTIVE" } });
    }
    await tx.flockLineage.update({ where: { id: lineage.id }, data: { reversedAt: now, reversedByUserId: userId, reverseReason: why } });
    await tx.auditLog.create({ data: { farmId, userId, action: "REVERSE", entity: "FlockLineage", entityId: lineage.id, afterJson: JSON.stringify({ why, removedFlocks: created.map((c) => c.id), balances }) } });
    return { reversed: true, repeated: false, removedFlocks: created.length, balances };
  });
}

// ---------------------------------------------------------------------------------------------------------------
// 3 and 4. Transfers of live birds or feed between farms
// ---------------------------------------------------------------------------------------------------------------
//
// Each farm writes only its own end, inside its own farm boundary. The unique index on (reference, role) decides every
// race: a receipt inserts the RECEIVER row in the receiving farm; a cancel inserts a CANCELLED marker in that same
// RECEIVER slot, kept in the sender's own farm. Whichever lands first wins and the other is refused, atomically, with no
// cross-farm read inside a transaction (the restricted database mode refuses those). The other end's kind, quantity
// and status are read by reference only, before the transaction, for checks and display.
//   Sender's flock: birds leave at dispatch (FARM_TRANSFER_OUT). Until received they are in transit, shown on the
//   transfer. Receiver's flock: the birds accepted arrive (FARM_TRANSFER_IN). A shortfall stays visible on both ends;
//   birds refused and sent back are confirmed by the sender when they arrive (FARM_TRANSFER_RETURN).
//   Across farms: dispatched = received + returned + unresolved; no bird is counted twice or lost from the totals.

/** The other end of a transfer, read by reference only (never by farm), with the fields a counterpart may see. */
function counterpart(reference: string, role: "SENDER" | "RECEIVER") {
  return runUnscoped(() => prisma.farmTransfer.findUnique({
    where: { reference_role: { reference, role } },
    select: { farmId: true, kind: true, quantity: true, unit: true, date: true, status: true, external: true, receivedQuantity: true, receivedAt: true, discrepancyReason: true, feedType: true },
  }));
}
const farmName = (farmId: string) => runUnscoped(() => prisma.farm.findUnique({ where: { id: farmId }, select: { name: true } })).then((f) => f?.name ?? "Another farm");
const isUniqueClash = (error: unknown) => (error as { code?: string } | null)?.code === "P2002";

export async function dispatchTransfer(input: {
  kind: "BIRDS" | "FEED"; date: Date; external: boolean; counterpartName?: string | null; submissionId?: string | null; notes?: string | null;
  batchId?: string; quantity: number; feedType?: string; feedProductId?: string | null; unit?: string;
}, userId: string) {
  const farmId = currentFarmId();
  const id = input.submissionId && /^[A-Za-z0-9-]{8,64}$/.test(input.submissionId) ? "xfer:" + input.submissionId : undefined;
  return prisma.$transaction(async (tx) => {
    if (id) { const again = await tx.farmTransfer.findUnique({ where: { id } }); if (again) return { transfer: again, repeated: true }; }
    const reference = newTransferReference();
    let quantity: number, unit: string, batchId: string | null = null;
    if (input.kind === "BIRDS") {
      if (!input.batchId) throw new LedgerGapError("Choose the flock the birds leave from.", 400);
      if (!Number.isSafeInteger(input.quantity) || input.quantity < 1) throw new LedgerGapError("Birds are counted in whole numbers above 0.", 400);
      await ownBatch(tx, input.batchId);
      await lockFlockOperations(tx, [input.batchId]);
      const live = await liveBirdsOn(tx, input.batchId, input.date);
      if (input.quantity > live) throw new LedgerGapError(`Only ${live} birds were in the flock on that date.`);
      quantity = input.quantity; unit = "birds"; batchId = input.batchId;
    } else {
      const kg = feedToKg(input.quantity, input.unit ?? "KG");
      if (!kg || kg.kg <= 0) throw new LedgerGapError("Enter the feed sent, in kg, lb or bags of a stated size.", 400);
      if (!input.feedType?.trim()) throw new LedgerGapError("Say which feed was sent.", 400);
      quantity = kg.kg; unit = "kg";
    }
    const transfer = await tx.farmTransfer.create({ data: {
      ...(id ? { id } : {}), farmId, reference, kind: input.kind, role: "SENDER", external: input.external,
      counterpartName: input.counterpartName?.trim().slice(0, 120) || null, batchId, feedProductId: input.feedProductId ?? null,
      feedType: input.feedType?.trim().slice(0, 120) || null, quantity, unit, date: input.date, status: input.external ? "EXTERNAL" : "PENDING",
      notes: input.notes?.slice(0, 500) ?? null, createdByUserId: userId,
    } });
    if (batchId) {
      await tx.birdMovement.create({ data: { farmId, batchId, date: input.date, type: "FARM_TRANSFER_OUT", quantity, referenceType: "FARM_TRANSFER", reference, createdByUserId: userId, notes: input.external ? `To ${transfer.counterpartName ?? "a party outside Flockence"}` : null } });
      await checkLedger(tx, batchId);
      await closeIfEmpty(tx, batchId, "CLOSED");
    }
    await tx.auditLog.create({ data: { farmId, userId, action: "TRANSFER_DISPATCH", entity: "FarmTransfer", entityId: transfer.id, afterJson: JSON.stringify({ reference, kind: input.kind, quantity, unit, external: input.external }) } });
    return { transfer, repeated: false };
  });
}

export async function receiveTransfer(input: {
  reference: string; date: Date; receivedQuantity: number; reason?: string | null; batchId?: string; feedType?: string; feedProductId?: string | null; notes?: string | null;
}, userId: string) {
  if (!validTransferReference(input.reference)) throw new LedgerGapError("Enter the transfer reference, like TR-ABCD-EFGH.", 400);
  const reference = input.reference.trim().toUpperCase();
  const farmId = currentFarmId();
  const own = await prisma.farmTransfer.findUnique({ where: { reference_role: { reference, role: "RECEIVER" } } });
  if (own) return { transfer: own, repeated: true }; // this farm already received it
  const sender = await counterpart(reference, "SENDER");
  if (!sender) throw new LedgerGapError("No transfer has that reference.", 404);
  if (sender.farmId === farmId) throw new LedgerGapError("This farm sent that transfer; the other farm receives it.");
  if (sender.external) throw new LedgerGapError("That transfer went to a party outside Flockence, so it cannot be received here.");
  if (sender.status === "CANCELLED") throw new LedgerGapError("The sender cancelled that transfer.");
  if (input.date < sender.date) throw new LedgerGapError("It cannot be received before it was sent.", 400);
  const kind = sender.kind as "BIRDS" | "FEED";
  const sent = Number(sender.quantity);
  const answer = transferReceipt({ sent, received: input.receivedQuantity, reason: input.reason ?? null, kind });
  if (!answer.ok) throw new LedgerGapError(answer.error, 400);
  const senderName = await farmName(sender.farmId);
  try {
    return await prisma.$transaction(async (tx) => {
      let batchId: string | null = null;
      if (kind === "BIRDS" && input.receivedQuantity > 0) {
        if (!input.batchId) throw new LedgerGapError("Choose the flock the birds join.", 400);
        const batch = await ownBatch(tx, input.batchId);
        if (batch.status !== "ACTIVE") throw new LedgerGapError("Choose an active flock.");
        await lockFlockOperations(tx, [batch.id]);
        batchId = batch.id;
      }
      // The insert claims the RECEIVER slot; a cancel or another farm's receipt that got there first makes it fail.
      const transfer = await tx.farmTransfer.create({ data: {
        farmId, reference, kind, role: "RECEIVER", counterpartName: senderName, batchId,
        feedType: kind === "FEED" ? (input.feedType?.trim().slice(0, 120) || sender.feedType) : null, feedProductId: input.feedProductId ?? null,
        quantity: sent, unit: sender.unit, date: input.date, status: answer.status, receivedQuantity: input.receivedQuantity, receivedAt: input.date,
        discrepancyReason: answer.short > 0 ? input.reason ?? null : null, notes: input.notes?.slice(0, 500) ?? null, createdByUserId: userId,
      } });
      if (batchId) {
        await tx.birdMovement.create({ data: { farmId, batchId, date: input.date, type: "FARM_TRANSFER_IN", quantity: input.receivedQuantity, referenceType: "FARM_TRANSFER", reference, createdByUserId: userId } });
        await checkLedger(tx, batchId);
      }
      await tx.auditLog.create({ data: { farmId, userId, action: "TRANSFER_RECEIVE", entity: "FarmTransfer", entityId: transfer.id, afterJson: JSON.stringify({ reference, sent, received: input.receivedQuantity, status: answer.status, reason: input.reason ?? null }) } });
      return { transfer, repeated: false };
    });
  } catch (error) {
    if (isUniqueClash(error)) throw new LedgerGapError("That transfer was already received, or the sender cancelled it.");
    throw error;
  }
}

/** The sender cancels a transfer nobody has received yet: the birds come back to the flock. Repeating it is harmless. */
export async function cancelTransfer(reference: string, why: string, userId: string) {
  if (!validTransferReference(reference)) throw new LedgerGapError("Enter the transfer reference.", 400);
  const ref = reference.trim().toUpperCase();
  const farmId = currentFarmId();
  try {
    return await prisma.$transaction(async (tx) => {
      const mine = await tx.farmTransfer.findUnique({ where: { reference_role: { reference: ref, role: "SENDER" } } });
      if (!mine) throw new LedgerGapError("Transfer not found.", 404);
      if (mine.status === "CANCELLED") return { transfer: mine, repeated: true };
      if (mine.external) throw new LedgerGapError("A transfer outside Flockence is corrected by cancelling its movement on the flock, not here.");
      // Claim the RECEIVER slot with a cancelled marker in this farm: if the other farm has received it, this fails.
      await tx.farmTransfer.create({ data: { farmId, reference: ref, kind: mine.kind, role: "RECEIVER", quantity: mine.quantity, unit: mine.unit, date: new Date(), status: "CANCELLED", notes: "Cancelled by the sender before it was received.", createdByUserId: userId } });
      if (mine.batchId) {
        await lockFlockOperations(tx, [mine.batchId]);
        await tx.birdMovement.updateMany({ where: { farmId, referenceType: "FARM_TRANSFER", reference: ref, type: "FARM_TRANSFER_OUT", voidedAt: null }, data: { voidedAt: new Date(), voidReason: why.slice(0, 300), voidedByUserId: userId } });
        await checkLedger(tx, mine.batchId);
        const batch = await tx.batch.findFirst({ where: { id: mine.batchId }, select: { status: true } });
        if (batch?.status === "CLOSED") await tx.batch.update({ where: { id: mine.batchId }, data: { status: "ACTIVE" } });
      }
      const transfer = await tx.farmTransfer.update({ where: { id: mine.id }, data: { status: "CANCELLED", notes: [mine.notes, `Cancelled: ${why}`].filter(Boolean).join(" · ").slice(0, 500) } });
      await tx.auditLog.create({ data: { farmId, userId, action: "TRANSFER_CANCEL", entity: "FarmTransfer", entityId: mine.id, afterJson: JSON.stringify({ reference: ref, why }) } });
      return { transfer, repeated: false };
    });
  } catch (error) {
    if (isUniqueClash(error)) throw new LedgerGapError("The other farm has already received it. Agree a return with them instead.");
    throw error;
  }
}

/** The sender confirms birds the receiver refused have come back. At most the number the receiver said it returned. */
export async function confirmTransferReturn(reference: string, quantity: number, date: Date, userId: string) {
  const ref = reference.trim().toUpperCase();
  const farmId = currentFarmId();
  const other = await counterpart(ref, "RECEIVER");
  const promised = other && other.farmId !== farmId && other.discrepancyReason === "REJECTED_RETURNED" ? Number(other.quantity) - Number(other.receivedQuantity ?? 0) : 0;
  return prisma.$transaction(async (tx) => {
    const mine = await tx.farmTransfer.findUnique({ where: { reference_role: { reference: ref, role: "SENDER" } } });
    if (!mine?.batchId) throw new LedgerGapError("Bird transfer not found.", 404);
    await lockFlockOperations(tx, [mine.batchId]);
    const already = (await tx.birdMovement.aggregate({ where: { farmId, referenceType: "FARM_TRANSFER", reference: ref, type: "FARM_TRANSFER_RETURN", voidedAt: null }, _sum: { quantity: true } }))._sum.quantity ?? 0;
    if (!Number.isSafeInteger(quantity) || quantity < 1 || already + quantity > promised) throw new LedgerGapError(`The other farm said ${promised} birds were sent back; ${already} are already confirmed.`, 400);
    await tx.birdMovement.create({ data: { farmId, batchId: mine.batchId, date, type: "FARM_TRANSFER_RETURN", quantity, referenceType: "FARM_TRANSFER", reference: ref, createdByUserId: userId } });
    const live = await checkLedger(tx, mine.batchId);
    const batch = await tx.batch.findFirst({ where: { id: mine.batchId }, select: { status: true } });
    if (batch?.status === "CLOSED" && live > 0) await tx.batch.update({ where: { id: mine.batchId }, data: { status: "ACTIVE" } });
    return { returned: already + quantity, promised };
  });
}

/** This farm's transfers, each with what the other end says (status, received, reason), so nothing is hidden. */
export async function listTransfers() {
  const farmId = currentFarmId();
  // Cancel markers (a RECEIVER row kept in the sender's farm) are bookkeeping, not transfers of their own.
  const rows = (await prisma.farmTransfer.findMany({ where: { farmId }, orderBy: { date: "desc" }, take: 200 }))
    .filter((r) => !(r.role === "RECEIVER" && r.status === "CANCELLED"));
  return Promise.all(rows.map(async (r) => {
    const raw = r.external ? null : await counterpart(r.reference, r.role === "SENDER" ? "RECEIVER" : "SENDER");
    const other = raw && raw.farmId !== farmId ? raw : null;
    const sent = Number(r.quantity);
    const received = r.role === "SENDER" ? (other ? Number(other.receivedQuantity ?? 0) : null) : Number(r.receivedQuantity ?? 0);
    const state = r.external ? "EXTERNAL" : r.status === "CANCELLED" ? "CANCELLED" : r.role === "SENDER" ? (other?.status ?? "IN_TRANSIT") : r.status;
    const reason = r.role === "SENDER" ? other?.discrepancyReason ?? null : r.discrepancyReason;
    const short = received === null || r.external || r.status === "CANCELLED" ? null : Math.round((sent - received) * 1000) / 1000;
    // Birds that died on the road are dead on arrival (a transit loss of the dispatch), not unresolved; refused birds
    // stop being unresolved once the sender confirms they are back.
    const deadOnArrival = short !== null && r.kind === "BIRDS" && reason === "DIED_IN_TRANSIT" ? short : 0;
    const returned = r.role === "SENDER" && r.kind === "BIRDS" && reason === "REJECTED_RETURNED"
      ? (await prisma.birdMovement.aggregate({ where: { farmId, referenceType: "FARM_TRANSFER", reference: r.reference, type: "FARM_TRANSFER_RETURN", voidedAt: null }, _sum: { quantity: true } }))._sum.quantity ?? 0 : 0;
    return {
      ...r, quantity: sent, receivedQuantity: received, state, deadOnArrival, returnedConfirmed: returned,
      unresolved: short === null ? null : Math.round((short - deadOnArrival - returned) * 1000) / 1000,
      otherSideReason: other?.discrepancyReason ?? null,
    };
  }));
}

// ---------------------------------------------------------------------------------------------------------------
// 4. Physical feed stock counts and store reconciliation
// ---------------------------------------------------------------------------------------------------------------

const feedKey = (feedType: string | null | undefined) => String(feedType ?? "").trim().toLowerCase();

/** Every store movement of one feed, from the records that already exist plus transfers. */
async function storeMovements(tx: Tx, feedType: string): Promise<StoreMovement[]> {
  const farmId = currentFarmId();
  const key = feedKey(feedType);
  const [bought, usage, transfers] = await Promise.all([
    tx.feedPurchase.findMany({ where: { farmId }, select: { feedType: true, bagSizeKg: true, quantityBags: true, date: true, createdAt: true } }),
    tx.feedUsage.findMany({ where: { batch: { farmId } }, select: { feedType: true, quantityKg: true, returnedKg: true, date: true } }),
    tx.farmTransfer.findMany({ where: { farmId, kind: "FEED", status: { not: "CANCELLED" } }, select: { role: true, feedType: true, quantity: true, receivedQuantity: true, date: true } }),
  ]);
  return [
    ...bought.filter((b) => feedKey(b.feedType) === key).map((b) => ({ kind: "PURCHASE" as const, kg: Number(b.bagSizeKg) * Number(b.quantityBags), at: b.date })),
    ...usage.filter((u) => feedKey(u.feedType) === key).flatMap((u) => [
      { kind: "ISSUED" as const, kg: Number(u.quantityKg), at: u.date },
      ...(u.returnedKg ? [{ kind: "RETURNED" as const, kg: Number(u.returnedKg), at: u.date }] : []),
    ]),
    ...transfers.filter((t) => feedKey(t.feedType) === key).map((t) => t.role === "SENDER"
      ? { kind: "TRANSFER_OUT" as const, kg: Number(t.quantity), at: t.date }
      : { kind: "TRANSFER_IN" as const, kg: Number(t.receivedQuantity ?? 0), at: t.date }),
  ];
}

/** Records a physical count. A count that differs from the books needs a reason; earlier counts are never changed. */
export async function recordStockCount(input: { feedType: string; feedProductId?: string | null; quantity: number; unit: string; countedAt: Date; reason?: string | null }, userId: string, submission?: { key: string; input: unknown }) {
  const kg = feedToKg(input.quantity, input.unit);
  if (!kg) throw new LedgerGapError("Enter the count in kg, lb or bags of a stated size.", 400);
  const feedType = input.feedType?.trim().slice(0, 120);
  if (!feedType) throw new LedgerGapError("Say which feed was counted.", 400);
  const farmId = currentFarmId();
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"feed-store:" + farmId + ":" + feedKey(feedType)}, 0))::text`;
    if (submission) await claimSubmission(tx, submission.key, "FeedStockCount", submission.input);
    const previous = await tx.feedStockCount.findFirst({ where: { farmId, feedType: { equals: feedType, mode: "insensitive" }, countedAt: { lt: input.countedAt } }, orderBy: { countedAt: "desc" }, select: { countedAt: true, quantityKg: true } });
    const rec = storeReconciliation({
      opening: previous ? { kg: Number(previous.quantityKg), at: previous.countedAt } : null,
      closing: { kg: kg.kg, at: input.countedAt },
      movements: await storeMovements(tx, feedType),
    });
    const reason = input.reason?.trim().slice(0, 300) || null;
    if (rec.status === "RECONCILED" && countNeedsReason(rec.bookKg, kg.kg) && !reason) {
      throw new LedgerGapError(`The books say about ${rec.bookKg} kg; you counted ${kg.kg} kg. Say why they differ (spoiled, pests, miscount...).`, 400);
    }
    const count = await tx.feedStockCount.create({ data: { farmId, countedAt: input.countedAt, feedProductId: input.feedProductId ?? null, feedType, enteredQuantity: kg.enteredQuantity, enteredUnit: kg.enteredUnit, quantityKg: kg.kg, reason, createdByUserId: userId } });
    if (submission) await keepSubmission(tx, submission.key, "FeedStockCount", count.id, submission.input);
    return { count, reconciliation: rec };
  });
}

/** Store reconciliation for each counted feed: every period between two counts, and the open period after the last. */
export async function feedStoreReport() {
  const farmId = currentFarmId();
  return prisma.$transaction(async (tx) => {
    const counts = await tx.feedStockCount.findMany({ where: { farmId }, orderBy: { countedAt: "asc" } });
    const feeds = [...new Set(counts.map((c) => feedKey(c.feedType)))];
    const out = [];
    for (const key of feeds) {
      const mine = counts.filter((c) => feedKey(c.feedType) === key);
      const movements = await storeMovements(tx, mine[0].feedType);
      const periods = mine.map((c, i) => storeReconciliation({
        opening: i === 0 ? null : { kg: Number(mine[i - 1].quantityKg), at: mine[i - 1].countedAt },
        closing: { kg: Number(c.quantityKg), at: c.countedAt }, movements,
      })).map((r, i) => ({ countedAt: mine[i].countedAt, countedKg: Number(mine[i].quantityKg), reason: mine[i].reason, ...r }));
      const last = mine.at(-1)!;
      periods.push({ countedAt: null as unknown as Date, countedKg: null as unknown as number, reason: null, ...storeReconciliation({ opening: { kg: Number(last.quantityKg), at: last.countedAt }, closing: null, movements }) });
      out.push({ feedType: mine[0].feedType, periods });
    }
    return out;
  });
}

// ---------------------------------------------------------------------------------------------------------------
// 5. Cancelling a slaughter, with the stock it made
// ---------------------------------------------------------------------------------------------------------------

/**
 * Cancels a slaughter entered by mistake. Its stock lots are reversed with an ADJUSTMENT movement and kept (quantity 0,
 * DISPOSED); its processing outputs and the slaughter itself move whole to VoidedRecord; any birds the processor sent
 * back are voided; the flock's balance, projections and status are worked out again. If any of its stock has been
 * sold, packed, reserved, moved or used, nothing is changed: the stock must be corrected first.
 * Cancelling again finds the cancellation and changes nothing.
 */
export async function cancelSlaughter(id: string, reason: string, userId: string) {
  const why = reason.trim().replace(/\s+/g, " ").slice(0, 300);
  if (why.length < 3) throw new LedgerGapError("Say why the slaughter is being cancelled, for the record.", 400);
  const farmId = currentFarmId();
  return prisma.$transaction(async (tx) => {
    const done = await tx.voidedRecord.findUnique({ where: { farmId_entity_entityId: { farmId, entity: "SlaughterEvent", entityId: id } } });
    if (done) return { cancelled: true, repeated: true, id };
    const event = await tx.slaughterEvent.findFirst({ where: { id, batch: { farmId } }, include: { processingOutputs: true, transportEvents: { select: { id: true } } } });
    if (!event) throw new LedgerGapError("Slaughter not found.", 404);
    await lockFlockOperations(tx, [event.batchId]);

    // Every stock lot it made must be exactly as made: same quantity, still available, no other movement, no sale.
    const lots = [];
    for (const output of event.processingOutputs) {
      if (!output.inventoryItemId) continue;
      const item = await tx.inventoryItem.findFirst({ where: { id: output.inventoryItemId }, include: { saleItems: { select: { id: true } }, eggPackInputs: { select: { id: true } } } });
      if (!item) continue;
      const others = await tx.inventoryMovement.count({ where: { inventoryItemId: item.id, NOT: { movementType: "PRODUCTION" } } });
      const untouched = item.status === "AVAILABLE" && Number(item.quantity) === Number(output.quantity) && others === 0 && item.saleItems.length === 0 && item.eggPackInputs.length === 0;
      if (!untouched) throw new LedgerGapError("Some of the meat from this slaughter has already been sold, packed, reserved or moved. Correct those stock records first, then cancel the slaughter.");
      lots.push({ item, output });
    }

    for (const { item, output } of lots) {
      await tx.inventoryItem.update({ where: { id: item.id }, data: { quantity: 0, status: "DISPOSED" } });
      await recordInventoryMovement(tx, {
        farmId, inventoryItemId: item.id, productId: item.productId, batchId: event.batchId, date: new Date(), movementType: "ADJUSTMENT",
        quantity: -Number(output.quantity), unit: output.unit, weightKg: output.weightKg == null ? null : -Number(output.weightKg),
        referenceType: "SLAUGHTER_CANCELLED", referenceId: event.id, notes: `Slaughter cancelled: ${why}. The stock lot is kept for the record.`,
      });
      await tx.voidedRecord.create({ data: { farmId, entity: "ProcessingOutput", entityId: output.id, batchId: event.batchId, snapshot: snapshotOf(output as unknown as Record<string, unknown>) as Prisma.InputJsonValue, reason: why, voidedByUserId: userId } });
    }
    await tx.processingOutput.deleteMany({ where: { slaughterEventId: event.id } });
    await tx.birdMovement.updateMany({ where: { farmId, referenceType: "SLAUGHTER", reference: event.id, voidedAt: null }, data: { voidedAt: new Date(), voidReason: `Slaughter cancelled: ${why}`, voidedByUserId: userId } });
    const { processingOutputs: _outputs, transportEvents, ...row } = event;
    await tx.voidedRecord.create({ data: { farmId, entity: "SlaughterEvent", entityId: event.id, batchId: event.batchId, snapshot: { ...snapshotOf(row as unknown as Record<string, unknown>), processingOutputIds: event.processingOutputs.map((o) => o.id), transportEventIds: transportEvents.map((t) => t.id) } as Prisma.InputJsonValue, reason: why, voidedByUserId: userId } });
    await tx.slaughterEvent.delete({ where: { id: event.id } });

    const live = await checkLedger(tx, event.batchId);
    const latest = await tx.slaughterEvent.findFirst({ where: { batchId: event.batchId }, orderBy: [{ date: "desc" }, { createdAt: "desc" }], select: { date: true } });
    await tx.batch.update({ where: { id: event.batchId }, data: live > 0 ? { status: "ACTIVE", actualSlaughter: null } : { status: "SLAUGHTERED", actualSlaughter: latest?.date ?? null } });
    await tx.auditLog.create({ data: { farmId, userId, action: "VOID", entity: "SlaughterEvent", entityId: event.id, beforeJson: JSON.stringify(snapshotOf(row as unknown as Record<string, unknown>)), afterJson: JSON.stringify({ why, liveBirds: live, stockLotsReversed: lots.map((l) => l.item.id) }) } });
    return { cancelled: true, repeated: false, id: event.id, liveBirdsNow: live, stockLotsReversed: lots.length };
  });
}
