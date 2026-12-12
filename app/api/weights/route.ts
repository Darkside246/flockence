import { offlineEventId } from "@/lib/offline-event";
import { NextResponse } from "next/server";
import { currentUserOrResponse, currentUserOrRoleResponse } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { ensureFarm, currentFarmId } from "@/lib/operations";
import { lockFlockOperations } from "@/lib/poultry-lock";
import { isCalendarDateNotFuture, parseCalendarDate } from "@/lib/poultry-metrics.mjs";
import { loadFlockLedger } from "@/lib/flock-ledger";
import { penRecordDenied } from "@/lib/pen-access";
import { mergeWeight, type SaveMode } from "@/lib/record-revision-rules.mjs";
import { recordRevision } from "@/lib/record-revisions";

class OfflineWeightConflict extends Error {}
class WeightChangedError extends Error { constructor() { super("Someone changed this day's weight since you opened it. Check the new figures and try again."); } }
/** The day already has this weight and the save did not say whether to add to it or replace it (inventory fix 1). */
class WeightExistsError extends Error {
  existing: { id: string; quantity: number; avgWeightKg: number; updatedAt: string };
  constructor(existing: WeightExistsError["existing"]) { super("WEIGHT_EXISTS"); this.existing = existing; }
}

const WEIGHT_SCOPES = ["SAMPLE", "INDIVIDUAL", "BATCH_AVERAGE"] as const;
const WEIGHT_TYPES = ["LIVE", "DRESSED"] as const;


export async function GET(request: Request) {
  const session = await currentUserOrResponse(request);
  if (session.response) return session.response;
  await ensureFarm();
  return NextResponse.json(await prisma.weightRecord.findMany({
    where: { batch: { farmId: currentFarmId() } },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    include: { batch: true },
  }));
}

export async function POST(request: Request) {
  const session = await currentUserOrRoleResponse(request);
  if (session.response) return session.response;

  try {
    await ensureFarm();
    const input = await request.json();
    const batchId = typeof input.batchId === "string" ? input.batchId : "";
    const penDenied = await penRecordDenied(session.user, { batchId });
    if (penDenied) return penDenied;
    const syncId = input.offline === undefined ? undefined : offlineEventId(request, input.offline, session.user);
    if (syncId === null) return NextResponse.json({ error: "Sign in as the original farm account to sync this entry." }, { status: 403 });
    const date = parseCalendarDate(input.date);
    const quantity = Number(input.quantity);
    const avgWeightKg = Number(input.avgWeightKg);
    const scope = typeof input.scope === "string" ? input.scope : "SAMPLE";
    const liveOrDressed = typeof input.liveOrDressed === "string" ? input.liveOrDressed : "LIVE";
    const mode: SaveMode | null = input.mode === "ADD" || input.mode === "EDIT" ? input.mode : null;
    if (input.mode != null && !mode) return NextResponse.json({ error: "Choose whether to add this weighing to the day's or replace it." }, { status: 400 });
    if (syncId && mode) return NextResponse.json({ error: "Offline entries cannot add to or replace a weight. Review it online." }, { status: 400 });
    const expectedUpdatedAt = typeof input.expectedUpdatedAt === "string" ? input.expectedUpdatedAt : null;
    if (mode === "EDIT" && !expectedUpdatedAt) return NextResponse.json({ error: "Open the day's weight again before replacing it." }, { status: 400 });
    const submissionId = typeof input.submissionId === "string" && /^[A-Za-z0-9_-]{8,80}$/.test(input.submissionId) ? input.submissionId : null;
    if (mode === "ADD" && !submissionId) return NextResponse.json({ error: "This save is missing its retry key. Refresh the page and try again." }, { status: 400 });

    if (
      !batchId ||
      !date ||
      !isCalendarDateNotFuture(date) ||
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      !Number.isFinite(avgWeightKg) ||
      avgWeightKg <= 0
    ) {
      return NextResponse.json(
        { error: "Batch, a current or historical date, a positive whole-bird quantity and a positive average weight are required." },
        { status: 400 },
      );
    }
    if (syncId && (avgWeightKg > 100 || Number(avgWeightKg.toFixed(3)) !== avgWeightKg)) {
      return NextResponse.json({ error: "Offline live weights require kilograms to three decimal places or fewer." }, { status: 400 });
    }
    if (!(WEIGHT_SCOPES as readonly string[]).includes(scope)) {
      return NextResponse.json({ error: "Select a supported weight scope." }, { status: 400 });
    }
    if (!(WEIGHT_TYPES as readonly string[]).includes(liveOrDressed)) {
      return NextResponse.json({ error: "Select either live or dressed weight." }, { status: 400 });
    }

    const batch = await prisma.batch.findFirst({
      where: { id: batchId, farmId: currentFarmId() },
      select: { id: true, startDate: true, initialChicks: true, productionType: true, species: true },
    });
    if (!batch) return NextResponse.json({ error: "Batch not found." }, { status: 404 });
    const isLayerBatch = batch.productionType === "LAYER" || batch.species.toUpperCase() === "LAYER";
    if (isLayerBatch && liveOrDressed === "DRESSED") {
      return NextResponse.json({ error: "Layer flocks use live-weight records. Broiler dressed-weight records are not available for layer flocks." }, { status: 409 });
    }

    const batchStartDate = new Date(`${batch.startDate.toISOString().slice(0, 10)}T00:00:00.000Z`);
    if (date < batchStartDate) {
      return NextResponse.json({ error: "A weight record cannot be dated before the flock start date." }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      if (syncId) {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${syncId}, 0))::text`;
        const receipt = await tx.weightRecord.findUnique({ where: { id: syncId } });
        if (receipt) {
          if (receipt.batchId !== batchId || receipt.date.getTime() !== date.getTime() || receipt.scope !== scope
            || receipt.liveOrDressed !== liveOrDressed || receipt.quantity !== quantity || !receipt.avgWeightKg.equals(avgWeightKg)) {
            throw new OfflineWeightConflict("This offline weight was already synced with different details.");
          }
          return { record: receipt, updated: false };
        }
      }
      await lockFlockOperations(tx, [batch.id]);

      // Live birds on that date from the flock ledger (KI-01): counts birds added after placement and ignores
      // projection rows. A flock whose records do not add up gives no number, so a live weight is refused below.
      const ledger = await loadFlockLedger(tx, batch.id, date);
      const liveBirdsOnDate = ledger?.balance.ok ? ledger.balance.live : null;
      const dispatches = await tx.slaughterEvent.findMany({ where: { batchId: batch.id, date: { lte: date } }, select: { slaughtered: true } });
      const slaughteredBirdsOnDate = dispatches.reduce((sum, row) => sum + row.slaughtered, 0);
      if (liveOrDressed === "LIVE" && (liveBirdsOnDate == null || quantity > liveBirdsOnDate)) {
        throw new Error("Birds weighed cannot exceed the reconciled live bird count for that date.");
      }
      if (liveOrDressed === "DRESSED" && quantity > slaughteredBirdsOnDate) {
        throw new Error("Dressed birds weighed cannot exceed the birds recorded as slaughtered by that date.");
      }

      // A flock has one record for a given date, scope and weight type. A second weighing is added to it (one combined
      // sample) or replaces it, as the person chooses; never silently (inventory fix 1). Every version is kept.
      const existing = await tx.weightRecord.findFirst({
        where: { batchId: batch.id, date, scope, liveOrDressed },
        orderBy: { createdAt: "desc" },
      });
      const channel = syncId ? "OFFLINE" as const : "WEB" as const;

      if (existing) {
        if (syncId) throw new OfflineWeightConflict("A weight already exists for this flock, date and measurement type. Review it online.");
        const summary = { id: existing.id, quantity: existing.quantity, avgWeightKg: Number(existing.avgWeightKg), updatedAt: existing.updatedAt.toISOString() };
        // A retry of the same Add (a lost reply or a double tap) finds its own revision and adds nothing more.
        if (mode === "ADD" && submissionId && await tx.recordRevision.findFirst({ where: { farmId: currentFarmId(), entity: "WeightRecord", entityId: existing.id, submissionId } })) {
          return { record: existing, updated: true };
        }
        // The same weighing sent again (a resend after a dropped connection) is already saved: nothing changes.
        if (!mode && existing.quantity === quantity && existing.avgWeightKg.equals(avgWeightKg)) return { record: existing, updated: true };
        if (mode === "EDIT" && summary.updatedAt !== expectedUpdatedAt) throw new WeightChangedError();
        const merged = mergeWeight({ quantity: existing.quantity, avgWeightKg: Number(existing.avgWeightKg) }, { quantity, avgWeightKg }, mode);
        if (merged.conflict || !merged.value) throw new WeightExistsError(summary);
        if (liveOrDressed === "LIVE" && liveBirdsOnDate != null && merged.value.quantity > liveBirdsOnDate) {
          throw new Error("Birds weighed that day cannot exceed the reconciled live bird count for that date.");
        }
        if (liveOrDressed === "DRESSED" && merged.value.quantity > slaughteredBirdsOnDate) {
          throw new Error("Dressed birds weighed that day cannot exceed the birds recorded as slaughtered by that date.");
        }
        const record = await tx.weightRecord.update({ where: { id: existing.id }, data: { quantity: merged.value.quantity, avgWeightKg: merged.value.avgWeightKg } });
        await recordRevision(tx, { entity: "WeightRecord", entityId: existing.id, batchId: batch.id, action: merged.action as "ADD" | "EDIT", before: existing, after: record, entered: mode === "ADD" ? { quantity, avgWeightKg } : null, userId: session.user!.id, channel, submissionId });
        return { record, updated: true };
      }

      const record = await tx.weightRecord.create({
        data: { ...(syncId ? { id: syncId } : {}), batchId: batch.id, date, quantity, avgWeightKg, scope, liveOrDressed },
      });
      await recordRevision(tx, { entity: "WeightRecord", entityId: record.id, batchId: batch.id, action: "CREATE", before: null, after: record, userId: session.user!.id, channel, submissionId });
      return { record, updated: false };
    });

    return NextResponse.json(result.record, { status: result.updated ? 200 : 201 });
  } catch (error) {
    if (error instanceof WeightExistsError) {
      return NextResponse.json({
        error: "This flock already has a weight for that day. Add this weighing to it (one combined sample) or replace it.",
        code: "WEIGHT_EXISTS", existing: error.existing,
      }, { status: 409 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not record weight." },
      { status: error instanceof OfflineWeightConflict || error instanceof WeightChangedError ? 409 : 400 },
    );
  }
}
