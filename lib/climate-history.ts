import { prisma } from "@/lib/prisma";
import { currentFarmId } from "@/lib/operations";
import { FARM_TIME_ZONE } from "@/lib/poultry-metrics.mjs";
import { farmNights, monthlyClimate, nightsAgainstNextDay, type HourMean } from "@/lib/climate-history.mjs";

/**
 * Climate over time for the farm (rules in lib/climate-history.mjs). Thermometer readings are averaged per hour in the
 * database (farm clock), up to 3 years back, so a month can be set beside the same month in earlier years. Losses come
 * from the analysis area (FlockDayFact, whole farm) and eggs from egg collections. Cached per farm for 6 hours: the
 * picture changes slowly, and the cache is never shared between farms.
 */
const YEARS_BACK = 3;
const CACHE_MS = 6 * 3_600_000;
const cache = new Map<string, { at: number; value: Awaited<ReturnType<typeof build>> }>();

async function build(farmId: string, now: Date) {
  const since = new Date(now.getTime() - YEARS_BACK * 366 * 86_400_000);
  const [hours, days, eggs] = await Promise.all([
    // readAt is stored as UTC; "AT TIME ZONE 'UTC' AT TIME ZONE farm" gives the farm's own clock.
    prisma.$queryRaw<{ sensor: string; hour: string; c: number; rh: number | null }[]>`
      SELECT "sensor", to_char(date_trunc('hour', ("readAt" AT TIME ZONE 'UTC') AT TIME ZONE ${FARM_TIME_ZONE}), 'YYYY-MM-DD HH24') AS "hour",
             avg("temperatureC")::float8 AS "c", avg("humidityPercent")::float8 AS "rh"
      FROM "ThermometerReading"
      WHERE "farmId" = ${farmId} AND "readAt" >= ${since} AND "readAt" <= ${now}
      GROUP BY 1, 2
      LIMIT 300000`,
    prisma.flockDayFact.groupBy({ by: ["day"], where: { farmId, day: { gte: since } }, _sum: { deaths: true, liveBirds: true }, orderBy: { day: "asc" }, take: 5000 }),
    prisma.eggCollection.groupBy({ by: ["date"], where: { farmId, date: { gte: since } }, _sum: { totalEggs: true, liveHens: true }, orderBy: { date: "asc" }, take: 5000 }),
  ]);
  const clean: HourMean[] = hours.map((h) => ({ sensor: h.sensor, hour: h.hour, c: Number(h.c), rh: h.rh == null ? null : Number(h.rh) }));
  const nights = farmNights(clean);
  return {
    months: monthlyClimate(clean),
    nights: nightsAgainstNextDay(
      nights,
      days.map((d) => ({ date: d.day.toISOString().slice(0, 10), deaths: d._sum.deaths ?? 0, liveBirds: d._sum.liveBirds ?? 0 })),
      eggs.map((e) => ({ date: e.date.toISOString().slice(0, 10), eggs: e._sum.totalEggs ?? 0, hens: e._sum.liveHens ?? 0 })),
    ),
    nightCount: nights.length,
    firstNight: nights[0]?.date ?? null,
    lastNight: nights.at(-1)?.date ?? null,
  };
}

export async function climateHistory(now = new Date()) {
  const farmId = currentFarmId();
  const hit = cache.get(farmId);
  if (hit && now.getTime() - hit.at < CACHE_MS && now.getTime() >= hit.at) return { ...hit.value, builtAt: new Date(hit.at).toISOString() };
  const value = await build(farmId, now);
  cache.set(farmId, { at: now.getTime(), value });
  return { ...value, builtAt: now.toISOString() };
}
