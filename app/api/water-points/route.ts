import { NextResponse } from "next/server";
import { currentUserOrResponse, currentUserOrRoleResponse } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { currentFarmId, ensureFarm } from "@/lib/operations";
import { checkWaterPoint, drawdownRate } from "@/lib/water-measure.mjs";
import { loadWaterPoints, parseWaterPoints, WATER_POINTS_KEY, type WaterPoint } from "@/lib/water-points";

export const runtime = "nodejs";

/**
 * The farm's water points: each meter, tank, set of founts or bucket round, and how it is read (lib/water-measure.mjs).
 * Kept in the farm's settings (one JSON list), so no database change is needed. A reading names its water point and
 * gives what the worker read; /api/water-readings turns it into litres.
 */
const KEY = WATER_POINTS_KEY;
const MAX_POINTS = 40;
type Point = WaterPoint;

export async function GET(request: Request) {
  const session = await currentUserOrResponse(request);
  if (session.response) return session.response;
  await ensureFarm();
  return NextResponse.json({ points: await loadWaterPoints() });
}

/**
 * Add or change a water point (by name), remove one ({ name, remove: true }), or work out a timed drawdown test on a
 * tank ({ name, drawdown: { startDepthCm, endDepthCm, minutes } }): a rate for that window, shown and not stored.
 */
export async function POST(request: Request) {
  const session = await currentUserOrRoleResponse(request, ["OWNER", "MANAGER"]);
  if (session.response) return session.response;
  await ensureFarm();
  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return NextResponse.json({ error: "Send the water point." }, { status: 400 }); }
  const name = typeof input.name === "string" ? input.name.trim().slice(0, 80) : "";
  if (!name) return NextResponse.json({ error: "Name the water point." }, { status: 400 });

  if (input.drawdown && typeof input.drawdown === "object") {
    const point = (await loadWaterPoints()).find((p) => p.name.toLowerCase() === name.toLowerCase());
    if (!point?.shape) return NextResponse.json({ error: "Set this tank's shape and size first." }, { status: 400 });
    const result = drawdownRate(point.shape, input.drawdown as { startDepthCm: unknown; endDepthCm: unknown; minutes: unknown });
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  }

  const farmId = currentFarmId();
  const result = await prisma.$transaction(async (tx) => {
    // One writer at a time for the farm's list, so two people adding points at once do not lose one.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"water-points:" + farmId}, 0))::text`;
    const row = await tx.setting.findUnique({ where: { farmId_key: { farmId, key: KEY } } });
    const list = parseWaterPoints(row?.value);
    const others = list.filter((p) => p.name.toLowerCase() !== name.toLowerCase());
    let next: Point[];
    if (input.remove === true) next = others;
    else {
      const checked = checkWaterPoint({ ...input, name });
      if (!checked.ok) return { error: checked.error };
      if (others.length >= MAX_POINTS) return { error: `A farm can have up to ${MAX_POINTS} water points.` };
      if (Array.isArray(checked.point.batchIds) && checked.point.batchIds.length) {
        const found = await tx.batch.count({ where: { farmId, id: { in: checked.point.batchIds as string[] } } });
        if (found !== (checked.point.batchIds as string[]).length) return { error: "One of the flocks was not found on this farm." };
      }
      next = [...others, checked.point as Point].sort((a, b) => a.name.localeCompare(b.name));
    }
    const value = JSON.stringify(next);
    await tx.setting.upsert({ where: { farmId_key: { farmId, key: KEY } }, create: { farmId, key: KEY, value }, update: { value } });
    await tx.auditLog.create({ data: { farmId, userId: session.user!.id, action: input.remove === true ? "WATER_POINT_REMOVED" : "WATER_POINT_SAVED", entity: "Setting", entityId: KEY, beforeJson: row?.value ?? null, afterJson: value } });
    return { points: next };
  });
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json(result);
}
