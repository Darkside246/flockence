import { createHash } from "node:crypto";
import { recordRevision } from "@/lib/record-revisions";
import { offlineEventId } from "@/lib/offline-event";
import { NextResponse } from "next/server";
import { currentUserOrResponse, currentUserOrRoleResponse } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { currentFarmId, ensureFarm } from "@/lib/operations";
import { recordInventoryMovement } from "@/lib/inventory-ledger";
import { validateEggCollectionInput, isCollectionDateWithinWithdrawal, isCalendarDateNotFuture, addEggCollections } from "@/lib/poultry-metrics.mjs";
import { condemnLayerEggLotsForWithdrawal } from "@/lib/layer-withdrawal";
import { lockFlockOperations } from "@/lib/poultry-lock";
import { penRecordDenied } from "@/lib/pen-access";
import { loadFlockLedger } from "@/lib/flock-ledger";
import { ledgerHensOnDate } from "@/lib/egg-live-hens.mjs";

const GRADE_LABELS = {
  SMALL: "Small",
  MEDIUM: "Medium",
  LARGE: "Large",
  EXTRA_LARGE: "Extra Large",
  JUMBO: "Jumbo",
  UNGRADED: "Ungraded",
} as const;
type EggGrade = keyof typeof GRADE_LABELS;
const GRADES = Object.keys(GRADE_LABELS) as EggGrade[];

function collectionDate(value: unknown) {
  const text = String(value ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new Error("A valid collection date is required.");
  const date = new Date(text + "T00:00:00.000Z");
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text) throw new Error("Collection date is invalid.");
  return date;
}

/**
 * One collection per flock per day. When one exists, a save must say what it means (never a silent overwrite):
 * ADD the extra eggs to it, or EDIT it, which needs the version the person saw so a newer change is never overwritten.
 */
type SaveMode = "ADD" | "EDIT";
type ExistingCollection = {
  id: string; totalEggs: number; saleableEggs: number; dirtyEggs: number; crackedEggs: number; floorEggs: number;
  rejectedEggs: number; brokenEggs: number; householdEggs: number; hatchingEggs: number;
  averageEggWeightG: unknown; notes: string | null; updatedAt: Date; grades: Array<{ grade: string; quantity: number }>;
};
class CollectionExistsError extends Error {
  readonly existing: ExistingCollection;
  constructor(existing: ExistingCollection) { super("EGG_COLLECTION_EXISTS"); this.existing = existing; }
}
function collectionSummary(c: ExistingCollection) {
  return {
    id: c.id, totalEggs: c.totalEggs, saleableEggs: c.saleableEggs, dirtyEggs: c.dirtyEggs, crackedEggs: c.crackedEggs,
    floorEggs: c.floorEggs, rejectedEggs: c.rejectedEggs, brokenEggs: c.brokenEggs, householdEggs: c.householdEggs,
    hatchingEggs: c.hatchingEggs, averageEggWeightG: c.averageEggWeightG == null ? null : Number(c.averageEggWeightG),
    notes: c.notes, updatedAt: c.updatedAt.toISOString(),
    grades: c.grades.map((g) => ({ grade: g.grade, quantity: g.quantity })),
  };
}

function isLayer(batch: { productionType: string | null; species: string }) {
  return batch.productionType === "LAYER" || batch.species.toUpperCase() === "LAYER";
}

export async function GET(request: Request) {
  const session = await currentUserOrResponse(request);
  if (session.response) return session.response;
  await ensureFarm();
  const { searchParams } = new URL(request.url);
  const batchId = searchParams.get("batchId");
  const rows = await prisma.eggCollection.findMany({
    where: {
      farmId: currentFarmId(),
      ...(batchId ? { batchId } : {}),
      batch: { farmId: currentFarmId(), OR: [{ productionType: "LAYER" }, { productionType: null, species: "LAYER" }] },
    },
    include: {
      batch: true,
      grades: { include: { inventoryItem: { include: { product: true } } }, orderBy: { grade: "asc" } },
    },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: 200,
  });
  return NextResponse.json(rows);
}

export async function POST(request: Request) {
  const session = await currentUserOrRoleResponse(request);
  if (session.response) return session.response;
  try {
    await ensureFarm();
    const input = await request.json();
    const syncId = input.offline === undefined ? undefined : offlineEventId(request, input.offline, session.user);
    if (syncId === null) return NextResponse.json({ error: "Sign in as the original farm account to sync this entry." }, { status: 403 });
    const batchId = String(input.batchId ?? "").trim();
    if (!batchId) return NextResponse.json({ error: "Select a layer flock." }, { status: 400 });
    const mode: SaveMode | null = input.mode == null ? null : input.mode === "ADD" ? "ADD" : input.mode === "EDIT" ? "EDIT" : null;
    if (input.mode != null && !mode) return NextResponse.json({ error: "Choose whether to add these eggs or edit the day's figures." }, { status: 400 });
    if (syncId && mode) return NextResponse.json({ error: "Offline entries cannot add to or edit a collection. Review it online." }, { status: 400 });
    const expectedUpdatedAt = typeof input.expectedUpdatedAt === "string" ? input.expectedUpdatedAt : null;
    if (mode === "EDIT" && !expectedUpdatedAt) return NextResponse.json({ error: "Open the day's figures again before editing them." }, { status: 400 });
    // Adding is not safe to repeat, so it needs a retry key: a double tap or a lost reply never adds the eggs twice.
    const submissionId = typeof input.submissionId === "string" && /^[A-Za-z0-9_-]{8,80}$/.test(input.submissionId) ? input.submissionId : null;
    if (mode === "ADD" && !submissionId) return NextResponse.json({ error: "This save is missing its retry key. Refresh the page and try again." }, { status: 400 });
    const addReceiptKey = mode === "ADD" && submissionId ? "EGG_ADD_RECEIPT::" + submissionId : null;
    const penDenied = await penRecordDenied(session.user, { batchId });
    if (penDenied) return penDenied;

    const batch = await prisma.batch.findFirst({
      where: { id: batchId, farmId: currentFarmId() },
      select: { id: true, name: true, traceCode: true, species: true, productionType: true, layerStage: true, startDate: true },
    });
    if (!batch) return NextResponse.json({ error: "Flock not found." }, { status: 404 });
    if (!isLayer(batch)) return NextResponse.json({ error: "Egg collection can only be recorded for a layer flock." }, { status: 409 });

    const date = collectionDate(input.date);
    if (!isCalendarDateNotFuture(date)) {
      return NextResponse.json({ error: "Egg collections can only be recorded for today or a historical date." }, { status: 400 });
    }
    if (date < new Date(batch.startDate.toISOString().slice(0, 10) + "T00:00:00.000Z")) {
      return NextResponse.json({ error: "The collection date cannot be before this flock was placed." }, { status: 400 });
    }
    const endOfCollectionDay = new Date(date.getTime() + 86400000);
    if (!syncId) {
      const [stageEventOnDate, nextStageEvent, anyStageEvents] = await Promise.all([
        prisma.layerStageEvent.findFirst({
          where: { farmId: currentFarmId(), batchId, date: { lt: endOfCollectionDay } },
          orderBy: [{ date: "desc" }, { createdAt: "desc" }],
          select: { toStage: true },
        }),
        prisma.layerStageEvent.findFirst({
          where: { farmId: currentFarmId(), batchId, date: { gte: endOfCollectionDay } },
          orderBy: [{ date: "asc" }, { createdAt: "asc" }],
          select: { fromStage: true },
        }),
        prisma.layerStageEvent.count({ where: { farmId: currentFarmId(), batchId } }),
      ]);
      const stageOnCollectionDate = stageEventOnDate?.toStage ??
        nextStageEvent?.fromStage ??
        (anyStageEvents === 0 ? batch.layerStage : null);
      if (stageOnCollectionDate !== "LAYING") {
        return NextResponse.json({
          error: stageOnCollectionDate
            ? `This flock was in the ${stageOnCollectionDate.replaceAll("_", " ").toLowerCase()} stage on the selected date. Egg collection is only available during the Laying stage.`
            : "No recorded Laying stage covers this collection date. Check the flock stage history before saving.",
        }, { status: 409 });
      }
    }

    // Live hens come from the flock ledger for the collection date (owner decision D-17, directive §13): a calculated
    // value, never typed. A different hen count is recorded as a bird count or loss, which then flows through here.
    const hens = ledgerHensOnDate(await prisma.$transaction((tx) => loadFlockLedger(tx, batchId, date)), input.date);
    if (!hens.ok) return NextResponse.json({ error: hens.error }, { status: 409 });
    // Kept only to recognise a replay of an offline entry that synced before live hens came from the ledger.
    const asTyped = validateEggCollectionInput(input);
    const validation = validateEggCollectionInput({ ...input, liveHens: hens.live });
    if (!validation.valid) {
      return NextResponse.json({ error: validation.errors.join(" ") }, { status: 400 });
    }

    const receiptKey = syncId ? "OFFLINE_EGG_RECEIPT::" + syncId : null;
    // The receipt fingerprint leaves out live hens, which come from the ledger and can change between a sync and its replay.
    const { liveHens: _fromLedger, ...observed } = validation.value;
    const payloadHash = receiptKey ? createHash("sha256")
      .update(JSON.stringify([batchId, date.toISOString(), observed])).digest("hex") : null;
    const legacyHash = receiptKey && asTyped.valid ? createHash("sha256")
      .update(JSON.stringify([batchId, date.toISOString(), asTyped.value])).digest("hex") : null;
    const saved = await prisma.$transaction(async (tx) => {
      if (receiptKey) {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${receiptKey}, 0))::text`;
        const receipt = await tx.setting.findUnique({ where: { farmId_key: { farmId: currentFarmId(), key: receiptKey } } });
        if (receipt) {
          if (receipt.value !== payloadHash && receipt.value !== legacyHash) throw new Error("OFFLINE_EGG_CONFLICT: This entry already synced with different details.");
          return { id: syncId };
        }
      }
      if (addReceiptKey) {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${addReceiptKey}, 0))::text`;
        const receipt = await tx.setting.findUnique({ where: { farmId_key: { farmId: currentFarmId(), key: addReceiptKey } } });
        if (receipt) {
          return tx.eggCollection.findUniqueOrThrow({
            where: { id: receipt.value },
            include: { batch: true, grades: { include: { inventoryItem: { include: { product: true } } }, orderBy: { grade: "asc" } } },
          });
        }
      }
      await lockFlockOperations(tx, [batchId]);
      // Read again under the flock lock, so a loss saved a moment ago is counted.
      const lockedHens = ledgerHensOnDate(await loadFlockLedger(tx, batchId, date), input.date);
      if (!lockedHens.ok) throw new Error("LIVE_HENS_UNKNOWN: " + lockedHens.error);
      const liveHens = lockedHens.live;

      const [currentBatch, currentStageEvent, nextStageEvent, currentStageEventCount] = await Promise.all([
        tx.batch.findFirst({
          where: { id: batchId, farmId: currentFarmId() },
          select: { layerStage: true },
        }),
        tx.layerStageEvent.findFirst({
          where: { farmId: currentFarmId(), batchId, date: { lt: endOfCollectionDay } },
          orderBy: [{ date: "desc" }, { createdAt: "desc" }],
          select: { toStage: true },
        }),
        tx.layerStageEvent.findFirst({
          where: { farmId: currentFarmId(), batchId, date: { gte: endOfCollectionDay } },
          orderBy: [{ date: "asc" }, { createdAt: "asc" }],
          select: { fromStage: true },
        }),
        tx.layerStageEvent.count({ where: { farmId: currentFarmId(), batchId } }),
      ]);
      if (!currentBatch) throw new Error("Flock not found.");
      const lockedStage = currentStageEvent?.toStage ??
        nextStageEvent?.fromStage ??
        (currentStageEventCount === 0 ? currentBatch.layerStage : null);
      if (lockedStage !== "LAYING") {
        throw new Error("LAYER_STAGE_CONFLICT: The flock is no longer in the Laying stage for this collection date. Refresh its stage history before saving.");
      }

      const withdrawalTreatments = await tx.treatment.findMany({
        where: {
          farmId: currentFarmId(),
          batchId,
          startedAt: { lt: endOfCollectionDay },
          OR: [
            { status: "ACTIVE", withdrawalClearsAt: null },
            { withdrawalClearsAt: { gt: date } },
          ],
        },
        select: { id: true, productName: true, startedAt: true, withdrawalClearsAt: true },
        orderBy: { withdrawalClearsAt: "asc" },
      });
      const existing = await tx.eggCollection.findUnique({
        where: { batchId_date: { batchId, date } },
        include: { grades: { include: { inventoryItem: true } } },
      });
      if (syncId && existing) throw new Error("OFFLINE_EGG_CONFLICT: This flock already has a collection for that date. Review both records online.");
      if (existing && !mode) throw new CollectionExistsError(existing);
      if (existing && mode === "EDIT" && existing.updatedAt.toISOString() !== expectedUpdatedAt) {
        throw new Error("EGG_COLLECTION_CHANGED: Someone changed this day's eggs since you opened them. Check the new figures and edit again.");
      }
      // ADD is worked out here, under the flock lock, from the record as it is now (not from what the form showed).
      const { liveHens: _typedHens, ...entered } = validation.value;
      const figures = existing && mode === "ADD" ? addEggCollections(existing, entered) : entered;
      const {
        totalEggs, saleableEggs, dirtyEggs, crackedEggs, brokenEggs, householdEggs, hatchingEggs,
        floorEggs, rejectedEggs, averageEggWeightG, notes, grades: gradeCounts,
      } = figures;
      // Once an egg collection is blocked by a withdrawal, it must never become
      // saleable again merely because a treatment was later marked completed.
      const applicableWithdrawals = withdrawalTreatments.filter((treatment) =>
        isCollectionDateWithinWithdrawal(treatment.startedAt, treatment.withdrawalClearsAt, date)
      );
      const withdrawalBlocked = applicableWithdrawals.length > 0 || Boolean(existing?.withdrawalBlocked);
      const activeWithdrawalNotes = applicableWithdrawals.map((treatment) =>
        `${treatment.productName}: ${treatment.withdrawalClearsAt ? "withdrawal clears " + treatment.withdrawalClearsAt.toISOString() : "no clearance date recorded"}`
      ).join("; ");
      const withdrawalNotes = activeWithdrawalNotes || existing?.withdrawalNotes || null;

      const collection = existing
        ? await tx.eggCollection.update({
            where: { id: existing.id },
            data: { liveHens, totalEggs, saleableEggs, dirtyEggs, crackedEggs, brokenEggs, householdEggs, hatchingEggs, floorEggs, rejectedEggs, withdrawalBlocked, withdrawalNotes, averageEggWeightG, notes },
          })
        : await tx.eggCollection.create({
            data: { ...(syncId ? { id: syncId } : {}), farmId: currentFarmId(), batchId, date, liveHens, totalEggs, saleableEggs, dirtyEggs, crackedEggs, brokenEggs, householdEggs, hatchingEggs, floorEggs, rejectedEggs, withdrawalBlocked, withdrawalNotes, averageEggWeightG, notes },
          });

      if (existing) {
        // The figures before the change are kept, with who changed them, so an addition or edit can be traced.
        await tx.auditLog.create({
          data: {
            farmId: currentFarmId(), userId: session.user!.id,
            action: mode === "ADD" ? "EGG_COLLECTION_ADDED_TO" : "EGG_COLLECTION_EDITED",
            entity: "EggCollection", entityId: existing.id,
            beforeJson: JSON.stringify(collectionSummary(existing)),
            afterJson: JSON.stringify({ ...figures, ...(mode === "ADD" ? { added: entered } : {}) }),
          },
        });
      }
      if (addReceiptKey) await tx.setting.create({ data: { farmId: currentFarmId(), key: addReceiptKey, value: collection.id } });

      const oldGrades = new Map((existing?.grades ?? []).map((row) => [row.grade as EggGrade, row]));
      for (const row of gradeCounts) {
        const old = oldGrades.get(row.grade);
        const oldQuantity = old?.quantity ?? 0;
        const delta = row.quantity - oldQuantity;
        let inventoryItemId = old?.inventoryItemId ?? null;

        if (old?.inventoryItemId) {
          const inventory = old.inventoryItem;
          if (!inventory) throw new Error("Linked egg inventory lot is missing. Reconcile the lot before editing this collection.");
          const onHand = Number(inventory.quantity);
          if (delta < 0 && onHand + delta < 0) {
            throw new Error("EGG_STOCK_CORRECTION_BLOCKED: Some eggs from this collection have already been sold or used. Record a compensating stock adjustment before reducing the original collection.");
          }
          if (delta !== 0) {
            await tx.inventoryItem.update({
              where: { id: inventory.id },
              data: {
                quantity: { increment: delta },
                status: inventory.status === "CONDEMNED" ? "CONDEMNED" : onHand + delta <= 0 ? "DISPOSED" : inventory.status === "RESERVED" ? "RESERVED" : "AVAILABLE",
              },
            });
            await recordInventoryMovement(tx, {
              farmId: currentFarmId(),
              inventoryItemId: inventory.id,
              productId: inventory.productId,
              batchId,
              date,
              movementType: "ADJUSTMENT",
              quantity: delta,
              unit: "egg",
              referenceType: "EGG_COLLECTION_CORRECTION",
              referenceId: collection.id,
              notes: "Correction to graded egg collection. The original collection record is retained.",
            });
          }
        } else if (row.quantity > 0) {
          const productName = "Table Eggs - " + GRADE_LABELS[row.grade];
          const product = await tx.product.upsert({
            where: { farmId_name: { farmId: currentFarmId(), name: productName } },
            update: {},
            create: { farmId: currentFarmId(), name: productName, unit: "egg" },
          });
          const lotCode = `EGG-${batch.traceCode}-${date.toISOString().slice(0, 10).replaceAll("-", "")}-${row.grade}`;
          const inventory = await tx.inventoryItem.create({
            data: {
              productId: product.id,
              batchId,
              quantity: row.quantity,
              costBasisMinor: 0,
              sellingPriceMinor: product.defaultPriceMinor,
              lotCode,
            },
          });
          inventoryItemId = inventory.id;
          await recordInventoryMovement(tx, {
            farmId: currentFarmId(),
            inventoryItemId: inventory.id,
            productId: product.id,
            batchId,
            date,
            movementType: "PRODUCTION",
            quantity: row.quantity,
            unit: "egg",
            referenceType: "EGG_COLLECTION",
            referenceId: collection.id,
            notes: "Graded eggs recorded from daily layer collection. Cost basis remains unallocated until layer cost accounting is configured.",
          });
        }

        await tx.eggCollectionGrade.upsert({
          where: { eggCollectionId_grade: { eggCollectionId: collection.id, grade: row.grade } },
          create: { eggCollectionId: collection.id, grade: row.grade, quantity: row.quantity, inventoryItemId },
          update: { quantity: row.quantity, inventoryItemId },
        });
      }

      if (withdrawalBlocked) {
        const summary = await condemnLayerEggLotsForWithdrawal(tx, {
          farmId: currentFarmId(),
          batchId,
          fromDate: date,
          toDate: endOfCollectionDay,
          reason: withdrawalNotes || "Eggs were collected during a medication withdrawal period.",
          actorUserId: session.user!.id,
          treatmentId: withdrawalTreatments[0]?.id ?? null,
        });
        if (summary.condemnedEggs > 0 || summary.condemnedCartons > 0) {
          await tx.auditLog.create({
            data: {
              farmId: currentFarmId(),
              userId: session.user!.id,
              action: "LAYER_WITHDRAWAL_STOCK_CONDEMNED",
              entity: "Batch",
              entityId: batchId,
              afterJson: JSON.stringify(summary),
            },
          });
        }
      }

      if (receiptKey && payloadHash) {
        await tx.setting.create({ data: { farmId: currentFarmId(), key: receiptKey, value: payloadHash } });
      }
      const final = await tx.eggCollection.findUniqueOrThrow({
        where: { id: collection.id },
        include: { batch: true, grades: { include: { inventoryItem: { include: { product: true } } }, orderBy: { grade: "asc" } } },
      });
      // Every version of the day's eggs is kept, with who saved it and how (inventory fix 1).
      const { batch: _batch, grades: finalGrades, ...finalRow } = final;
      await recordRevision(tx, {
        entity: "EggCollection", entityId: final.id, batchId, action: existing ? (mode === "ADD" ? "ADD" : "EDIT") : "CREATE",
        before: existing ? (({ grades, ...row }) => ({ ...row, grades: grades.map((g) => ({ grade: g.grade, quantity: g.quantity })) }))(existing) : null,
        after: { ...finalRow, grades: finalGrades.map((g) => ({ grade: g.grade, quantity: g.quantity })) },
        entered: existing && mode === "ADD" ? entered : null,
        userId: session.user!.id, channel: syncId ? "OFFLINE" : "WEB", submissionId,
      });
      return final;
    });

    return NextResponse.json(saved, { status: 200 });
  } catch (error) {
    if (error instanceof CollectionExistsError) {
      return NextResponse.json({
        error: "Eggs are already recorded for this flock on that day. Choose Add more eggs or Edit the day's figures.",
        code: "EGG_COLLECTION_EXISTS", existing: collectionSummary(error.existing),
      }, { status: 409 });
    }
    const message = error instanceof Error ? error.message : "Could not save egg collection.";
    const conflict = message.startsWith("EGG_COLLECTION_CHANGED") || message.startsWith("EGG_STOCK_CORRECTION_BLOCKED") || message.startsWith("LAYER_STAGE_CONFLICT") || message.startsWith("OFFLINE_EGG_CONFLICT:") || message.startsWith("LIVE_HENS_UNKNOWN:");
    return NextResponse.json({ error: message.replace(/^(OFFLINE_EGG_CONFLICT|LIVE_HENS_UNKNOWN|EGG_COLLECTION_CHANGED): /, "") }, { status: conflict ? 409 : 400 });
  }
}
