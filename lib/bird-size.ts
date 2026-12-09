import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { currentFarmId } from "@/lib/operations";
import { FARM_TIME_ZONE } from "@/lib/poultry-metrics.mjs";
import { addCheck, type SizeHistory } from "@/lib/bird-size-rules.mjs";

/**
 * Bird size from the camera, phase 1 (owner, 9 Dec 2026): after a live check with the bird counter, add the day's box
 * sizes (lib/bird-size-rules.mjs) to the camera's own Setting row, per farm and never shared. Numbers only, never
 * pictures; nothing is shown yet. The key holds a hash of the camera name. Never throws into the check.
 */
const keyFor = (camera: string) => `BIRD_SIZE_V1:${createHash("sha256").update(`camera:${camera}`).digest("hex").slice(0, 24)}`;

function farmDayHour(at: Date) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: FARM_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
    .formatToParts(at).map((p) => [p.type, p.value]));
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

export async function recordBirdSizes(camera: string, at: Date, boxes: number[][]) {
  try {
    const { day, hour } = farmDayHour(at);
    const farmId = currentFarmId();
    const key = keyFor(camera);
    const row = await prisma.setting.findUnique({ where: { farmId_key: { farmId, key } }, select: { value: true } });
    let earlier: SizeHistory | null = null;
    try { earlier = row ? (JSON.parse(row.value) as SizeHistory) : null; } catch { earlier = null; }
    const next = addCheck(earlier, { day, hour, boxes });
    const value = JSON.stringify(next);
    if (row && row.value === value) return;
    await prisma.setting.upsert({ where: { farmId_key: { farmId, key } }, create: { farmId, key, value }, update: { value } });
  } catch {
    // Collecting sizes must never stop a check.
  }
}
