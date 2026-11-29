import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyOriyaSignature } from "@/lib/oriya-link.mjs";
import { platformSecret } from "@/lib/oriya-farm-link";
import { readResolveRequest } from "@/lib/oriya-account.mjs";
import { FarmBindingError, resolveFarm } from "@/lib/oriya-farm-binding";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const headers = {"Cache-Control": "no-store"};
  const secret = platformSecret();
  if (!secret) return NextResponse.json({error: "NOT_SET_UP"}, {status: 503, headers});
  const raw = Buffer.from(await request.arrayBuffer());
  if (!raw.length || raw.length > 4096) return NextResponse.json({error: "INVALID_REQUEST"}, {status: 400, headers});
  const signature = verifyOriyaSignature(secret, request.headers.get("x-oriya-timestamp"), request.headers.get("x-oriya-signature"), raw);
  if (!signature.ok) return NextResponse.json({error: signature.reason}, {status: 401, headers});
  if (!(await checkRateLimit("oriya:resolve", 10, 60000)).allowed) return NextResponse.json({error: "RATE_LIMITED"}, {status: 429, headers});
  let body: unknown;
  try { body = JSON.parse(raw.toString("utf8")); } catch { return NextResponse.json({error: "INVALID_REQUEST"}, {status: 400, headers}); }
  const ask = readResolveRequest(body);
  if (!ask) return NextResponse.json({error: "INVALID_REQUEST"}, {status: 400, headers});
  try {
    const binding = await resolveFarm(ask);
    return NextResponse.json(binding ?? {error: "NOT_FOUND"}, {status: binding ? 200 : 404, headers});
  } catch (error) {
    return NextResponse.json({error: error instanceof FarmBindingError ? error.message : "SETUP_FAILED"}, {status: 409, headers});
  }
}
