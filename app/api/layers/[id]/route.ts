import { NextResponse } from "next/server";
import { currentUserOrResponse } from "@/lib/current-user";
import { runAsFarm } from "@/lib/farm-scope";
import { prisma } from "@/lib/prisma";
import { loadFlockLedger } from "@/lib/flock-ledger";
import { layerPlan, layerPlanningSettings } from "@/lib/layer-planning.mjs";
import { eggsPerHenHoused } from "@/lib/layer-metrics.mjs";
import { LAYING_WEEKS, layingSummary, layingWeeks } from "@/lib/laying-flock.mjs";

// One layer flock's laying page (owner, 4 Dec 2026). Read-only for anyone on the farm, this farm's flocks only, layer
// flocks only. Everything comes from records that already exist: the flock ledger for live hens, egg collections, feed
// put out, recorded losses, and the farm's own planning ages (the same plan as Planning).
const headers = { "Cache-Control": "private, no-store" };
const readSettings = (value?: string | null) => { try { return layerPlanningSettings(JSON.parse(value ?? "null")); } catch { return layerPlanningSettings(null); } };

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await currentUserOrResponse(request);
  if (access.response) return access.response;
  const { id } = await params;
  const farmId = access.user.farmId;
  const today = new Date();
  const since = new Date(today.getTime() - LAYING_WEEKS * 7 * 86_400_000);
  return runAsFarm(farmId, async () => {
    const batch = await prisma.batch.findFirst({
      where: { id, farmId, OR: [{ productionType: "LAYER" }, { productionType: null, species: { contains: "LAYER", mode: "insensitive" } }] },
      select: { id: true, name: true, status: true, breed: true, placementHouse: true, initialChicks: true, hatchDate: true, startDate: true, placementNotes: true, lifecycleDateSource: true, layerStage: true },
    });
    if (!batch) return NextResponse.json({ error: "This layer flock was not found on your farm." }, { status: 404, headers });
    const [setting, ledger, collections, feed, losses, eggsSoFar, lastCollection] = await Promise.all([
      prisma.setting.findUnique({ where: { farmId_key: { farmId, key: "LAYER_PLANNING_V1" } }, select: { value: true } }),
      loadFlockLedger(prisma, id),
      prisma.eggCollection.findMany({ where: { batchId: id, date: { gt: since } }, select: { date: true, totalEggs: true, saleableEggs: true, liveHens: true }, orderBy: { date: "asc" } }),
      prisma.feedUsage.findMany({ where: { batchId: id, date: { gt: since } }, select: { date: true, quantityKg: true } }),
      prisma.mortalityEvent.findMany({ where: { batchId: id, date: { gt: since } }, select: { date: true, quantity: true } }),
      prisma.eggCollection.aggregate({ where: { batchId: id }, _sum: { totalEggs: true }, _count: { _all: true } }),
      prisma.eggCollection.findFirst({ where: { batchId: id }, orderBy: { date: "desc" }, select: { date: true } }),
    ]);
    const settings = readSettings(setting?.value);
    const plan = layerPlan({ batch, collections, today, settings });
    const weeks = layingWeeks({ collections, feed: feed.map((f) => ({ date: f.date, kg: Number(f.quantityKg) })), losses, today });
    const liveHens = ledger?.balance.ok && typeof ledger.balance.live === "number" ? ledger.balance.live : null;
    const totalEggs = eggsSoFar._count._all ? eggsSoFar._sum.totalEggs ?? 0 : null;
    return NextResponse.json({
      today: today.toISOString().slice(0, 10),
      flock: { id: batch.id, name: batch.name, status: batch.status, breed: batch.breed, house: batch.placementHouse, hensHoused: batch.initialChicks, startDate: batch.startDate.toISOString().slice(0, 10) },
      liveHens, liveHensNote: liveHens == null ? "The flock's records do not add up, so live hens cannot be counted. Check its losses and moves." : null,
      eggsSoFar: totalEggs, eggsPerHenHoused: totalEggs == null ? null : eggsPerHenHoused(totalEggs, batch.initialChicks),
      lastCollection: lastCollection?.date.toISOString().slice(0, 10) ?? null,
      plan, settings, weeks, summary: layingSummary(weeks),
    }, { headers });
  });
}
