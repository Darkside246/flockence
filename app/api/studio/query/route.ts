import { studioAccess, studioJson, studioQuery } from "@/lib/studio";

export const runtime = "nodejs";

/** One checked query (never SQL) → published figures, suppressed ones with the reason. */
export async function POST(request: Request) {
  const access = await studioAccess(request);
  if (access.response) return access.response;
  const body = await request.json().catch(() => null) as { query?: unknown; scope?: unknown } | null;
  if (!body) return studioJson({ error: "Send a query." }, 400);
  const result = await studioQuery(body.query, body.scope, access.user.name || access.user.id);
  if ("error" in result && result.error) return studioJson({ error: result.error }, 400);
  return studioJson(result);
}
