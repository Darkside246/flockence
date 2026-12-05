import { NextResponse } from "next/server";
import { currentUserOrResponse } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { currentFarmId, ensureFarm } from "@/lib/operations";
import { calculateLifecycle } from "@/lib/lifecycle";
import { financeOverview } from "@/lib/finance-overview-data";
import { loadFarmProduction } from "@/lib/farm-production-data";
import { broilerWeightSeries, layerWeeks, monthRanges, sumByWeek } from "@/lib/performance-charts.mjs";

// The pictures on Performance (owner, 4 Dec 2026). Read-only, from records that already exist, for the farm's own kinds of
// production only. Weeks: the last 12; money: the last 6 months, by the same rules as the Finances overview.
const WEEKS = 12;
const MONTHS = 6;

export async function GET(request: Request) {
  const session = await currentUserOrResponse(request);
  if (session.response) return session.response;
  await ensureFarm();
  const farmId = currentFarmId();
  const today = new Date();
  const since = new Date(today.getTime() - WEEKS * 7 * 86_400_000);
  const production = await loadFarmProduction(farmId);

  const [feed, losses, collections, broilers] = await Promise.all([
    prisma.feedUsage.findMany({ where: { batch: { farmId }, date: { gt: since } }, select: { date: true, quantityKg: true } }),
    prisma.mortalityEvent.findMany({ where: { batch: { farmId }, date: { gt: since } }, select: { date: true, quantity: true } }),
    production.layers
      ? prisma.eggCollection.findMany({ where: { batch: { farmId, status: { in: ["PLANNED", "ACTIVE"] } }, date: { gt: since } }, select: { date: true, totalEggs: true, saleableEggs: true, liveHens: true } })
      : Promise.resolve([]),
    production.broilers
      ? prisma.batch.findMany({
        where: { farmId, status: "ACTIVE", OR: [{ productionType: "BROILER" }, { productionType: null, species: { not: "LAYER" } }] },
        select: { id: true, name: true, hatchDate: true, purchaseDate: true, startDate: true, lifecycleDateSource: true, targetSlaughterAgeDays: true, targetLiveWeightKg: true, slaughterDecisionMode: true,
          weights: { where: { liveOrDressed: "LIVE" }, select: { date: true, avgWeightKg: true }, orderBy: { date: "asc" } } },
        orderBy: { startDate: "asc" },
      })
      : Promise.resolve([]),
  ]);

  const months = await Promise.all(monthRanges(today, MONTHS).map(async (m) => {
    const o = await financeOverview(m.from, m.to);
    return { label: m.label, from: m.from, to: m.to, salesMinor: o.sales.totalMinor, costsMinor: o.costs.totalMinor };
  }));

  const broilerFlocks = broilers.map((b) => {
    const [latest, previous] = [...b.weights].reverse();
    const life = calculateLifecycle({
      hatchDate: b.hatchDate, purchaseDate: b.purchaseDate, startDate: b.startDate, dateSource: b.lifecycleDateSource,
      targetAgeDays: b.targetSlaughterAgeDays, decisionMode: b.slaughterDecisionMode as never,
      targetLiveWeightKg: b.targetLiveWeightKg == null ? null : Number(b.targetLiveWeightKg),
      latestLiveWeightKg: latest ? Number(latest.avgWeightKg) : null, latestWeightDate: latest?.date ?? null,
      previousLiveWeightKg: previous ? Number(previous.avgWeightKg) : null, previousWeightDate: previous?.date ?? null,
    }, today);
    const origin = b.hatchDate ?? b.purchaseDate ?? b.startDate;
    return { id: b.id, name: b.name, ageDays: life.ageDays, ...broilerWeightSeries({ origin, weights: b.weights.map((w) => ({ date: w.date, avgWeightKg: Number(w.avgWeightKg) })), targetKg: b.targetLiveWeightKg == null ? null : Number(b.targetLiveWeightKg), projectedDate: life.projectedWeightDate }) };
  });

  return NextResponse.json({
    production,
    today: today.toISOString().slice(0, 10),
    feed: sumByWeek(feed.map((f) => ({ date: f.date, kg: Number(f.quantityKg) })), (f) => f.kg, today, WEEKS, null),
    losses: sumByWeek(losses, (l) => l.quantity, today, WEEKS, 0),
    layers: production.layers ? layerWeeks(collections, today, WEEKS) : null,
    broilers: production.broilers ? broilerFlocks : null,
    money: months,
  }, { headers: { "Cache-Control": "private, no-store" } });
}
