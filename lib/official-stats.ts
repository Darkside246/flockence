import { prisma } from "@/lib/prisma";
import { runUnscoped } from "@/lib/farm-scope";
import { checkImportMeta, checkOfficialCsv } from "@/lib/official-stats-rules.mjs";

/**
 * Official statistics (public, server-wide) and partner memberships for the AgriData Studio. Imports are all-or-nothing
 * and keep their source, licence and who imported them; deleting an import removes its figures.
 */
const day = (iso: string) => new Date(iso + "T00:00:00Z");
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

export async function importOfficial(actor: string, metaInput: unknown, csv: string, fileName: string | null) {
  const meta = checkImportMeta(metaInput);
  if (meta.error || !meta.meta) return { error: meta.error ?? "Check the import details." };
  const checked = checkOfficialCsv(csv);
  if (checked.errors.length) return { error: "The file has problems; nothing was imported.", problems: checked.errors };
  if (!checked.rows.length) return { error: "The file has no figures." };
  const m = meta.meta;
  const created = await runUnscoped(() => prisma.$transaction(async (tx) => {
    const batch = await tx.officialImport.create({ data: { source: m.source, dataset: m.dataset, title: m.title, licence: m.licence, sourceUrl: m.sourceUrl, notes: m.notes, fileName: fileName?.slice(0, 200) ?? null, rowCount: checked.rows.length, importedBy: actor.slice(0, 200) } });
    for (let i = 0; i < checked.rows.length; i += 2000) {
      await tx.officialObservation.createMany({ data: checked.rows.slice(i, i + 2000).map((r) => ({
        importId: batch.id, source: m.source, dataset: m.dataset, seriesCode: r.seriesCode, seriesLabel: r.seriesLabel, measure: r.measure, unit: r.unit,
        refArea: r.refArea, partnerArea: r.partnerArea, freq: r.freq, timePeriod: r.timePeriod, periodStart: day(r.periodStart), periodEnd: day(r.periodEnd),
        value: r.value, obsStatus: r.obsStatus, note: r.note,
      })) });
    }
    return batch;
  }, { timeout: 60_000 }));
  return { import: { id: created.id, rows: checked.rows.length }, summary: checked.summary };
}

export async function listOfficial() {
  return runUnscoped(async () => {
    const [imports, series] = await Promise.all([
      prisma.officialImport.findMany({ orderBy: { importedAt: "desc" }, take: 100, select: { id: true, source: true, dataset: true, title: true, licence: true, sourceUrl: true, fileName: true, rowCount: true, importedBy: true, importedAt: true } }),
      prisma.officialObservation.groupBy({ by: ["source", "dataset", "seriesCode", "seriesLabel", "measure", "unit"], _count: { _all: true }, _min: { periodStart: true }, _max: { periodEnd: true }, orderBy: [{ dataset: "asc" }, { seriesCode: "asc" }], take: 500 }),
    ]);
    return {
      imports,
      series: series.map((s) => ({ source: s.source, dataset: s.dataset, seriesCode: s.seriesCode, seriesLabel: s.seriesLabel, measure: s.measure, unit: s.unit, figures: s._count._all, from: s._min.periodStart ? isoDay(s._min.periodStart) : null, to: s._max.periodEnd ? isoDay(s._max.periodEnd) : null })),
    };
  });
}

/** One series' figures, with the licence notices of the imports they came from. */
export async function officialSeries(q: { dataset: string; seriesCode: string; measure: string; refArea?: string }) {
  return runUnscoped(async () => {
    const rows = await prisma.officialObservation.findMany({
      where: { dataset: q.dataset, seriesCode: q.seriesCode, measure: q.measure, refArea: q.refArea ?? "BB" },
      orderBy: { periodStart: "asc" }, take: 5000,
      select: { timePeriod: true, periodStart: true, periodEnd: true, freq: true, value: true, obsStatus: true, partnerArea: true, seriesLabel: true, unit: true, source: true, note: true, importId: true },
    });
    const importIds = [...new Set(rows.map((r) => r.importId))];
    const imports = importIds.length ? await prisma.officialImport.findMany({ where: { id: { in: importIds } }, select: { id: true, title: true, licence: true, sourceUrl: true, importedAt: true } }) : [];
    return {
      observations: rows.map((r) => ({ timePeriod: r.timePeriod, periodStart: isoDay(r.periodStart), periodEnd: isoDay(r.periodEnd), freq: r.freq, value: r.value == null ? null : Number(r.value), obsStatus: r.obsStatus, partnerArea: r.partnerArea, note: r.note })),
      seriesLabel: rows[0]?.seriesLabel ?? q.seriesCode, unit: rows[0]?.unit ?? "", source: rows[0]?.source ?? "",
      provenance: imports.map((i) => ({ title: i.title, licence: i.licence, sourceUrl: i.sourceUrl, importedAt: i.importedAt.toISOString() })),
    };
  });
}

export async function deleteOfficialImport(id: string) {
  return runUnscoped(async () => ({ deleted: (await prisma.officialImport.deleteMany({ where: { id } })).count }));
}

// ---------------------------------------------------------------------------------------------------------------
// Partner members (Studio partner sign-in)
// ---------------------------------------------------------------------------------------------------------------
export async function listPartnerAccess() {
  return runUnscoped(async () => {
    const partners = await prisma.partnerOrganisation.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, kind: true, status: true, members: { orderBy: { createdAt: "desc" }, select: { id: true, userId: true, role: true, createdAt: true, revokedAt: true, addedBy: true } }, programmes: { select: { id: true, name: true, status: true } } } });
    const userIds = [...new Set(partners.flatMap((p) => p.members.map((m) => m.userId)))];
    const users = userIds.length ? await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, email: true } }) : [];
    const byId = new Map(users.map((u) => [u.id, u]));
    return partners.map((p) => ({ ...p, members: p.members.map((m) => ({ ...m, name: byId.get(m.userId)?.name ?? "Unknown account", email: byId.get(m.userId)?.email ?? "" })) }));
  });
}

/** Links an existing Flockence account (by email) to a partner organisation. One active membership per account. */
export async function addPartnerMember(actor: string, input: { partnerOrganisationId?: unknown; email?: unknown; role?: unknown }) {
  const partnerId = typeof input.partnerOrganisationId === "string" ? input.partnerOrganisationId : "";
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const role = input.role === "VIEWER" ? "VIEWER" : "ANALYST";
  if (!partnerId || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Choose a partner and enter the person's Flockence account email." };
  return runUnscoped(async () => {
    const partner = await prisma.partnerOrganisation.findUnique({ where: { id: partnerId }, select: { id: true } });
    if (!partner) return { error: "Unknown partner organisation." };
    const user = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, select: { id: true } });
    if (!user) return { error: "No Flockence account uses that email. Ask the person to create an account first." };
    const existing = await prisma.partnerMember.findFirst({ where: { userId: user.id, revokedAt: null }, select: { partnerOrganisationId: true } });
    if (existing) return { error: existing.partnerOrganisationId === partnerId ? "That person already has access for this partner." : "That person already has access for another partner. Revoke it first." };
    const member = await prisma.partnerMember.create({ data: { partnerOrganisationId: partnerId, userId: user.id, role, addedBy: actor.slice(0, 200) } });
    return { member: { id: member.id, role } };
  });
}

export async function revokePartnerMember(actor: string, id: string) {
  return runUnscoped(async () => ({ revoked: (await prisma.partnerMember.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: new Date(), revokedBy: actor.slice(0, 200) } })).count }));
}
