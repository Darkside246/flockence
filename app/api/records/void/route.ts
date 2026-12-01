import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUserOrRoleResponse } from "@/lib/current-user";
import { isTrustedAppOrigin } from "@/lib/request-origin";
import { checkRateLimit } from "@/lib/rate-limit";
import { ensureFarm } from "@/lib/operations";
import { VoidError, voidRecord, voidedRecords } from "@/lib/record-void";
import { LedgerGapError, cancelSlaughter } from "@/lib/ledger-gaps";

const headers = { "Cache-Control": "private, no-store" };
const MESSAGES: Record<VoidError["code"], [number, string]> = {
  NOT_VOIDABLE: [400, "That kind of record cannot be cancelled here."],
  BAD_ID: [400, "Choose the record to cancel."],
  DAILY_CHECK: [409, "This came from a daily flock check. Change it on that check instead."],
  REASON: [400, "Say why it is being cancelled, for the record."],
  NOT_FOUND: [404, "Record not found."],
  LEDGER: [409, "Cancelling this does not fit the flock's other records."],
};

/** Cancelled records of this farm, with who cancelled them, when and why. Owners and supervisors. */
export async function GET(request: Request) {
  const access = await currentUserOrRoleResponse(request, ["OWNER", "MANAGER"]);
  if (access.response) return access.response;
  await ensureFarm();
  return NextResponse.json({ records: await voidedRecords() }, { headers });
}

const schema = z.object({ entity: z.enum(["MortalityEvent", "FeedPurchase", "FeedUsage", "SlaughterEvent"]), id: z.string().min(1).max(128), reason: z.string().max(300) });

/**
 * Cancel a loss, feed purchase, feed use or slaughter entered by mistake. The record is kept whole in the cancelled
 * history. A slaughter also reverses the stock it made, or is refused if that stock has been used (lib/ledger-gaps.ts).
 */
export async function POST(request: Request) {
  const access = await currentUserOrRoleResponse(request, ["OWNER", "MANAGER"]);
  if (access.response) return access.response;
  if (!isTrustedAppOrigin(request)) return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403, headers });
  const limit = await checkRateLimit("record-void:" + access.user.farmId, 60, 15 * 60_000);
  if (!limit.allowed) return NextResponse.json({ error: "Too many changes at once. Try again shortly." }, { status: 429, headers });
  const input = schema.safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "Choose the record and say why it is being cancelled." }, { status: 400, headers });
  await ensureFarm();
  if (input.data.entity === "SlaughterEvent") {
    try {
      return NextResponse.json(await cancelSlaughter(input.data.id, input.data.reason, access.user.id), { headers });
    } catch (error) {
      if (error instanceof LedgerGapError) return NextResponse.json({ error: error.message }, { status: error.status, headers });
      return NextResponse.json({ error: "Could not cancel the slaughter. Try again." }, { status: 503, headers });
    }
  }
  try {
    return NextResponse.json(await voidRecord(input.data.entity as "MortalityEvent" | "FeedPurchase" | "FeedUsage", input.data.id, input.data.reason, access.user.id), { headers });
  } catch (error) {
    if (error instanceof VoidError) {
      const [status, message] = MESSAGES[error.code];
      return NextResponse.json({ error: error.code === "LEDGER" && error.message !== "LEDGER" ? error.message : message }, { status, headers });
    }
    return NextResponse.json({ error: "Could not cancel the record. Try again." }, { status: 503, headers });
  }
}
