import { studioAccess, studioJson } from "@/lib/studio";
import { deleteOfficialImport, importOfficial, listOfficial } from "@/lib/official-stats";

export const runtime = "nodejs";

/** Official statistics: the imports and the series they hold (public figures, any Studio user may read them). */
export async function GET(request: Request) {
  const access = await studioAccess(request);
  if (access.response) return access.response;
  return studioJson(await listOfficial());
}

/** Imports a checked CSV (all or nothing). Stewards only. */
export async function POST(request: Request) {
  const access = await studioAccess(request, true, { stewardOnly: true });
  if (access.response) return access.response;
  const body = await request.json().catch(() => null) as { meta?: unknown; csv?: unknown; fileName?: unknown } | null;
  if (!body || typeof body.csv !== "string") return studioJson({ error: "Choose a CSV file." }, 400);
  const result = await importOfficial(access.user.name || access.user.id, body.meta, body.csv, typeof body.fileName === "string" ? body.fileName : null);
  if ("error" in result && result.error) return studioJson(result, 400);
  return studioJson(result);
}

export async function DELETE(request: Request) {
  const access = await studioAccess(request, true, { stewardOnly: true });
  if (access.response) return access.response;
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[a-z0-9]{10,40}$/i.test(id)) return studioJson({ error: "Unknown import." }, 400);
  return studioJson(await deleteOfficialImport(id));
}
