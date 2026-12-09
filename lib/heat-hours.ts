import { prisma } from "@/lib/prisma";
import { currentFarmId } from "@/lib/farm-scope";
import { FARM_TIME_ZONE } from "@/lib/poultry-metrics.mjs";
import { suggestHotHours, type HotHoursSuggestion } from "@/lib/heat-watch-rules.mjs";

const DAYS = 30;
const CACHE_MS = 6 * 3_600_000;
const MAX_ROWS = 120_000;
const cache = new Map<string, { at: number; value: HotHoursSuggestion | null }>();

const hourFormat = new Intl.DateTimeFormat("en-CA", { timeZone: FARM_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });
function farmHour(d: Date) {
  const p = Object.fromEntries(hourFormat.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}`;
}

/**
 * This farm's own hot hours from the last 30 days of its pen thermometers (lib/heat-watch-rules.mjs), cached per
 * farm for 6 hours and never shared between farms. Null with under a week of readings. Never throws.
 */
export async function farmHotHours(now = new Date()): Promise<HotHoursSuggestion | null> {
  try {
    const farmId = currentFarmId();
    const hit = cache.get(farmId);
    if (hit && now.getTime() - hit.at < CACHE_MS && now.getTime() >= hit.at) return hit.value;
    const rows = await prisma.thermometerReading.findMany({
      where: { farmId, readAt: { gte: new Date(now.getTime() - DAYS * 86_400_000), lte: now } },
      orderBy: { readAt: "desc" }, take: MAX_ROWS,
      select: { sensor: true, readAt: true, temperatureC: true, humidityPercent: true },
    });
    const value = suggestHotHours(rows.map((r) => ({
      sensor: r.sensor, hour: farmHour(r.readAt), c: Number(r.temperatureC), rh: r.humidityPercent == null ? null : Number(r.humidityPercent),
    })));
    cache.set(farmId, { at: now.getTime(), value });
    return value;
  } catch {
    return null;
  }
}
