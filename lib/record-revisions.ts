import type { Prisma } from "@prisma/client";
import { currentFarmId } from "@/lib/farm-scope";
import { snapshotOf } from "@/lib/record-integrity-rules.mjs";
import { changedFields } from "@/lib/record-revision-rules.mjs";

type Tx = Prisma.TransactionClient;
export type RevisionEntity = "DailyFlockCheck" | "WeightRecord" | "EggCollection";
export type RevisionAction = "CREATE" | "ADD" | "EDIT";
export type RevisionChannel = "WEB" | "OFFLINE" | "QUICK_LOG" | "OPERATOR_WHATSAPP" | "DEVICE" | "IMPORT";

const json = (v: unknown) => v as Prisma.InputJsonValue;

/**
 * Keeps a version of a daily observation (inventory fix 1). Call it in the same transaction as the save, while the
 * flock lock is held, with the record before (null when new) and after. A record that has no history yet (saved before
 * history began and missed by the migration) gets its "before" kept first as revision 1, BASELINE.
 */
export async function recordRevision(tx: Tx, input: {
  entity: RevisionEntity; entityId: string; batchId: string | null; action: RevisionAction;
  before: Record<string, unknown> | null; after: Record<string, unknown>;
  entered?: Record<string, unknown> | null; userId?: string | null; channel?: RevisionChannel; reason?: string | null; submissionId?: string | null;
}) {
  const farmId = currentFarmId();
  const { entity, entityId, batchId } = input;
  const last = await tx.recordRevision.findFirst({ where: { farmId, entity, entityId }, orderBy: { revision: "desc" }, select: { revision: true } });
  let revision = (last?.revision ?? 0) + 1;
  if (!last && input.before) {
    await tx.recordRevision.create({ data: { farmId, entity, entityId, batchId, revision, action: "BASELINE", snapshot: json(snapshotOf(input.before)), channel: "MIGRATION", reason: "As it stood before history began." } });
    revision++;
  }
  const entered = input.entered && Object.keys(input.entered).length ? json(snapshotOf(input.entered)) : undefined;
  const changes = input.before ? changedFields(input.before, input.after) : null;
  return tx.recordRevision.create({
    data: {
      farmId, entity, entityId, batchId, revision, action: input.action, snapshot: json(snapshotOf(input.after)),
      ...(changes ? { changes: json(changes) } : {}), ...(entered ? { entered } : {}),
      userId: input.userId ?? null, channel: input.channel ?? "WEB", reason: input.reason ?? null, submissionId: input.submissionId ?? null,
    },
  });
}

/** Every version of one record, oldest first. */
export function recordHistory(tx: Tx, entity: RevisionEntity, entityId: string) {
  return tx.recordRevision.findMany({ where: { farmId: currentFarmId(), entity, entityId }, orderBy: { revision: "asc" } });
}
