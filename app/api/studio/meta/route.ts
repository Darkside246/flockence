import { studioAccess, studioAiAvailable, studioJson } from "@/lib/studio";
import { DIMENSIONS, GRAINS, MEASURES, METHODOLOGY_VERSION, periodPreset } from "@/lib/studio-rules.mjs";
import { DEFAULT_RULES } from "@/lib/publishing-rules.mjs";
import { DATASETS } from "@/lib/catalogue.mjs";
import { prisma } from "@/lib/prisma";
import { runUnscoped } from "@/lib/farm-scope";

export const runtime = "nodejs";

/** What the Studio may offer this user: measures, breakdowns, periods, scopes and whether AI help is on. */
export async function GET(request: Request) {
  const access = await studioAccess(request);
  if (access.response) return access.response;
  const a = access.access;
  const programmes = await runUnscoped(() => prisma.sharingProgramme.findMany({ where: { status: { not: "CLOSED" }, ...(a.partner ? { partnerOrganisationId: a.partner.id, status: "ACTIVE" } : {}) }, select: { id: true, name: true, status: true, datasets: true }, orderBy: { name: "asc" } }));
  const allScopes = [{ id: "INTERNAL", name: "All farms (steward dry run)" }, ...programmes.map((p) => ({ id: `PROGRAMME:${p.id}`, name: p.name, status: p.status, datasets: p.datasets })), { id: "DEMO", name: "Demo data (invented)" }];
  const scopes = a.scopes === "ALL" ? allScopes : allScopes.filter((s) => (a.scopes as string[]).includes(s.id));
  // Who a dashboard may be shared with: any organisation for a steward, one's own organisation for a partner analyst.
  const shareTargets = a.kind === "STEWARD"
    ? await runUnscoped(() => prisma.partnerOrganisation.findMany({ where: { status: { not: "SUSPENDED" } }, select: { id: true, name: true }, orderBy: { name: "asc" } }))
    : a.role === "ANALYST" && a.partner ? [a.partner] : [];
  const now = new Date();
  return studioJson({
    user: { name: access.user.name, role: a.kind === "STEWARD" ? "Data steward" : `${a.role === "VIEWER" ? "Viewer" : "Analyst"} · ${a.partner?.name}` },
    access: { kind: a.kind, role: a.role, partner: a.partner, partnerAccount: access.user.id.startsWith("partner:") },
    shareTargets,
    measures: MEASURES, dimensions: DIMENSIONS, grains: GRAINS,
    presets: Object.fromEntries(["published_12m", "published_24m", "last_12m", "ytd", "previous_year", "last_90d"].map((p) => [p, periodPreset(p, now)])),
    scopes,
    catalogue: DATASETS.map((d) => ({ id: d.id, name: d.name, grain: d.grain, unit: d.unit, source: d.source, frequency: d.frequency, quality: d.quality, limitations: d.limitations, allowedUse: d.allowedUse })),
    ai: { available: studioAiAvailable() }, methodologyVersion: METHODOLOGY_VERSION, rules: DEFAULT_RULES,
  });
}
