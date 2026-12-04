import { NextResponse } from "next/server";
import { currentUserOrResponse } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { currentFarmId, ensureFarm } from "@/lib/operations";
import { parseCalendarDate } from "@/lib/poultry-metrics.mjs";
import { summarizeDay } from "@/lib/day-records.mjs";

const headers = { "Cache-Control": "private, no-store" };

/**
 * What is already recorded for one flock on one day (losses, feed put out, egg collection, weights), so a form can warn
 * before the same thing is recorded twice from another page. Read-only, this farm's flocks only.
 */
export async function GET(request: Request) {
  const session = await currentUserOrResponse(request);
  if (session.response) return session.response;
  await ensureFarm();
  const params = new URL(request.url).searchParams;
  const batchId = params.get("batchId");
  const dateText = params.get("date") ?? "";
  const date = parseCalendarDate(dateText);
  if (!batchId) return NextResponse.json({ error: "Choose a flock." }, { status: 400, headers });
  if (!date) return NextResponse.json({ error: "Invalid date." }, { status: 400, headers });
  const next = new Date(date.getTime() + 86_400_000);
  const day = { batchId, date: { gte: date, lt: next } };
  const result = await prisma.$transaction(async (tx) => {
    const owned = await tx.batch.findFirst({ where: { id: batchId, farmId: currentFarmId() }, select: { id: true } });
    if (!owned) return null;
    // One after another: queries inside an interactive transaction share one connection.
    const losses = await tx.mortalityEvent.findMany({ where: day, select: { quantity: true, kind: true } });
    const feed = await tx.feedUsage.findMany({ where: day, select: { quantityKg: true } });
    const eggs = await tx.eggCollection.findMany({ where: day, select: { totalEggs: true } });
    const weights = await tx.weightRecord.findMany({ where: day, select: { id: true } });
    return summarizeDay({ losses, feed: feed.map((r) => ({ quantityKg: Number(r.quantityKg) })), eggs, weights });
  });
  if (!result) return NextResponse.json({ error: "Flock not found." }, { status: 404, headers });
  return NextResponse.json({ batchId, date: dateText, ...result }, { headers });
}
