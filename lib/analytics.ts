import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { currentFarmId } from "@/lib/operations";
import { flockBirdEvents, loadFlockLedger, PROJECTION_PREFIX } from "@/lib/flock-ledger";
import { flockFeed, flockFeedSummary } from "@/lib/feed-ledger";
import { farmOffset } from "@/lib/climate.mjs";
import { buildFlockDays, hotDayComparison, FLOCK_DAY_VERSION, HOT_DAY_C, type FlockDay } from "@/lib/flock-day-rules.mjs";
import { metric } from "@/lib/catalogue.mjs";

/**
 * AgriData 1d: the analysis area and Farm Performance Intelligence. FlockDayFact rows are derived from the farm's
 * records and rebuilt whenever they are older than REBUILD_AFTER or on request; the records stay the source of truth.
 * Every figure says which metric it is (lib/catalogue.mjs), its level, its version and what was missing.
 */

type Tx = Prisma.TransactionClient;
const DAY = 86_400_000;
const REBUILD_AFTER_MS = 6 * 3600_000;
const num = (v: unknown) => (v == null ? null : Number(v));

/** Rebuilds one flock's days, from its start to today (or its last slaughter). */
async function rebuildFlock(tx: Tx, farmId: string, batch: { id: string; initialChicks: number; startDate: Date; status: string; actualSlaughter: Date | null }, now: Date) {
  const end = batch.status === "ACTIVE" || !batch.actualSlaughter ? now : batch.actualSlaughter;
  const from = batch.startDate, to = end < from ? from : end;
  const [events, counts, deaths, feed, checks, weights, house, outside] = await Promise.all([
    flockBirdEvents(tx, batch.id),
    tx.birdCount.findMany({ where: { batchId: batch.id }, select: { liveCount: true, date: true, createdAt: true, note: true } }),
    tx.mortalityEvent.findMany({ where: { batchId: batch.id }, select: { date: true, quantity: true } }),
    flockFeed(tx, batch.id),
    tx.dailyFlockCheck.findMany({ where: { batchId: batch.id }, select: { date: true, waterLiters: true } }),
    tx.weightRecord.findMany({ where: { batchId: batch.id, liveOrDressed: "LIVE" }, select: { date: true, avgWeightKg: true }, orderBy: { date: "asc" } }),
    tx.thermometerReading.findMany({ where: { farmId, readAt: { gte: new Date(from.getTime() - DAY), lte: new Date(to.getTime() + DAY) } }, select: { readAt: true, temperatureC: true, humidityPercent: true } }),
    tx.weatherSnapshot.findMany({ where: { farmId, observedAt: { gte: new Date(from.getTime() - DAY), lte: new Date(to.getTime() + DAY) } }, select: { observedAt: true, tempC: true, humidityPercent: true } }),
  ]);
  const days = buildFlockDays({
    initialBirds: batch.initialChicks, events, from, to, offset: farmOffset(process.env),
    headCounts: counts.filter((c) => !c.note || (!c.note.startsWith(PROJECTION_PREFIX) && c.note !== "Initial count")).map((c) => ({ count: c.liveCount, date: c.date, createdAt: c.createdAt })),
    deaths, feedDays: feed.days, water: checks.map((c) => ({ date: c.date, litres: num(c.waterLiters) })),
    weights: weights.map((w) => ({ date: w.date, avgKg: Number(w.avgWeightKg) })),
    house: house.map((r) => ({ at: r.readAt, temperatureC: num(r.temperatureC), humidityPercent: num(r.humidityPercent) })),
    outside: outside.map((r) => ({ at: r.observedAt, tempC: num(r.tempC), humidityPercent: num(r.humidityPercent) })),
  });
  await tx.flockDayFact.deleteMany({ where: { batchId: batch.id } });
  if (days.length) await tx.flockDayFact.createMany({ data: days.map((d) => ({ farmId, batchId: batch.id, day: new Date(d.day + "T00:00:00Z"), liveBirds: d.liveBirds, deaths: d.deaths, feedIssuedKg: d.feedIssuedKg, feedEatenKg: d.feedEatenKg, waterL: d.waterL, avgWeightKg: d.avgWeightKg, houseTempMinC: d.houseTempMinC, houseTempMaxC: d.houseTempMaxC, houseHumidityMean: d.houseHumidityMean, houseReadings: d.houseReadings, outsideTempMaxC: d.outsideTempMaxC, outsideTempMeanC: d.outsideTempMeanC, outsideHumidityMean: d.outsideHumidityMean, outsideReadings: d.outsideReadings, hotDay: d.hotDay, version: FLOCK_DAY_VERSION })) });
  return days.length;
}

/** Rebuilds the analysis area for active flocks and flocks closed in the last 120 days, when stale or when forced. */
export async function rebuildAnalysisArea(force = false, now = new Date()) {
  const farmId = currentFarmId();
  // Active flocks, and finished ones from the last two years (for cycle reports and comparisons with past flocks).
  const flocks = await prisma.batch.findMany({ where: { farmId, OR: [{ status: "ACTIVE" }, { actualSlaughter: { gte: new Date(now.getTime() - 730 * DAY) } }, { updatedAt: { gte: new Date(now.getTime() - 730 * DAY) } }] }, select: { id: true, initialChicks: true, startDate: true, status: true, actualSlaughter: true } });
  let rebuilt = 0;
  for (const f of flocks) {
    const last = await prisma.flockDayFact.findFirst({ where: { batchId: f.id }, orderBy: { builtAt: "desc" }, select: { builtAt: true, version: true } });
    // A finished flock's records rarely change: built once (Recalculate forces it). An active one every 6 hours.
    const fresh = last && last.version === FLOCK_DAY_VERSION && (f.status !== "ACTIVE" || now.getTime() - last.builtAt.getTime() < REBUILD_AFTER_MS);
    if (!force && fresh) continue;
    rebuilt += await prisma.$transaction((tx) => rebuildFlock(tx, farmId, f, now), { timeout: 60_000 });
  }
  return { flocks: flocks.length, daysRebuilt: rebuilt };
}

type Figure = { metric: string; name: string; level: string; version: number; value: number | null; unit: string; missing: string[]; note?: string };
const fig = (id: string, value: number | null, missing: string[] = [], note?: string): Figure => {
  const m = metric(id)!;
  return { metric: id, name: m.name, level: m.level, version: m.version, value, unit: m.unit, missing: value === null ? missing : [], ...(note ? { note } : {}) };
};

/** Farm Performance Intelligence: per flock, from the farm's own records only. Nothing here is shared. */
export async function farmPerformance(now = new Date()) {
  await rebuildAnalysisArea(false, now);
  const farmId = currentFarmId();
  const flocks = await prisma.batch.findMany({ where: { farmId, OR: [{ status: "ACTIVE" }, { actualSlaughter: { gte: new Date(now.getTime() - 120 * DAY) } }] }, select: { id: true, name: true, status: true, startDate: true, hatchDate: true, productionType: true }, orderBy: { startDate: "desc" } });
  const out = [];
  for (const f of flocks) {
    const result = await prisma.$transaction(async (tx) => {
      const [ledger, feed, rows] = await Promise.all([
        loadFlockLedger(tx, f.id),
        flockFeedSummary(tx, farmId, f.id),
        tx.flockDayFact.findMany({ where: { batchId: f.id }, orderBy: { day: "asc" } }),
      ]);
      const days: FlockDay[] = rows.map((r) => ({ day: r.day.toISOString().slice(0, 10), liveBirds: r.liveBirds, deaths: r.deaths, feedIssuedKg: num(r.feedIssuedKg), feedEatenKg: num(r.feedEatenKg), waterL: num(r.waterL), avgWeightKg: num(r.avgWeightKg), houseTempMinC: num(r.houseTempMinC), houseTempMaxC: num(r.houseTempMaxC), houseHumidityMean: num(r.houseHumidityMean), houseReadings: r.houseReadings, outsideTempMaxC: num(r.outsideTempMaxC), outsideTempMeanC: num(r.outsideTempMeanC), outsideHumidityMean: num(r.outsideHumidityMean), outsideReadings: r.outsideReadings, hotDay: r.hotDay }));
      const b = ledger?.balance;
      const joined = (ledger?.everInFlock ?? 0);
      const lost = b?.ok ? (b.mortality ?? 0) + (b.culls ?? 0) + (b.missing ?? 0) : null;
      const eatenDays = days.filter((d) => d.feedEatenKg != null && d.liveBirds);
      const eatenBirdDays = eatenDays.reduce((s, d) => s + (d.liveBirds ?? 0), 0);
      const withTemp = days.filter((d) => d.hotDay !== null).length;
      const comparison = hotDayComparison(days);
      const figures: Figure[] = [
        fig("live_birds", b?.ok ? (b.live as number) : null, [b?.error ?? "The flock's records do not balance."]),
        fig("mortality_percent", lost !== null && joined > 0 ? Math.round((lost / joined) * 10000) / 100 : null, ["Birds placed"]),
        fig("feed_per_bird_day", feed?.kgPerBirdDay != null ? Math.round(feed.kgPerBirdDay * 1000 * 10) / 10 : null, ["Feed put out"]),
        fig("feed_eaten_per_bird_day", eatenBirdDays > 0 ? Math.round((eatenDays.reduce((s, d) => s + (d.feedEatenKg ?? 0), 0) / eatenBirdDays) * 1000 * 10) / 10 : null, ["Leftover feed weighed in the feeders"]),
        fig("fcr", feed?.fcr ? Math.round(feed.fcr.value * 100) / 100 : null, [feed?.fcrNote ?? "Two live weighings"], feed?.fcr?.method),
        fig("daily_check_coverage", null, []),
        fig("hot_days", withTemp ? days.filter((d) => d.hotDay).length : null, ["A house sensor or the farm location (for outside weather)"], withTemp ? `${withTemp} of ${days.length} days had a temperature; a hot day reached ${HOT_DAY_C} °C.` : undefined),
        fig("losses_on_hot_days", comparison.status === "CALCULATED" ? comparison.hotRate ?? null : null, [comparison.note], comparison.status === "CALCULATED" ? `${comparison.hotRate} on ${comparison.hotDays} hot days against ${comparison.otherRate} on ${comparison.otherDays} other days. ${comparison.note}` : undefined),
      ];
      const checks = await tx.dailyFlockCheck.count({ where: { batchId: f.id } });
      const onFarm = days.length;
      figures[5] = fig("daily_check_coverage", onFarm ? Math.round((Math.min(checks, onFarm) / onFarm) * 100) : null, ["Days on the farm"]);
      const ageDays = Math.floor((now.getTime() - (f.hatchDate ?? f.startDate).getTime()) / DAY);
      return { id: f.id, name: f.name, status: f.status, productionType: f.productionType, ageDays, days: onFarm, figures, trend: days.slice(-30).map((d) => ({ day: d.day, liveBirds: d.liveBirds, deaths: d.deaths, feedIssuedKg: d.feedIssuedKg, houseTempMaxC: d.houseTempMaxC, outsideTempMaxC: d.outsideTempMaxC })) };
    });
    out.push(result);
  }
  return { preparedAt: now.toISOString(), flocks: out };
}
