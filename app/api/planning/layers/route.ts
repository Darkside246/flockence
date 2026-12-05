import { NextResponse } from "next/server";
import { currentUserOrResponse, currentUserOrRoleResponse } from "@/lib/current-user";
import { runAsFarm } from "@/lib/farm-scope";
import { prisma } from "@/lib/prisma";
import { invalidLayerPlanningFields, layerPlan, layerPlanningSettings } from "@/lib/layer-planning.mjs";

// Layer flock planning (owner, 4 Dec 2026). Read-only for anyone on the farm; the planning ages are the farm's own
// settings, changed by the owner or a supervisor. Nothing here creates or changes a flock or a record.
const KEY = "LAYER_PLANNING_V1";
const WEEKS = 12;
const headers = { "Cache-Control": "private, no-store" };

const readSettings = (value?: string | null) => { try { return layerPlanningSettings(JSON.parse(value ?? "null")); } catch { return layerPlanningSettings(null); } };

export async function GET(request: Request) {
  const access = await currentUserOrResponse(request);
  if (access.response) return access.response;
  const farmId = access.user.farmId;
  const today = new Date();
  const since = new Date(today.getTime() - WEEKS * 7 * 86_400_000);
  return runAsFarm(farmId, async () => {
    const [row, batches] = await Promise.all([
      prisma.setting.findUnique({ where: { farmId_key: { farmId, key: KEY } }, select: { value: true } }),
      prisma.batch.findMany({
        where: { farmId, status: { in: ["PLANNED", "ACTIVE"] }, OR: [{ productionType: "LAYER" }, { productionType: null, species: { contains: "LAYER", mode: "insensitive" } }] },
        select: { id: true, name: true, hatchDate: true, startDate: true, placementNotes: true, lifecycleDateSource: true, layerStage: true,
          eggCollections: { where: { date: { gt: since } }, select: { date: true, totalEggs: true, liveHens: true }, orderBy: { date: "asc" } } },
        orderBy: { startDate: "asc" },
      }),
    ]);
    const settings = readSettings(row?.value);
    const flocks = batches.map(({ eggCollections, ...batch }) => layerPlan({ batch, collections: eggCollections, today, settings }));
    return NextResponse.json({ settings, flocks, today: today.toISOString().slice(0, 10) }, { headers });
  });
}

export async function PUT(request: Request) {
  const access = await currentUserOrRoleResponse(request, ["OWNER", "MANAGER"]);
  if (access.response) return access.response;
  const body = await request.json().catch(() => null);
  const bad = invalidLayerPlanningFields(body ?? {});
  if (bad.length) return NextResponse.json({ error: "Check the planning ages: end of lay 40–160 weeks, point of lay 14–26 weeks (before end of lay), ordering lead time 0–26 weeks.", fields: bad }, { status: 400, headers });
  const settings = layerPlanningSettings(body);
  const farmId = access.user.farmId;
  await runAsFarm(farmId, () => prisma.setting.upsert({ where: { farmId_key: { farmId, key: KEY } }, create: { farmId, key: KEY, value: JSON.stringify(settings) }, update: { value: JSON.stringify(settings) } }));
  return NextResponse.json({ settings }, { headers });
}
