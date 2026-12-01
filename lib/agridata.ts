import { NextResponse } from "next/server";
import { currentUserOrRoleResponse } from "@/lib/current-user";
import { isTrustedAppOrigin } from "@/lib/request-origin";
import { checkRateLimit } from "@/lib/rate-limit";
import { ensureFarm } from "@/lib/operations";
import { LedgerGapError } from "@/lib/ledger-gaps";

/** AgriData features are off until the server sets AGRIDATA_ENABLED=on (or true). */
export const agridataEnabled = () => /^(on|true|1)$/i.test(process.env.AGRIDATA_ENABLED ?? "");

export const agridataHeaders = { "Cache-Control": "private, no-store" };

/** Owner or supervisor, feature on, and for writes a trusted origin and a rate limit. Returns the user or a response. */
export async function agridataAccess(request: Request, write: boolean) {
  if (!agridataEnabled()) return { user: null, response: NextResponse.json({ error: "This feature is not switched on." }, { status: 404, headers: agridataHeaders }) };
  const access = await currentUserOrRoleResponse(request, ["OWNER", "MANAGER"]);
  if (access.response) return { user: null, response: access.response };
  if (write && !isTrustedAppOrigin(request)) return { user: null, response: NextResponse.json({ error: "Request origin is not allowed." }, { status: 403, headers: agridataHeaders }) };
  if (write) {
    const limit = await checkRateLimit("agridata:" + access.user.farmId, 120, 15 * 60_000);
    if (!limit.allowed) return { user: null, response: NextResponse.json({ error: "Too many changes at once. Try again shortly." }, { status: 429, headers: agridataHeaders }) };
  }
  await ensureFarm();
  return { user: access.user, response: null };
}

export function agridataError(error: unknown) {
  if (error instanceof LedgerGapError) return NextResponse.json({ error: error.message }, { status: error.status, headers: agridataHeaders });
  return NextResponse.json({ error: "That could not be saved. Try again." }, { status: 503, headers: agridataHeaders });
}

export function dateFrom(value: unknown) {
  const d = typeof value === "string" ? new Date(value) : null;
  return d && !Number.isNaN(d.getTime()) && d.getTime() <= Date.now() + 86_400_000 ? d : null;
}
