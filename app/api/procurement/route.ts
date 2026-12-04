import { NextResponse } from "next/server";
import { currentUserOrResponse } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { currentFarmId, ensureFarm } from "@/lib/operations";
import { calculateLifecycle } from "@/lib/lifecycle";
import { feedStore } from "@/lib/feed-ledger";
import { feedOnHand } from "@/lib/farm-engine.mjs";
import { FEED_FORECAST_VERSION } from "@/lib/feed-backtest.mjs";

export async function GET(request: Request) {
  const session = await currentUserOrResponse(request);
  if (session.response) return session.response;
  await ensureFarm();
  const now = new Date();
  const since = new Date(now);
  since.setUTCDate(since.getUTCDate() - 7);

  const leadTimeSetting = await prisma.setting.findUnique({
    where: { farmId_key: { farmId: currentFarmId(), key: "feed_reorder_lead_days" } },
  });
  const configuredLeadDays = Number(leadTimeSetting?.value ?? 7);
  const layerLeadDays = Number.isInteger(configuredLeadDays) ? Math.max(1, Math.min(60, configuredLeadDays)) : 7;

  const [store, usage, batches] = await Promise.all([
    // Feed in store comes from the one feed ledger (Phase 2b, KI-02): bought − put out + taken back. It is not worked out
    // again here.
    prisma.$transaction((tx) => feedStore(tx, currentFarmId())),
    prisma.feedUsage.findMany({ where: { batch: { farmId: currentFarmId() }, date: { gte: since } }, orderBy: { date: "asc" } }),
    prisma.batch.findMany({
      where: { farmId: currentFarmId(), status: "ACTIVE" },
      include: {
        weights: { where: { liveOrDressed: "LIVE" }, orderBy: { date: "desc" }, take: 2 },
        birdCounts: { orderBy: { date: "desc" }, take: 1 },
        mortalityEvents: true,
      },
    }),
  ]);

  // Feed that left the store in the last seven days: put out less what was taken back.
  const netKg = (row: { quantityKg: unknown; returnedKg: unknown }) => Number(row.quantityKg) - Number(row.returnedKg ?? 0);
  const usedKgLast7 = usage.reduce((sum, row) => sum + netKg(row), 0);
  const purchasedKg = store.boughtKg;
  const usedKgTotal = store.issuedKg - store.returnedKg;
  // A store below zero means the records do not add up (feed put out that was never bought through Flockence). That is
  // not "no feed": the on-hand figure and the reorder suggestion are withheld and the reason is given.
  const { onHandKg: feedOnHandKg, problem: onHandProblem } = feedOnHand(store);
  const avgDailyFarmUsageKg = usedKgLast7 / 7;

  const batchNeeds = batches.map((batch) => {
    const batchRows = usage.filter(row => row.batchId === batch.id);
    const batchUsage7 = batchRows.reduce((sum, row) => sum + netKg(row), 0);
    // Days of the last 7 with a feed record for this flock. A day without one counts as no feed in the average below.
    const daysRecorded = Math.min(7, new Set(batchRows.map(row => row.date.toISOString().slice(0, 10))).size);
    const dailyUsage = batchUsage7 / 7;
    const isLayer = batch.productionType === "LAYER" || (batch.productionType == null && batch.species.toUpperCase() === "LAYER");
    if (isLayer) {
      // Layers remain in production beyond a broiler harvest window. Forecast only
      // the configurable supplier lead-time requirement, never a fictitious harvest date.
      return {
        batchId: batch.id, name: batch.name, productionType: "LAYER",
        planningBasis: "SUPPLIER_LEAD_TIME", remainingDays: layerLeadDays,
        dailyUsageKg: dailyUsage, daysRecorded,
        projectedNeedKg: dailyUsage > 0 ? dailyUsage * layerLeadDays : null,
      };
    }

    const [latest, previous] = batch.weights;
    const lifecycle = calculateLifecycle({
      hatchDate: batch.hatchDate,
      purchaseDate: batch.purchaseDate,
      startDate: batch.startDate,
      targetAgeDays: batch.targetSlaughterAgeDays,
      decisionMode: batch.slaughterDecisionMode,
      targetLiveWeightKg: batch.targetLiveWeightKg ? Number(batch.targetLiveWeightKg) : null,
      latestLiveWeightKg: latest ? Number(latest.avgWeightKg) : null,
      latestWeightDate: latest?.date,
      previousLiveWeightKg: previous ? Number(previous.avgWeightKg) : null,
      previousWeightDate: previous?.date,
    });
    const projectedDays = lifecycle.projectedWeightDate ? Math.max(0, Math.ceil((lifecycle.projectedWeightDate.getTime() - now.getTime()) / 86400000)) : null;
    const remainingDays =
      batch.slaughterDecisionMode === "WEIGHT_TARGET" && projectedDays != null
        ? projectedDays
        : batch.slaughterDecisionMode === "AGE_OR_WEIGHT" && projectedDays != null
          ? Math.min(lifecycle.daysToAgeTarget, projectedDays)
          : lifecycle.daysToAgeTarget;
    return {
      batchId: batch.id, name: batch.name, productionType: "BROILER",
      planningBasis: "HARVEST_WINDOW", remainingDays, dailyUsageKg: dailyUsage, daysRecorded,
      projectedNeedKg: dailyUsage > 0 ? dailyUsage * remainingDays : null,
    };
  });

  const projectedNeedKg = batchNeeds.reduce((sum, row) => sum + (row.projectedNeedKg ?? 0), 0);
  const safetyStockKg = avgDailyFarmUsageKg * 2;
  const reorderKg = feedOnHandKg == null ? null : Math.max(0, projectedNeedKg + safetyStockKg - feedOnHandKg);

  return NextResponse.json({
    generatedAt: now.toISOString(),
    feed: {
      purchasedKg: Number(purchasedKg.toFixed(2)),
      usedKgTotal: Number(usedKgTotal.toFixed(2)),
      usedKgLast7: Number(usedKgLast7.toFixed(2)),
      averageDailyUsageKg: Number(avgDailyFarmUsageKg.toFixed(2)),
      onHandEstimateKg: feedOnHandKg == null ? null : Number(feedOnHandKg.toFixed(2)),
      onHandProblem,
      projectedNeedToAgeTargetKg: Number(projectedNeedKg.toFixed(2)),
      safetyStockKg: Number(safetyStockKg.toFixed(2)),
      reorderRecommendationKg: reorderKg == null ? null : Number(reorderKg.toFixed(2)),
      reorderRecommended: reorderKg == null ? null : reorderKg > 0,
    },
    batches: batchNeeds,
    // Directive §26: what the forecast states about itself. The figures above are unchanged (phase 12b; method choice waits for the real-data backtest).
    method: {
      version: FEED_FORECAST_VERSION,
      inputs: { flocks: batchNeeds.length, window: "last 7 days", flocksWithUnrecordedDays: batchNeeds.filter(b => b.daysRecorded < 7).map(b => ({ name: b.name, daysRecorded: b.daysRecorded })) },
      assumptions: ["Each flock eats over the days ahead what it ate on average over the last 7 days.", "A day with no feed record counts as no feed."],
      limitations: [
        "Broilers eat more each day, so a 7-day average understates what they will need. Backtested on simulated broiler flocks it said about 28% too little feed for the next 7 days and 40% too little for the next 14.",
        "Unrecorded days lower the average and the need.",
      ],
    },
    notes: [
      "Feed on hand is the feed ledger: feed bought minus feed put out plus feed taken back to the store.",
      "Broiler projected need uses recorded seven-day feed use through the expected harvest window.",
      "Layer projected need uses recorded seven-day feed use over the configured supplier lead-time window; layer flocks are not assigned a broiler slaughter date.",
      "Configure the feed_reorder_lead_days farm setting to match the supplier lead time. The default is seven days until configured.",
      "A two-day safety stock is added when there is recent farm-wide usage.",
      "A farmer should verify physical feed stock before placing a purchase.",
    ],
  });
}
