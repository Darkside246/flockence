import { studioAccess, studioGovernance, studioJson } from "@/lib/studio";

export const runtime = "nodejs";

/** Coverage, programmes and the audit trail (counts only, never figures or farm names). */
export async function GET(request: Request) {
  const access = await studioAccess(request, false, { stewardOnly: true });
  if (access.response) return access.response;
  return studioJson(await studioGovernance());
}
