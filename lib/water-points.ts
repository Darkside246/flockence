import { prisma } from "@/lib/prisma";
import { currentFarmId } from "@/lib/operations";

/** The farm's water points (lib/water-measure.mjs), kept as one JSON list in the farm's settings. */
export const WATER_POINTS_KEY = "WATER_POINTS";
export type WaterPoint = { name: string; method: string; [k: string]: unknown };

export function parseWaterPoints(value: string | null | undefined): WaterPoint[] {
  try {
    const list = value ? JSON.parse(value) : [];
    return Array.isArray(list) ? list.filter((p) => p && typeof p.name === "string" && typeof p.method === "string") : [];
  } catch { return []; }
}

export async function loadWaterPoints(): Promise<WaterPoint[]> {
  const row = await prisma.setting.findUnique({ where: { farmId_key: { farmId: currentFarmId(), key: WATER_POINTS_KEY } } });
  return parseWaterPoints(row?.value);
}
