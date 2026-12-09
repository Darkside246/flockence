import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { currentFarmId } from "@/lib/operations";
import { FARM_TIME_ZONE } from "@/lib/poultry-metrics.mjs";
import { EGG_DEFAULTS, eggMessage, nextEggWatch, type EggWatch, type EggWatchState } from "@/lib/egg-watch-rules.mjs";
import { emailFarmAlert, logAlert } from "@/lib/vision-alerts";

/**
 * Egg watch (owner, 9 Dec 2026): after an automatic check of a camera with "Watch for eggs" on, decide with
 * lib/egg-watch-rules.mjs whether to tell the farm that eggs are waiting, and keep each camera's state in its own
 * Setting row (per farm, never shared). Messages go by email to owners and managers with "Farm alerts" ticked and to
 * the Farm Vision alert log. Never throws into the round.
 */
const keyFor = (camera: string) => `EGG_WATCH_V1:${createHash("sha256").update(`camera:${camera}`).digest("hex").slice(0, 24)}`;

export async function recordEggs(camera: string, penName: string | null, count: number, at: Date, settings: EggWatch = EGG_DEFAULTS, cracked: number | null = null) {
  try {
    const farmId = currentFarmId(), key = keyFor(camera);
    const row = await prisma.setting.findUnique({ where: { farmId_key: { farmId, key } }, select: { value: true } });
    let before: EggWatchState | null = null;
    try { before = row ? JSON.parse(row.value) as EggWatchState : null; } catch { before = null; }
    const firstSeen = before?.alertedAt ?? null;
    const next = nextEggWatch(before, { count, at: at.getTime() }, settings);
    const value = JSON.stringify(next.state);
    await prisma.setting.upsert({ where: { farmId_key: { farmId, key } }, create: { farmId, key, value }, update: { value } });
    if (!next.send) return { send: null, pickedUp: next.pickedUp };
    const clock = (ms: number) => new Intl.DateTimeFormat("en-GB", { timeZone: FARM_TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(ms));
    const text = eggMessage(next.send, { count, penName, cameraName: camera, cracked, sinceLabel: next.send === "REMINDER" && firstSeen ? clock(firstSeen) : null });
    const emailed = await emailFarmAlert(next.send === "REMINDER" ? "Eggs still waiting" : "Eggs to pick up", text,
      `flockence-eggs-${farmId}-${key.slice(-12)}-${next.send}-${at.getTime()}`).catch(() => 0);
    await logAlert({ at: at.toISOString(), held: false, emailed, findings: [{
      id: `eggs-${key.slice(-12)}`, title: text, severity: "LOW", reason: next.send === "REMINDER" ? "STILL_THERE" : "NEW", place: penName ?? camera,
    }] }).catch(() => undefined);
    return { send: next.send, pickedUp: false, emailed };
  } catch (error) {
    console.error("[egg-watch] Not recorded", error instanceof Error ? error.name : "UnknownError");
    return null;
  }
}
