import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { currentFarmId } from "@/lib/operations";
import { lockFlockOperations } from "@/lib/poultry-lock";
import { loadFlockLedger, rebuildBirdProjections } from "@/lib/flock-ledger";
import { snapshotOf, voidReason, voidRefusal, type VoidableEntity } from "@/lib/record-integrity-rules.mjs";

type Tx = Prisma.TransactionClient;

export type VoidCode = "NOT_VOIDABLE" | "BAD_ID" | "DAILY_CHECK" | "REASON" | "NOT_FOUND" | "LEDGER";

// No constructor parameter properties: the database tests run this file with Node's type stripping, which refuses them.
export class VoidError extends Error {
  code: VoidCode;
  constructor(code: VoidCode, message?: string) { super(message ?? code); this.code = code; }
}

/**
 * Cancels a record entered by mistake. The whole record moves to VoidedRecord (who, when, why) in the same
 * transaction, and an audit row is written, so every total that reads the live table is right at once and nothing is
 * lost. Records from a daily flock check are changed on that check instead.
 */
export async function voidRecord(entity: VoidableEntity, id: string, reason: unknown, userId: string) {
  const refusal = voidRefusal(entity, id, reason);
  if (refusal) throw new VoidError(refusal);
  const why = voidReason(reason)!;
  const farmId = currentFarmId();
  return prisma.$transaction(async (tx) => {
    const row = await findOwned(tx, entity, id, farmId);
    if (!row) throw new VoidError("NOT_FOUND");
    const batchId = (row as { batchId?: string | null }).batchId ?? null;
    if (entity === "MortalityEvent" && batchId) await lockFlockOperations(tx, [batchId]);
    const before = entity === "MortalityEvent" && batchId ? await loadFlockLedger(tx, batchId) : null;

    await tx.voidedRecord.create({ data: { farmId, entity, entityId: id, batchId, snapshot: snapshotOf(row as Record<string, unknown>) as Prisma.InputJsonValue, reason: why, voidedByUserId: userId } });
    await remove(tx, entity, id);

    let after: Awaited<ReturnType<typeof loadFlockLedger>> = null;
    if (entity === "MortalityEvent" && batchId) {
      after = await loadFlockLedger(tx, batchId);
      if (!after?.balance.ok) throw new VoidError("LEDGER", after?.balance.error ?? "Cancelling this loss does not fit the flock's other records.");
      await rebuildBirdProjections(tx, batchId);
    }
    await tx.auditLog.create({ data: {
      farmId, userId, action: "VOID", entity, entityId: id,
      beforeJson: JSON.stringify({ ...snapshotOf(row as Record<string, unknown>), ...(before ? { liveBirds: before.balance.live ?? null } : {}) }),
      afterJson: JSON.stringify({ voided: true, why, ...(after ? { liveBirds: after.balance.live ?? null } : {}) }),
    } });
    return { voided: true as const, entity, id, liveBirdsBefore: before?.balance.live ?? null, liveBirdsNow: after?.balance.live ?? null };
  });
}

/** Whether a record id was cancelled, so an offline replay of the same entry does not bring it back. */
export async function wasVoided(tx: Tx, entity: VoidableEntity, id: string) {
  const row = await tx.voidedRecord.findUnique({ where: { farmId_entity_entityId: { farmId: currentFarmId(), entity, entityId: id } }, select: { voidedAt: true } });
  return row !== null;
}

/** Cancelled records of this farm, newest first, for the record history. */
export async function voidedRecords(limit = 100) {
  return prisma.voidedRecord.findMany({ where: { farmId: currentFarmId() }, orderBy: { voidedAt: "desc" }, take: Math.min(Math.max(limit, 1), 500) });
}

function findOwned(tx: Tx, entity: VoidableEntity, id: string, farmId: string) {
  if (entity === "MortalityEvent") return tx.mortalityEvent.findFirst({ where: { id, batch: { farmId } } });
  if (entity === "FeedUsage") return tx.feedUsage.findFirst({ where: { id, batch: { farmId } } });
  // Older purchases may carry no farm id, only a flock of this farm.
  return tx.feedPurchase.findFirst({ where: { id, OR: [{ farmId }, { farmId: null, batch: { farmId } }] } });
}

async function remove(tx: Tx, entity: VoidableEntity, id: string) {
  if (entity === "MortalityEvent") await tx.mortalityEvent.delete({ where: { id } });
  else if (entity === "FeedUsage") await tx.feedUsage.delete({ where: { id } });
  else await tx.feedPurchase.delete({ where: { id } });
}

const RESTORABLE = ["MortalityEvent", "FeedPurchase", "FeedUsage"] as const;
type Restorable = (typeof RESTORABLE)[number];
const DATE_FIELDS = new Set(["date", "createdAt", "correctedAt", "updatedAt"]);

/**
 * Restores a record cancelled by mistake: it comes back exactly as it was (same id and values, from the snapshot),
 * the flock's numbers are checked again, the restore is written to the audit log and the cancellation is removed.
 * Slaughters and flocks removed by a reversed split are not restored here: their stock or lineage was reversed too,
 * so they are entered again instead.
 */
export async function restoreRecord(voidedId: string, userId: string) {
  const farmId = currentFarmId();
  return prisma.$transaction(async (tx) => {
    const tomb = await tx.voidedRecord.findFirst({ where: { id: voidedId, farmId } });
    if (!tomb) throw new VoidError("NOT_FOUND");
    if (!RESTORABLE.includes(tomb.entity as Restorable)) throw new VoidError("NOT_VOIDABLE", "This kind of record is entered again instead of restored.");
    const snap = tomb.snapshot as Record<string, unknown>;
    const data: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(snap)) data[k] = v != null && DATE_FIELDS.has(k) ? new Date(String(v)) : v;
    // Inventory fix 3: a restored record keeps who first saved it and how; a record cancelled before that was kept stays
    // "not recorded" rather than taking the name of the person restoring it.
    data.createdByUserId ??= null;
    data.channel ??= null;
    const batchId = typeof snap.batchId === "string" ? snap.batchId : null;
    if (batchId) {
      const batch = await tx.batch.findFirst({ where: { id: batchId, farmId }, select: { id: true } });
      if (!batch) throw new VoidError("NOT_FOUND", "The flock this record belonged to no longer exists.");
      if (tomb.entity === "MortalityEvent") await lockFlockOperations(tx, [batchId]);
    }
    if (tomb.entity === "MortalityEvent") await tx.mortalityEvent.create({ data: data as Prisma.MortalityEventUncheckedCreateInput });
    else if (tomb.entity === "FeedUsage") await tx.feedUsage.create({ data: data as Prisma.FeedUsageUncheckedCreateInput });
    else await tx.feedPurchase.create({ data: { ...(data as Prisma.FeedPurchaseUncheckedCreateInput), farmId } });
    let liveBirdsNow: number | null = null;
    if (tomb.entity === "MortalityEvent" && batchId) {
      const after = await loadFlockLedger(tx, batchId);
      if (!after?.balance.ok) throw new VoidError("LEDGER", after?.balance.error ?? "Restoring this loss does not fit the flock's later records.");
      await rebuildBirdProjections(tx, batchId);
      liveBirdsNow = after.balance.live as number;
    }
    await tx.voidedRecord.delete({ where: { id: tomb.id } });
    await tx.auditLog.create({ data: { farmId, userId, action: "RESTORE", entity: tomb.entity, entityId: tomb.entityId, beforeJson: JSON.stringify({ cancelledAt: tomb.voidedAt, cancelReason: tomb.reason }), afterJson: JSON.stringify(snap) } });
    return { restored: true, entity: tomb.entity, id: tomb.entityId, liveBirdsNow };
  });
}
