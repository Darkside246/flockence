import { NextResponse } from "next/server";
import { currentUserOrResponse, currentUserOrRoleResponse } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { ensureFarm, currentFarmId } from "@/lib/operations";
import { recordInventoryMovement } from "@/lib/inventory-ledger";
import { recordLiveDisposition } from "@/lib/ledger-gaps";
import { claimSubmission, createOnce, earlierSubmission, keepSubmission, requireSubmissionKey, submissionErrorResponse } from "@/lib/submission";

export async function GET(request: Request) {
  const session = await currentUserOrResponse(request);
  if (session.response) return session.response;
  await ensureFarm();
  return NextResponse.json(await prisma.householdConsumption.findMany({ where: { batch: { farmId: currentFarmId() } }, orderBy: { date: "desc" }, include: { batch: true } }));
}

export async function POST(request: Request) {
  const session = await currentUserOrRoleResponse(request);
  if (session.response) return session.response;
  try {
    await ensureFarm();
    const input = await request.json();
    if (!input.product || !input.date || Number(input.quantity) <= 0) return NextResponse.json({ error: "Product, date and quantity are required." }, { status: 400 });
    // Inventory fix 2: every save carries a retry key; a resend gets the first record back, never a second one.
    const submission = requireSubmissionKey(input); if (submission.response) return submission.response;
    const earlier = await earlierSubmission(submission.key, "HouseholdConsumption", input); if (earlier) return earlier;
    const batch = input.batchId ? await prisma.batch.findFirst({ where: { id: input.batchId, farmId: currentFarmId() } }) : null;
    if (input.batchId && !batch) return NextResponse.json({ error: "Batch not found." }, { status: 404 });
    const quantity = Number(input.quantity);
    const weightKg = input.weightKg == null || input.weightKg === "" ? null : Number(input.weightKg);
    const estimatedValueMinor = Math.max(0, Number(input.estimatedValueMinor ?? 0));
    // Live birds taken from a flock for the household (AgriData 1b) leave the flock ledger, not stock.
    const liveBirds = input.liveBirds === true;
    if (liveBirds && (!batch || !Number.isSafeInteger(quantity) || quantity < 1)) return NextResponse.json({ error: "Choose the flock, and a whole number of live birds." }, { status: 400 });
    const record = await prisma.$transaction(async tx => {
      await claimSubmission(tx, submission.key, "HouseholdConsumption", input);
      if (liveBirds) {
        const created = await tx.householdConsumption.create({ data: { batchId: batch!.id, date: new Date(input.date), product: String(input.product).trim(), quantity, weightKg, estimatedValueMinor, cashReceivedMinor: 0, liveBirds: true } });
        await recordLiveDisposition(tx, { batchId: batch!.id, type: "HOUSEHOLD", date: new Date(input.date), quantity, referenceType: "HOUSEHOLD", reference: created.id, userId: session.user!.id, notes: created.product });
        await keepSubmission(tx, submission.key, "HouseholdConsumption", created.id, input);
        return created;
      }
      let inventoryId: string | null = input.inventoryItemId ? String(input.inventoryItemId) : null;
      if (!inventoryId) {
        const candidate = await tx.inventoryItem.findFirst({
          where: {
            product: { farmId: currentFarmId(), name: String(input.product).trim() },
            ...(batch?.id ? { batchId: batch.id } : {}),
            status: "AVAILABLE",
            quantity: { gte: quantity },
          },
          orderBy: { createdAt: "asc" },
        });
        inventoryId = candidate?.id ?? null;
      }
      if (inventoryId) {
        const deducted = await tx.inventoryItem.updateMany({
          where: { id: inventoryId, product: { farmId: currentFarmId() }, status: "AVAILABLE", quantity: { gte: quantity } },
          data: { quantity: { decrement: quantity } },
        });
        if (deducted.count !== 1) throw new Error("Inventory changed before household use could be recorded.");
      }

      const created = await tx.householdConsumption.create({
        data: {
          batchId: batch?.id,
          date: new Date(input.date),
          product: String(input.product).trim(),
          quantity,
          weightKg,
          estimatedValueMinor,
          cashReceivedMinor: 0,
        },
      });

      if (inventoryId) {
        const inventory = await tx.inventoryItem.findUnique({ where: { id: inventoryId }, select: { productId: true, batchId: true } });
        if (inventory) {
          await tx.inventoryItem.updateMany({ where: { id: inventoryId, quantity: 0 }, data: { status: "HOUSEHOLD" } });
          await recordInventoryMovement(tx, {
            farmId: currentFarmId(),
            inventoryItemId: inventoryId,
            productId: inventory.productId,
            batchId: batch?.id || inventory.batchId,
            date: new Date(input.date),
            movementType: "HOUSEHOLD",
            quantity,
            unit: String(input.unit || "each"),
            weightKg,
            referenceType: "HOUSEHOLD_CONSUMPTION",
            referenceId: created.id,
            notes: "Inventory consumed by household.",
          });
        }
      }
      await keepSubmission(tx, submission.key, "HouseholdConsumption", created.id, input);
      return created;
    });
    return NextResponse.json(record, { status: 201 });
  } catch (error) { const keyed = submissionErrorResponse(error); if (keyed) return keyed; return NextResponse.json({ error: error instanceof Error ? error.message : "Could not record household use." }, { status: 400 }); }
}
