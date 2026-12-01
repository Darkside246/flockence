import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyOriyaSignature } from "@/lib/oriya-link.mjs";
import { platformSecret } from "@/lib/oriya-farm-link";
import { FarmBindingError, provisionFarm } from "@/lib/oriya-farm-binding";
import { readProvisionRequest } from "@/lib/oriya-account.mjs";

export const runtime = "nodejs";

/**
 * Oriya sets up a farm here (one account for Oriya and Flockence, 2026-11-02). Signed with the platform secret over
 * the exact body (5-minute window), idempotent by business association, at most 10 a minute. Creates a new farm for the
 * Oriya business and keeps its link key (encrypted). Answers with verified business/farm IDs and a display link ID.
 */
export async function POST(request: Request) {
  const secret = platformSecret();
  if (!secret) return NextResponse.json({ error: "NOT_SET_UP" }, { status: 503 });
  const raw = Buffer.from(await request.arrayBuffer());
  if (raw.length === 0 || raw.length > 4096) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const signed = verifyOriyaSignature(secret, request.headers.get("x-oriya-timestamp"), request.headers.get("x-oriya-signature"), raw);
  if (!signed.ok) return NextResponse.json({ error: signed.reason }, { status: 401 });
  const limit = await checkRateLimit("oriya:provision", 10, 60_000);
  if (!limit.allowed) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  let body: unknown;
  try { body = JSON.parse(raw.toString("utf8")); } catch { return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 }); }
  const ask = readProvisionRequest(body);
  if (!ask) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  try {
    return NextResponse.json(await provisionFarm(ask), {status: 200, headers: {"Cache-Control": "no-store"}});
  } catch (error) {
    return NextResponse.json({error: error instanceof FarmBindingError ? error.message : "SETUP_FAILED"}, {status: 409, headers: {"Cache-Control": "no-store"}});
  }
}
