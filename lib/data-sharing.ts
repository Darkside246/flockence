import { prisma } from "@/lib/prisma";
import { currentFarmId } from "@/lib/operations";
import { runAsFarm, runUnscoped } from "@/lib/farm-scope";
import { loadFlockLedger } from "@/lib/flock-ledger";
import { aggregateFigure, cleanDatasets, consentCovers, programmeRules, publicationAllowed, DATASETS, type DatasetKey, type Figure } from "@/lib/publishing-rules.mjs";

/**
 * AgriData 1c: the Data Sharing Centre (each farm's own consents) and the partner foundation (server-wide partner
 * organisations and programmes, written only by the platform admin). Nothing leaves Flockence here: there is no
 * partner sign-in yet, and a programme can only become ACTIVE when the server sets AGRIDATA_EXTERNAL_SHARING=on,
 * after the legal review and a signed agreement.
 */

// No constructor parameter properties: database tests run this file with Node's type stripping.
export class SharingError extends Error {
  status: number;
  constructor(message: string, status = 409) { super(message); this.status = status; }
}

export const externalSharingAllowed = () => /^(on|true|1)$/i.test(process.env.AGRIDATA_EXTERNAL_SHARING ?? "");
/** Where partners will sign in, once there is a partner portal (any host the owner chooses). Not used yet. */
export const partnerPortalHost = () => (process.env.PARTNER_PORTAL_HOST ?? "").trim() || null;

// ---- The farm's own view ---------------------------------------------------------------------------------------------

/** Programmes this farm may join (ACTIVE only), with the farm's current consent, its full history and who received what. */
export async function farmSharing(now = new Date()) {
  const farmId = currentFarmId();
  const [programmes, consents] = await Promise.all([
    prisma.sharingProgramme.findMany({ where: { status: "ACTIVE" }, include: { partner: { select: { name: true, kind: true } } }, orderBy: { name: "asc" } }),
    prisma.sharingConsent.findMany({ where: { farmId }, orderBy: { grantedAt: "desc" } }),
  ]);
  const agreedTo = [...new Set(consents.map((c) => c.programmeId))];
  const log = agreedTo.length ? await prisma.partnerAccessLog.findMany({ where: { programmeId: { in: agreedTo }, action: { notIn: ["PREVIEW", "STUDIO_SCOPE_REFUSED"] } }, orderBy: { at: "desc" }, take: 100 }) : [];
  const current = (programmeId: string) => consents.find((c) => c.programmeId === programmeId && !c.withdrawnAt && (!c.expiresAt || c.expiresAt > now)) ?? null;
  return {
    externalSharing: externalSharingAllowed(),
    datasets: DATASETS,
    programmes: programmes.map((p) => ({
      id: p.id, code: p.code, name: p.name, purpose: p.purpose, partner: p.partner, datasets: p.datasets, policyVersion: p.policyVersion, policyText: p.policyText,
      rules: programmeRules({ minFarms: p.minFarms, dominanceShare: Number(p.dominanceShare), publicationDelayDays: p.publicationDelayDays }),
      consent: current(p.id),
    })),
    history: consents,
    received: log,
  };
}

/** The owner agrees to share some of a programme's datasets. Any earlier consent to it is closed and kept. */
export async function grantConsent(input: { programmeId: string; datasets: unknown; expiresAt?: Date | null }, userId: string) {
  if (!externalSharingAllowed()) throw new SharingError("Data sharing is not open yet.");
  const farmId = currentFarmId();
  return prisma.$transaction(async (tx) => {
    const programme = await tx.sharingProgramme.findUnique({ where: { id: input.programmeId } });
    if (!programme || programme.status !== "ACTIVE") throw new SharingError("That programme is not open.", 404);
    const datasets = cleanDatasets(input.datasets).filter((d) => programme.datasets.includes(d));
    if (!datasets.length) throw new SharingError("Choose at least one kind of data this programme asks for.", 400);
    if (input.expiresAt && input.expiresAt.getTime() <= Date.now()) throw new SharingError("The end date must be in the future.", 400);
    const now = new Date();
    await tx.sharingConsent.updateMany({ where: { farmId, programmeId: programme.id, withdrawnAt: null }, data: { withdrawnAt: now, withdrawnByUserId: userId } });
    const consent = await tx.sharingConsent.create({ data: { farmId, programmeId: programme.id, datasets, policyVersion: programme.policyVersion, grantedByUserId: userId, grantedAt: now, expiresAt: input.expiresAt ?? null } });
    await tx.auditLog.create({ data: { farmId, userId, action: "SHARING_CONSENT", entity: "SharingConsent", entityId: consent.id, afterJson: JSON.stringify({ programme: programme.code, datasets, policyVersion: programme.policyVersion, expiresAt: input.expiresAt ?? null }) } });
    return consent;
  });
}

/** The owner stops sharing with a programme. Earlier, already published participant totals are not withdrawn. */
export async function withdrawConsent(programmeId: string, userId: string) {
  const farmId = currentFarmId();
  return prisma.$transaction(async (tx) => {
    const closed = await tx.sharingConsent.updateMany({ where: { farmId, programmeId, withdrawnAt: null }, data: { withdrawnAt: new Date(), withdrawnByUserId: userId } });
    if (closed.count) await tx.auditLog.create({ data: { farmId, userId, action: "SHARING_WITHDRAWN", entity: "SharingProgramme", entityId: programmeId } });
    return { withdrawn: closed.count };
  });
}

// ---- Platform admin: partners, programmes and the preview --------------------------------------------------------------

const KINDS = ["GOVERNMENT", "STATISTICS", "RESEARCH", "PROCESSOR", "INDUSTRY"];

export function adminOverview() {
  return runUnscoped(async () => ({
    externalSharing: externalSharingAllowed(),
    partnerPortalHost: partnerPortalHost(),
    datasets: DATASETS,
    partners: await prisma.partnerOrganisation.findMany({ orderBy: { name: "asc" } }),
    programmes: await prisma.sharingProgramme.findMany({ include: { partner: { select: { name: true } } }, orderBy: { createdAt: "desc" } }),
  }));
}

export function createPartner(input: { name: string; kind: string; contact?: string | null; agreementRef?: string | null }) {
  if (!input.name?.trim() || !KINDS.includes(input.kind)) throw new SharingError("Give the organisation's name and kind.", 400);
  return runUnscoped(() => prisma.partnerOrganisation.create({ data: { name: input.name.trim().slice(0, 160), kind: input.kind, contact: input.contact?.slice(0, 200) ?? null, agreementRef: input.agreementRef?.slice(0, 120) ?? null } }));
}

export function createProgramme(input: { code: string; name: string; partnerOrganisationId: string; purpose: string; datasets: unknown; policyVersion: string; policyText: string; minFarms?: number; dominanceShare?: number; publicationDelayDays?: number }) {
  const datasets = cleanDatasets(input.datasets);
  if (!/^[A-Z0-9-]{3,40}$/.test(input.code ?? "") || !input.name?.trim() || !input.purpose?.trim() || !datasets.length || !input.policyVersion?.trim() || !input.policyText?.trim()) {
    throw new SharingError("Give a code (capital letters, digits, dashes), a name, the purpose, the datasets and the policy.", 400);
  }
  const rules = programmeRules({ minFarms: input.minFarms, dominanceShare: input.dominanceShare, publicationDelayDays: input.publicationDelayDays });
  return runUnscoped(async () => {
    const partner = await prisma.partnerOrganisation.findUnique({ where: { id: input.partnerOrganisationId } });
    if (!partner) throw new SharingError("Partner not found.", 404);
    return prisma.sharingProgramme.create({ data: {
      code: input.code, name: input.name.trim().slice(0, 160), partnerOrganisationId: partner.id, purpose: input.purpose.trim().slice(0, 2000), datasets,
      policyVersion: input.policyVersion.trim().slice(0, 40), policyText: input.policyText.trim().slice(0, 20000), ...rules, status: "DRAFT",
    } });
  });
}

/** DRAFT → ACTIVE needs the legal gate (AGRIDATA_EXTERNAL_SHARING=on) and an ACTIVE partner with a signed agreement. */
export function setProgrammeStatus(id: string, status: "DRAFT" | "ACTIVE" | "CLOSED") {
  return runUnscoped(async () => {
    const programme = await prisma.sharingProgramme.findUnique({ where: { id }, include: { partner: true } });
    if (!programme) throw new SharingError("Programme not found.", 404);
    if (status === "ACTIVE") {
      if (!externalSharingAllowed()) throw new SharingError("Programmes cannot be opened until the legal review is done and the server sets AGRIDATA_EXTERNAL_SHARING=on.");
      if (programme.partner.status !== "ACTIVE" || !programme.partner.agreementRef) throw new SharingError("The partner needs a signed agreement (reference) and ACTIVE status first.");
    }
    return prisma.sharingProgramme.update({ where: { id }, data: { status } });
  });
}

/** The latest calendar month that may be published under the programme's delay. */
export function publishableMonth(now: Date, delayDays: number) {
  let end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0, 23, 59, 59));
  for (let i = 0; i < 24 && !publicationAllowed(end, now, delayDays).allowed; i++) end = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 0, 23, 59, 59));
  const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 1));
  return { start, end };
}

/**
 * What a programme would publish, under its rules, for the latest publishable month. scope CONSENTED uses only farms
 * whose consent covers each dataset (the only scope a partner could ever get). ALL_FARMS_INTERNAL is a dry run of the
 * rules over every farm on this server, for the platform admin only; it is logged and never leaves Flockence.
 */
export async function previewProgramme(id: string, scope: "CONSENTED" | "ALL_FARMS_INTERNAL", actor: string, now = new Date()) {
  const programme = await runUnscoped(() => prisma.sharingProgramme.findUnique({ where: { id } }));
  if (!programme) throw new SharingError("Programme not found.", 404);
  const rules = programmeRules({ minFarms: programme.minFarms, dominanceShare: Number(programme.dominanceShare), publicationDelayDays: programme.publicationDelayDays });
  const month = publishableMonth(now, rules.publicationDelayDays);
  const farms = await runUnscoped(() => prisma.farm.findMany({ select: { id: true } }));
  const figures: Figure[] = [];
  for (const dataset of programme.datasets as DatasetKey[]) {
    const metrics = METRICS[dataset] ?? [];
    for (const m of metrics) {
      const contributions: Array<{ farmId: string; value: number | null }> = [];
      for (const { id: farmId } of farms) {
        const value = await runAsFarm(farmId, async () => {
          if (scope === "CONSENTED") {
            const consents = await prisma.sharingConsent.findMany({ where: { farmId, programmeId: programme.id } });
            if (!consents.some((c) => consentCovers(c, dataset, month.end))) return undefined;
          }
          return m.value(farmId, month.start, month.end);
        }).catch(() => null);
        if (value !== undefined) contributions.push({ farmId, value });
      }
      figures.push(aggregateFigure({ metric: m.metric, unit: m.unit, periodStart: month.start.toISOString().slice(0, 10), periodEnd: month.end.toISOString().slice(0, 10), contributions, rules, now }));
    }
    await runUnscoped(() => prisma.partnerAccessLog.create({ data: { programmeId: programme.id, dataset, action: "PREVIEW", figures: figures.filter((f) => f.published).length, suppressed: figures.filter((f) => !f.published).length, actor: `${actor} (${scope})` } }));
  }
  return { programme: { id: programme.id, code: programme.code, name: programme.name }, scope, rules, period: { start: month.start.toISOString().slice(0, 10), end: month.end.toISOString().slice(0, 10) }, figures };
}

type Metric = { metric: string; unit: string; value: (farmId: string, start: Date, end: Date) => Promise<number | null> };
const sum = (rows: Array<number | null | undefined>) => rows.reduce<number>((s, v) => s + (v ?? 0), 0);

/** Per-farm monthly values, each from the farm's own ledgers. A farm with no flock that month gives no value. */
const METRICS: Partial<Record<DatasetKey, Metric[]>> = {
  FLOCK_POPULATION: [
    { metric: "chicks_placed", unit: "birds", value: async (farmId, start, end) => {
      const placed = await prisma.batch.findMany({ where: { farmId, startDate: { gte: start, lte: end }, derivedFromLineageId: null }, select: { initialChicks: true } });
      return placed.length ? sum(placed.map((b) => b.initialChicks)) : null;
    } },
    { metric: "live_birds_at_month_end", unit: "birds", value: async (farmId, start, end) => {
      const flocks = await prisma.batch.findMany({ where: { farmId, startDate: { lte: end }, OR: [{ actualSlaughter: null }, { actualSlaughter: { gte: start } }] }, select: { id: true } });
      if (!flocks.length) return null;
      return prisma.$transaction(async (tx) => { let live = 0; for (const f of flocks) { const l = await loadFlockLedger(tx, f.id, end); if (l?.balance.ok) live += l.balance.live as number; } return live; });
    } },
  ],
  MORTALITY: [{ metric: "birds_lost", unit: "birds", value: async (farmId, start, end) => {
    const flocks = await prisma.batch.count({ where: { farmId, startDate: { lte: end }, OR: [{ actualSlaughter: null }, { actualSlaughter: { gte: start } }] } });
    if (!flocks) return null;
    const r = await prisma.mortalityEvent.aggregate({ where: { batch: { farmId }, date: { gte: start, lte: end } }, _sum: { quantity: true } });
    return r._sum.quantity ?? 0; // a farm with flocks and no losses recorded a real zero
  } }],
  FEED: [{ metric: "feed_bought", unit: "kg", value: async (farmId, start, end) => {
    const rows = await prisma.feedPurchase.findMany({ where: { farmId, date: { gte: start, lte: end } }, select: { bagSizeKg: true, quantityBags: true } });
    return rows.length ? sum(rows.map((r) => Number(r.bagSizeKg) * Number(r.quantityBags))) : null;
  } }],
  SLAUGHTER: [{ metric: "birds_slaughtered", unit: "birds", value: async (farmId, start, end) => {
    const rows = await prisma.slaughterEvent.findMany({ where: { batch: { farmId }, date: { gte: start, lte: end } }, select: { slaughtered: true } });
    return rows.length ? sum(rows.map((r) => r.slaughtered)) : null;
  } }],
};
