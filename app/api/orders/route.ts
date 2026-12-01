import { NextResponse } from "next/server";
import { currentUserOrResponse, currentUserOrRoleResponse } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { currentFarmId, ensureFarm } from "@/lib/operations";
import { voidLiveDispositions } from "@/lib/ledger-gaps";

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
    // Live birds sold on an order (AgriData 1b): cancelling gives them back to the flock; a cancelled order with live
    // birds is not reopened here, because the birds may have been used since. Record a new sale instead.
    const result = await prisma.$transaction(async (tx) => {
      const sale = await tx.sale.findFirst({ where: { id, farmId: currentFarmId() }, select: { orderStatus: true, items: { select: { id: true, liveBirds: true } } } });
      if (!sale) return "NOT_FOUND" as const;
      const live = sale.items.filter((i) => i.liveBirds).map((i) => i.id);
      if (live.length && sale.orderStatus === "CANCELLED" && orderStatus !== "CANCELLED") return "REOPEN_LIVE" as const;
      await tx.sale.updateMany({ where: { id, farmId: currentFarmId() }, data: { orderStatus: orderStatus as any } });
      if (live.length && orderStatus === "CANCELLED" && sale.orderStatus !== "CANCELLED") {
        await voidLiveDispositions(tx, "SALE_ITEM", live, session.user!.id, "Order cancelled");
      }
      return "OK" as const;
    });
    if (result === "NOT_FOUND") return NextResponse.json({ error: "Order not found." }, { status: 404 });
    if (result === "REOPEN_LIVE") return NextResponse.json({ error: "This cancelled order sold live birds, which went back to the flock. Record a new sale instead of reopening it." }, { status: 409 });
    return NextResponse.json(await prisma.sale.findFirst({ where: { id, farmId: currentFarmId() }, include: { items: true, customer: true } }));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not update order." }, { status: 400 });
  }
}
