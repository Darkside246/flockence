import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUserOrRoleResponse } from "@/lib/current-user";
import { isTrustedAppOrigin } from "@/lib/request-origin";
import { checkRateLimit } from "@/lib/rate-limit";
import { ensureFarm } from "@/lib/operations";
import { VoidError, restoreRecord } from "@/lib/record-void";

const headers = { "Cache-Control": "private, no-store" };

/** Restore a loss, feed purchase or feed use that was cancelled by mistake. Owners and supervisors. */
export async function POST(request: Request) {
  const access = await currentUserOrRoleResponse(request, ["OWNER", "MANAGER"]);
  if (access.response) return access.response;
  if (!isTrustedAppOrigin(request)) return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403, headers });
  const limit = await checkRateLimit("record-restore:" + access.user.farmId, 60, 15 * 60_000);
  if (!limit.allowed) return NextResponse.json({ error: "Too many changes at once. Try again shortly." }, { status: 429, headers });
  const input = z.object({ voidedId: z.string().min(1).max(128) }).safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "Choose the cancelled record." }, { status: 400, headers });
  await ensureFarm();
  try {
    return NextResponse.json(await restoreRecord(input.data.voidedId, access.user.id), { headers });
  } catch (error) {
    if (error instanceof VoidError) {
      const status = error.code === "NOT_FOUND" ? 404 : error.code === "NOT_VOIDABLE" ? 400 : 409;
      return NextResponse.json({ error: error.message === error.code ? "That record cannot be restored." : error.message }, { status, headers });
    }
    const code = (error as { code?: string } | null)?.code;
    if (code === "P2002") return NextResponse.json({ error: "That record is already back." }, { status: 409, headers });
    return NextResponse.json({ error: "Could not restore the record. Try again." }, { status: 503, headers });
  }
}
