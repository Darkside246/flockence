// What a farm produces, read from the database (Farm setup choice + planned/active flocks). The rule is in
// lib/farm-production.mjs; the sign-in check and the Performance charts both use this, so they always agree.
import { prisma } from "./prisma";
import { farmProduction, operationFromProfile } from "./farm-production.mjs";

export async function loadFarmProduction(farmId: string) {
  const [profileRow, currentFlocks] = await Promise.all([
    prisma.setting.findUnique({ where: { farmId_key: { farmId, key: "FARM_PROFILE_V1" } }, select: { value: true } }),
    prisma.batch.findMany({ where: { farmId, status: { in: ["PLANNED", "ACTIVE"] } }, select: { productionType: true, species: true } }),
  ]);
  return farmProduction(operationFromProfile(profileRow?.value), currentFlocks);
}
