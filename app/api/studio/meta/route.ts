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
  const programmes = await runUnscoped(() => prisma.sharingProgramme.findMany({ where: { status: { not: "CLOSED" } }, select: { id: true, name: true, status: true, datasets: true }, orderBy: { name: "asc" } }));
  const now = new Date();
  return studioJson({
    user: { name: access.user.name, role: "Data steward" },
    measures: MEASURES, dimensions: DIMENSIONS, grains: GRAINS,
    presets: Object.fromEntries(["published_12m", "published_24m", "last_12m", "ytd", "previous_year", "last_90d"].map((p) => [p, periodPreset(p, now)])),
    scopes: [{ id: "INTERNAL", name: "All farms (steward dry run)" }, ...programmes.map((p) => ({ id: `PROGRAMME:${p.id}`, name: p.name, status: p.status, datasets: p.datasets })), { id: "DEMO", name: "Demo data (invented)" }],
    catalogue: DATASETS.map((d) => ({ id: d.id, name: d.name, grain: d.grain, unit: d.unit, source: d.source, frequency: d.frequency, quality: d.quality, limitations: d.limitations, allowedUse: d.allowedUse })),
    ai: { available: studioAiAvailable() }, methodologyVersion: METHODOLOGY_VERSION, rules: DEFAULT_RULES,
  });
}
