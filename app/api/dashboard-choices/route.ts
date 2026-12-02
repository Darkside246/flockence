import { NextResponse } from "next/server";
import { SETTINGS_ROLES } from "@/lib/farm-roles";
import { prisma } from "@/lib/prisma";
import { ensureFarm, currentFarmId } from "@/lib/operations";
import { authError, requireCurrentUser, currentUserOrRoleResponse } from "@/lib/current-user";
import { isTrustedAppOrigin } from "@/lib/request-origin";
import { DASHBOARD_SECTION_IDS } from "@/lib/dashboard-sections";
import { CAMERAS_KEY, SECTIONS_KEY, checkChoices, readList, validCameraName } from "@/lib/dashboard-choices.mjs";

const headers = { "Cache-Control": "private, no-store" };

async function current(farmId: string) {
  const rows = await prisma.setting.findMany({ where: { farmId, key: { in: [SECTIONS_KEY, CAMERAS_KEY] } }, select: { key: true, value: true } });
  const raw = (key: string) => rows.find((r) => r.key === key)?.value;
  return {
    hiddenSections: readList(raw(SECTIONS_KEY), (id) => typeof id === "string" && DASHBOARD_SECTION_IDS.has(id)),
    hiddenCameras: readList(raw(CAMERAS_KEY), validCameraName),
  };
}

/** The farm's dashboard choices: hidden sections and cameras left off the dashboard. Any farm member may read them. */
export async function GET(request: Request) {
  try {
    const user = await requireCurrentUser(request);
    return NextResponse.json(await current(user.farmId), { headers });
  } catch (error) {
    return authError(error) ?? NextResponse.json({ error: "Unable to load the dashboard choices." }, { status: 500, headers });
  }
}

/** Owner only. Saves either list (or both); the other is left as it was. */
export async function PUT(request: Request) {
  const access = await currentUserOrRoleResponse(request, SETTINGS_ROLES);
  if (access.response) return access.response;
  if (!isTrustedAppOrigin(request)) return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403, headers });
  const checked = checkChoices(await request.json().catch(() => null), DASHBOARD_SECTION_IDS);
  if (checked.error !== undefined) return NextResponse.json({ error: checked.error }, { status: 400, headers });
  try {
    await ensureFarm();
    const farmId = currentFarmId();
    const writes: [string, string[] | undefined][] = [[SECTIONS_KEY, checked.choices.hiddenSections], [CAMERAS_KEY, checked.choices.hiddenCameras]];
    for (const [key, list] of writes) {
      if (!list) continue;
      const value = JSON.stringify(list);
      await prisma.setting.upsert({ where: { farmId_key: { farmId, key } }, update: { value }, create: { farmId, key, value } });
    }
    return NextResponse.json(await current(farmId), { headers });
  } catch {
    return NextResponse.json({ error: "Could not save the dashboard choices." }, { status: 503, headers });
  }
}
