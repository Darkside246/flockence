import { deleteDashboard, listDashboards, saveDashboard, studioAccess, studioJson } from "@/lib/studio";

export const runtime = "nodejs";

/** Saved dashboards (own, and shared with the partner organisation): layouts and queries, never data. */
export async function GET(request: Request) {
  const access = await studioAccess(request);
  if (access.response) return access.response;
  return studioJson({ dashboards: await listDashboards(access.access) });
}

export async function PUT(request: Request) {
  const access = await studioAccess(request, true);
  if (access.response) return access.response;
  const result = await saveDashboard(access.access, await request.json().catch(() => null));
  if ("error" in result && result.error) return studioJson({ error: result.error }, 400);
  return studioJson(result);
}

export async function DELETE(request: Request) {
  const access = await studioAccess(request, true);
  if (access.response) return access.response;
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[a-z0-9-]{1,40}$/i.test(id)) return studioJson({ error: "Unknown dashboard." }, 400);
  return studioJson(await deleteDashboard(access.access, id));
}
