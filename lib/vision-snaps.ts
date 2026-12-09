import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { currentFarmId } from "@/lib/farm-scope";
import { addSnap, snapNote, type Snap } from "@/lib/vision-snap-rules.mjs";

/**
 * Each camera's last 10 snaps (the bird counter's boxes, never pictures), stored per farm in a setting row and never
 * shared between farms. The setting key holds a hash of the camera name, not the name.
 */
const keyFor = (camera: string) => `VISION_SNAPS_V1:${createHash("sha256").update(`camera:${camera}`).digest("hex").slice(0, 24)}`;

/** Adds this check's boxes to the camera's snaps and returns what the vision check should be told ("" for nothing). */
export async function recordSnap(camera: string, at: Date, boxes: number[][], count: number): Promise<string> {
  const farmId = currentFarmId();
  const key = keyFor(camera);
  const row = await prisma.setting.findUnique({ where: { farmId_key: { farmId, key } }, select: { value: true } });
  let earlier: Snap[] = [];
  try { earlier = row ? (JSON.parse(row.value) as Snap[]) : []; } catch { earlier = []; }
  const history = addSnap(earlier, { at, boxes, count });
  const value = JSON.stringify(history);
  await prisma.setting.upsert({ where: { farmId_key: { farmId, key } }, create: { farmId, key, value }, update: { value } });
  return snapNote(history);
}
