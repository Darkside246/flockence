import { NextResponse } from "next/server";
import { currentUserOrResponse } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { currentFarmId, ensureFarm } from "@/lib/operations";
import { ledgerLive } from "@/lib/flock-ledger";
import { TREND_WEEKS, eggsTrend, feedStoreTrend, liveTrend, lossesTrend } from "@/lib/overview-trends.mjs";

// Trend lines under the overview's key figures: the last 12 weeks, from records that already exist, read-only and
// farm-scoped. Live birds use the flock ledger's own count (ledgerLive), feed in store the dashboard's rule. Rows are
// loaded in bulk, one query per table, not per flock or per week.
const DAY = 86_400_000;

export async function GET(request: Request) {
  const session = await currentUserOrResponse(request);
  if (session.response) return session.response;
  await ensureFarm();
  const farmId = currentFarmId();
  const today = new Date();
  const since = new Date(today.getTime() - TREND_WEEKS * 7 * DAY);

  // Flocks that had birds at some point in the window: still on the farm, or finished inside it.
  const flocks = await prisma.batch.findMany({
    where: { farmId, recordStatus: "ACTUAL", status: { not: "PLANNED" }, startDate: { lte: today }, OR: [{ status: "ACTIVE" }, { actualSlaughter: { gt: since } }, { updatedAt: { gt: since } }] },
    select: { id: true, startDate: true, initialChicks: true, placementHouse: true, productionType: true, species: true },
  });
  const ids = flocks.map((f) => f.id);
  const [deaths, sent, moves, counts, collections, purchases, usage, recentDeaths] = await Promise.all([
    prisma.mortalityEvent.findMany({ where: { batchId: { in: ids }, date: { lte: today } }, select: { batchId: true, quantity: true, kind: true, date: true, createdAt: true } }),
    prisma.slaughterEvent.findMany({ where: { batchId: { in: ids }, date: { lte: today } }, select: { batchId: true, sentQuantity: true, date: true, createdAt: true } }),
    prisma.birdMovement.findMany({ where: { batchId: { in: ids }, voidedAt: null, date: { lte: today } }, select: { batchId: true, type: true, quantity: true, date: true, createdAt: true, fromHouse: true, toHouse: true } }),
    prisma.birdCount.findMany({ where: { batchId: { in: ids }, date: { lte: today } }, select: { batchId: true, liveCount: true, date: true, createdAt: true, note: true } }),
    prisma.eggCollection.findMany({ where: { batch: { farmId }, date: { gt: since } }, select: { date: true, totalEggs: true } }),
    prisma.feedPurchase.findMany({ where: { farmId }, select: { date: true, bagSizeKg: true, quantityBags: true } }),
    prisma.feedUsage.findMany({ where: { batch: { farmId } }, select: { date: true, quantityKg: true, returnedKg: true } }),
    prisma.mortalityEvent.findMany({ where: { batch: { farmId }, date: { gt: since } }, select: { date: true, quantity: true } }),
  ]);

  const group = <T extends { batchId: string }>(rows: T[]) => {
    const m = new Map<string, T[]>();
    for (const r of rows) m.set(r.batchId, [...(m.get(r.batchId) ?? []), r]);
    return m;
  };
  const [deathsOf, sentOf, movesOf, countsOf] = [group(deaths), group(sent), group(moves), group(counts)];
  const isLayer = (f: typeof flocks[number]) => f.productionType === "LAYER" || (f.productionType == null && f.species.toUpperCase() === "LAYER");
  const byId = new Map(flocks.map((f) => [f.id, f]));
  const live = liveTrend(flocks.map((f) => ({ id: f.id, layer: isLayer(f), startDate: f.startDate })), (f, asOf) => {
    const batch = byId.get(f.id)!;
    return ledgerLive(batch, { deaths: deathsOf.get(f.id) ?? [], sent: sentOf.get(f.id) ?? [], moves: movesOf.get(f.id) ?? [], counts: countsOf.get(f.id) ?? [] }, asOf);
  }, today);

  return NextResponse.json({
    weeks: TREND_WEEKS,
    ...live,
    eggs: eggsTrend(collections, today),
    feedInStore: feedStoreTrend(
      purchases.map((p) => ({ date: p.date, kg: Number(p.bagSizeKg) * Number(p.quantityBags) })),
      usage.map((u) => ({ date: u.date, issuedKg: Number(u.quantityKg), returnedKg: u.returnedKg == null ? null : Number(u.returnedKg) })),
      today,
    ),
    losses: lossesTrend(recentDeaths, today),
  }, { headers: { "Cache-Control": "private, no-store" } });
}
