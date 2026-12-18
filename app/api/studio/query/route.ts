import { allowedScope, logRefusedScope, studioAccess, studioJson, studioQuery } from "@/lib/studio";

export const runtime = "nodejs";

/** One checked query (never SQL) → published figures, suppressed ones with the reason. */
export async function POST(request: Request) {
  const access = await studioAccess(request);
  if (access.response) return access.response;
  const body = await request.json().catch(() => null) as { query?: unknown; scope?: unknown } | null;
  if (!body) return studioJson({ error: "Send a query." }, 400);
  // A partner may use only its own programmes (and demo data); the scope is re-checked on every query.
  const scope = allowedScope(access.access, body.scope);
  const actor = (access.user.name || access.user.id) + (access.access.partner ? ` (${access.access.partner.name})` : "");
  if (scope === "REFUSED") {
    await logRefusedScope(body.scope, actor, access.access.partner?.id ?? null);
    return studioJson({ error: "That data scope isn't open to you." }, 403);
  }
  if (!scope) return studioJson({ error: "No data scope is open to you yet." }, 403);
  const result = await studioQuery(body.query, scope, actor);
  if ("error" in result && result.error) return studioJson({ error: result.error }, 400);
  return studioJson(result);
}
