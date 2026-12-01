import { prisma } from "@/lib/prisma";
import { DEFAULT_FARM_ID, runAsFarm, runUnscoped } from "@/lib/farm-scope";
import { farmLinkConfig, sealFarmLink } from "@/lib/oriya-farm-link";
import { farmIdForBusiness, farmLinkId, matchingFarmIds, type ResolveRequest } from "@/lib/oriya-account.mjs";

const BUSINESS_KEY = "ORIYA_BUSINESS_ID";
const MAX_FARMS = 1000;
export class FarmBindingError extends Error {}

/** Identity metadata discovery, never an authorization substitute for farm data.
 * Call only after platform signature validation or a successful server-side SSO exchange.
 * Reject duplicate historical associations rather than picking a workspace.
 */
export async function verifiedFarmBinding(businessId: string) {
  return runUnscoped(async () => {
    const rows = await prisma.setting.findMany({where: {key: BUSINESS_KEY, value: businessId}, select: {farmId: true}, take: 2});
    if (rows.length > 1) throw new FarmBindingError("AMBIGUOUS_LINK");
    return rows.length === 1 ? {businessId, farmId: rows[0].farmId} : null;
  });
}

/** Credential discovery is limited to authenticated platform setup, not ordinary sessions.
 * Read only candidate IDs globally; each credential is decrypted inside its own farm scope.
 */
async function candidates() {
  const ids = await runUnscoped(() => prisma.setting.findMany({where: {key: "ORIYA_LINK"}, select: {farmId: true}, take: MAX_FARMS + 1}));
  if (ids.length > MAX_FARMS) throw new FarmBindingError("LINK_REVIEW_REQUIRED");
  const farms = [...new Set([DEFAULT_FARM_ID, ...ids.map(r => r.farmId)])];
  const result: Array<{farmId: string; keyId: string; secret: string}> = [];
  for (const farmId of farms) {
    const config = await runAsFarm(farmId, () => farmLinkConfig());
    if (config) result.push({farmId, keyId: config.keyId, secret: config.secret});
  }
  return result;
}

const result = (businessId: string, farmId: string) => ({businessId, farmId, farmLinkId: farmLinkId(businessId)});

/** All trusted association writes share one transaction lock. It protects both directions
 * of the one-business/one-farm relation, including simultaneous different-business claims.
 * No customer route may write ORIYA_BUSINESS_ID (settings uses a strict public allowlist).
 */
export async function resolveFarm(ask: ResolveRequest) {
  const matches = ask.proof ? matchingFarmIds(ask, await candidates()) : [];
  if (matches.length > 1) throw new FarmBindingError("AMBIGUOUS_LINK");
  return runUnscoped(() => prisma.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(178421, 91001)`;
    const rows = await tx.setting.findMany({where: {key: BUSINESS_KEY, value: ask.businessId}, select: {farmId: true}, take: 2});
    if (rows.length > 1) throw new FarmBindingError("AMBIGUOUS_LINK");
    if (rows.length === 1) {
      if (matches.length && matches[0] !== rows[0].farmId) throw new FarmBindingError("LINK_CONFLICT");
      return result(ask.businessId, rows[0].farmId);
    }
    if (!ask.proof) return null;
    if (matches.length !== 1) throw new FarmBindingError("EXISTING_LINK_NOT_FOUND");
    const farmId = matches[0];
    const farm = await tx.farm.findUnique({where: {id: farmId}, select: {id: true}});
    if (!farm) throw new FarmBindingError("EXISTING_LINK_NOT_FOUND");
    const bound = await tx.setting.findUnique({where: {farmId_key: {farmId, key: BUSINESS_KEY}}});
    if (bound && bound.value !== ask.businessId) throw new FarmBindingError("LINK_CONFLICT");
    await tx.setting.upsert({where: {farmId_key: {farmId, key: BUSINESS_KEY}}, create: {farmId, key: BUSINESS_KEY, value: ask.businessId}, update: {}});
    return result(ask.businessId, farmId);
  }, {timeout: 10000}));
}

export async function provisionFarm(ask: {businessId: string; farmName: string; link: {keyId: string; secret: string}}) {
  return runUnscoped(() => prisma.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(178421, 91001)`;
    const rows = await tx.setting.findMany({where: {key: BUSINESS_KEY, value: ask.businessId}, select: {farmId: true}, take: 2});
    if (rows.length > 1) throw new FarmBindingError("AMBIGUOUS_LINK");
    // Replays and lost-response retries do not rename a farm or rotate credentials.
    if (rows.length === 1) return result(ask.businessId, rows[0].farmId);
    const farmId = farmIdForBusiness(ask.businessId);
    // Never adopt an existing physical workspace by its name or derived ID alone.
    if (await tx.farm.findUnique({where: {id: farmId}, select: {id: true}})) throw new FarmBindingError("LINK_REVIEW_REQUIRED");
    const sealed = sealFarmLink(farmId, ask.link);
    if (!sealed) throw new FarmBindingError("NOT_SET_UP");
    await tx.farm.create({data: {id: farmId, name: ask.farmName, currency: "BBD"}});
    await tx.setting.createMany({data: [
      {farmId, key: BUSINESS_KEY, value: ask.businessId},
      {farmId, key: "ORIYA_LINK", value: sealed},
    ]});
    return result(ask.businessId, farmId);
  }, {timeout: 10000}));
}
