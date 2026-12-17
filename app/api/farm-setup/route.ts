import { SETTINGS_ROLES } from "@/lib/farm-roles";
import { preferencesFromSetup } from "@/lib/onboarding-autofill.mjs";
import { NextResponse } from "next/server";
import { currentUserOrRoleResponse } from "@/lib/current-user";
import { runAsFarm } from "@/lib/farm-scope";
import { prisma } from "@/lib/prisma";
import { farmSetupSchema, metres } from "@/lib/farm-setup";

import { createSetupFlocks, invalidSetupPen, setupPenChoices } from "@/lib/farm-setup-flocks";

const PROFILE = "FARM_PROFILE_V1";
const DRAFT = "FARM_SETUP_DRAFT_V1";
const headers = { "Cache-Control": "private, no-store" };

function parseProfile(value?: string) {
  if (!value) return null;
  try {
    const result = farmSetupSchema.safeParse(JSON.parse(value));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const access = await currentUserOrRoleResponse(request, ["OWNER", "MANAGER"]);
  if (access.response) return access.response;
  const farmId = access.user.farmId;
  const penPrefix = "PEN::" + access.user.id + "::";
  return runAsFarm(farmId, async () => {
    const [farm, settings, penSettings] = await Promise.all([
      prisma.farm.findUniqueOrThrow({ where: { id: farmId }, select: { name: true } }),
      prisma.setting.findMany({ where: { key: { in: [PROFILE, DRAFT] } } }),
      prisma.setting.findMany({ where: { key: { startsWith: penPrefix } }, select: { key: true, value: true } }),
    ]);
    const profile = parseProfile(settings.find((row) => row.key === PROFILE)?.value);
    const draft = parseProfile(settings.find((row) => row.key === DRAFT)?.value);
    return NextResponse.json({
      profile: { name: farm.name, operation: profile?.operation ?? "", country: profile?.country ?? "Barbados",
        parish: profile?.parish ?? "", community: profile?.community ?? "", unit: profile?.unit ?? "ft", pens: [], flocks: [],
        role: profile?.role ?? "", purpose: profile?.purpose ?? "", animals: profile?.animals ?? [],
        water: profile?.water ?? { sources: [], tankLitres: null, treatment: "" }, power: profile?.power ?? { sources: [], backup: "" },
        services: profile?.services ?? { vet: "", buyers: [] } },
      existingPens: setupPenChoices(penSettings, penPrefix),
      draft,
    }, { headers });
  });
}

export async function PUT(request: Request) {
  const access = await currentUserOrRoleResponse(request, SETTINGS_ROLES);
  if (access.response) return access.response;
  const input = await request.json().catch(() => null);
  const parsed = farmSetupSchema.safeParse(input?.profile);
  const mode = input?.mode;
  if (!parsed.success || (mode !== "draft" && mode !== "finish")) {
    return NextResponse.json({ error: !parsed.success ? parsed.error.issues[0]?.message ?? "Check the setup details." : "Invalid save option." }, { status: 400, headers });
  }

  const profile = parsed.data;
  if (mode === "finish" && (profile.name.length < 2 || !profile.operation)) {
    return NextResponse.json({ error: "Enter a farm name and choose the animals you keep." }, { status: 400, headers });
  }

  const farmId = access.user.farmId;
  try {
    await runAsFarm(farmId, () => prisma.$transaction(async (tx) => {
      // The farm row serializes draft and completion requests from different tabs.
      await tx.$queryRaw`SELECT id FROM "Farm" WHERE id = ${farmId} FOR UPDATE`;
      const key = mode === "finish" ? PROFILE : DRAFT;
      const { pens, flocks, ...farmProfile } = profile;
      const value = JSON.stringify(mode === "finish" ? farmProfile : profile);
      await tx.setting.upsert({ where: { farmId_key: { farmId, key } }, create: { farmId, key, value }, update: { value } });
      if (mode === "finish") {
        const prefix = "PEN::" + access.user.id + "::";
        for (const pen of pens) {
          const penKey = prefix + pen.id;
          const existing = await tx.setting.findUnique({ where: { farmId_key: { farmId, key: penKey } } });
          if (existing) continue;
          const value = JSON.stringify({ name: pen.name, housingMode: pen.housingMode,
            lengthM: metres(pen.length, pen.unit), widthM: metres(pen.width, pen.unit),
            status: pen.status, active: pen.status === "ACTIVE" || pen.status === "EMPTY",
            capacity: pen.capacity, occupants: pen.occupants, notes: pen.notes, orientation: "",
            feederPans: 0, feederPanDiameterCm: 0, chainFeederMeters: 0, nipples: 0, bellDrinkers: 0,
            fans: 0, fanCapacityM3H: 0, heatSources: 0, waterTankLitres: 0 });
          await tx.setting.createMany({ data: [
            { farmId, key: penKey, value },
            { farmId, key: prefix + "name::" + pen.name.toLowerCase(), value: pen.id },
          ] });
        }
        await createSetupFlocks(tx, farmId, access.user.id, flocks);
        await tx.farm.update({ where: { id: farmId }, data: { name: profile.name } });
        // Fill the farm's empty settings from the answers (weather pin from the parish, usual breed); never overwrite.
        const prefRows = await tx.setting.findMany({ where: { farmId, key: { in: ["weather_latitude", "weather_longitude", "weather_location_name", "default_breed"] } }, select: { key: true, value: true } });
        for (const { key: prefKey, value: prefValue } of preferencesFromSetup(profile, Object.fromEntries(prefRows.map((row) => [row.key, row.value])))) {
          await tx.setting.upsert({ where: { farmId_key: { farmId, key: prefKey } }, create: { farmId, key: prefKey, value: prefValue }, update: { value: prefValue } });
        }
        await tx.setting.deleteMany({ where: { key: DRAFT } });
      }
    }));
  } catch (error) {
    if (error instanceof Error && error.message === invalidSetupPen) {
      return NextResponse.json({ error: "A selected pen is no longer available. Choose another pen or leave it unassigned." }, { status: 409, headers });
    }
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "A pen with that name already exists. Rename it or remove it from this setup." }, { status: 409, headers });
    }
    return NextResponse.json({ error: "Could not save farm setup. Please try again." }, { status: 500, headers });
  }
  return NextResponse.json({ saved: true }, { headers });
}
