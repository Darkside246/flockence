import { prisma } from "./prisma";
import { currentFarmId } from "./operations";

export type WithdrawalBlocker = {
  treatmentId: string;
  batchId: string;
  productName: string;
  status: string;
  clearsAt: string | null;
  reason: "ACTIVE_WITHOUT_CLEARANCE_DATE" | "WITHDRAWAL_NOT_CLEARED";
};

/** The one withdrawal rule: started by the end of the day, and either active with no clearance date or not yet cleared. */
function withdrawalWhere(effectiveDate: Date) {
  const dayStart = new Date(effectiveDate);
  if (!Number.isFinite(dayStart.getTime())) throw new Error("A valid effective date is required for withdrawal validation.");
  dayStart.setUTCHours(0, 0, 0, 0);
  const dayEnd = new Date(dayStart);
  dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);
  return {
    farmId: currentFarmId(),
    startedAt: { lt: dayEnd },
    OR: [
      { status: "ACTIVE" as const, withdrawalClearsAt: null },
      { withdrawalClearsAt: { gt: dayStart } },
    ],
  };
}

export async function getWithdrawalBlockers(batchId: string, effectiveDate = new Date()): Promise<WithdrawalBlocker[]> {
  const rows = await prisma.treatment.findMany({
    where: { ...withdrawalWhere(effectiveDate), batchId },
    orderBy: { withdrawalClearsAt: "asc" },
  });

  return rows.map((row) => ({
    treatmentId: row.id,
    batchId: row.batchId ?? batchId,
    productName: row.productName,
    status: row.status,
    clearsAt: row.withdrawalClearsAt?.toISOString() ?? null,
    reason: row.withdrawalClearsAt ? "WITHDRAWAL_NOT_CLEARED" : "ACTIVE_WITHOUT_CLEARANCE_DATE",
  }));
}

/**
 * Every treatment on the farm that blocks harvest or egg sales on the day (directive §44 withdrawal checks), by the
 * same rule as getWithdrawalBlockers. Farm-wide treatments (no flock) are included with batchId null.
 */
export async function getFarmWithdrawalBlockers(effectiveDate = new Date()) {
  const rows = await prisma.treatment.findMany({
    where: withdrawalWhere(effectiveDate),
    orderBy: { withdrawalClearsAt: "asc" },
    select: { id: true, batchId: true, productName: true, status: true, startedAt: true, withdrawalClearsAt: true, batch: { select: { name: true } } },
  });
  return rows.map((row) => ({
    treatmentId: row.id,
    batchId: row.batchId,
    batchName: row.batch?.name ?? null,
    productName: row.productName,
    status: row.status,
    startedAt: row.startedAt.toISOString(),
    clearsAt: row.withdrawalClearsAt?.toISOString() ?? null,
    reason: row.withdrawalClearsAt ? "WITHDRAWAL_NOT_CLEARED" as const : "ACTIVE_WITHOUT_CLEARANCE_DATE" as const,
  }));
}

export async function assertHarvestAllowed(batchId: string, effectiveDate = new Date()) {
  const blockers = await getWithdrawalBlockers(batchId, effectiveDate);
  if (!blockers.length) return;
  const first = blockers[0];
  const clearance = first.clearsAt ? ` Withdrawal clearance: ${first.clearsAt}.` : " No withdrawal clearance date has been recorded.";
  throw new Error(`HARVEST_BLOCKED_WITHDRAWAL: ${first.productName} is not cleared for harvest.${clearance}`);
}

export async function withdrawalStatusForBatch(batchId: string, effectiveDate = new Date()) {
  const blockers = await getWithdrawalBlockers(batchId, effectiveDate);
  return {
    blocked: blockers.length > 0,
    blockers,
  };
}
