import { NextResponse } from "next/server";
import { currentUserOrResponse, currentUserOrRoleResponse } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { currentFarmId, ensureFarm } from "@/lib/operations";
import { syncLiveSale } from "@/lib/ledger-gaps";

const statuses = new Set(["NEW","CONFIRMED","PREPARING","READY","OUT_FOR_DELIVERY","COMPLETED","CANCELLED"]);

export async function GET(request: Request) {
  const session = await currentUserOrResponse(request);
  if (session.response) return session.response;
  await ensureFarm();
  const orders = await prisma.sale.findMany({
    where: { farmId: currentFarmId(), orderStatus: { not: "COMPLETED" } },
    include: { items: true, customer: true },
    orderBy: { date: "desc" },
    take: 100,
  });
  return NextResponse.json(orders);
}

export async function PATCH(request: Request) {
  const session = await currentUserOrRoleResponse(request);
  if (session.response) return session.response;
  try {
    await ensureFarm();
    const input = await request.json();
    const id = String(input.id || "");
    const orderStatus = String(input.orderStatus || "").toUpperCase();
    if (!id || !statuses.has(orderStatus)) return NextResponse.json({ error: "Order id and a valid order status are required." }, { status: 400 });
    // Live birds on an order leave the flock when it is out for delivery or completed, and come back if it goes back
    // to an earlier status or is cancelled (lib/ledger-gaps.ts syncLiveSale).
    const result = await prisma.$transaction(async (tx) => {
      const sale = await tx.sale.findFirst({ where: { id, farmId: currentFarmId() }, select: { id: true, date: true, orderStatus: true, items: { select: { id: true, batchId: true, liveBirds: true, quantity: true, description: true } } } });
      if (!sale) return "NOT_FOUND" as const;
      await tx.sale.updateMany({ where: { id, farmId: currentFarmId() }, data: { orderStatus: orderStatus as any } });
      await syncLiveSale(tx, { ...sale, orderStatus }, session.user!.id);
      return "OK" as const;
    });
    if (result === "NOT_FOUND") return NextResponse.json({ error: "Order not found." }, { status: 404 });
    return NextResponse.json(await prisma.sale.findFirst({ where: { id, farmId: currentFarmId() }, include: { items: true, customer: true } }));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not update order." }, { status: 400 });
  }
}
