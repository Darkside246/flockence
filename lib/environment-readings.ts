// Directive §48 environmental readings: the latest reading from each room thermometer linked to this farm (SwitchBot
// and similar, through /api/integrations/thermometers). Read-only and farm-scoped; two small queries, no row scan.
import { prisma } from "./prisma";
import { currentFarmId } from "./operations";

/** How far back a thermometer still counts as one of the farm's sensors. Older ones are not shown as current. */
export const ENVIRONMENT_WINDOW_DAYS = 7;

export async function latestEnvironmentReadings(now = new Date()) {
  const farmId = currentFarmId();
  const since = new Date(now.getTime() - ENVIRONMENT_WINDOW_DAYS * 86_400_000);
  const latest = await prisma.thermometerReading.groupBy({ by: ["sensor"], where: { farmId, readAt: { gte: since } }, _max: { readAt: true } });
  const wanted = latest.filter((row) => row._max.readAt).map((row) => ({ sensor: row.sensor, readAt: row._max.readAt as Date }));
  if (wanted.length === 0) return [];
  const rows = await prisma.thermometerReading.findMany({
    where: { farmId, OR: wanted },
    select: { sensor: true, readAt: true, temperatureC: true, humidityPercent: true },
    orderBy: { sensor: "asc" },
  });
  return rows.map((row) => ({
    sensor: row.sensor,
    readAt: row.readAt.toISOString(),
    temperatureC: Number(row.temperatureC),
    humidityPercent: row.humidityPercent == null ? null : Number(row.humidityPercent),
  }));
}
