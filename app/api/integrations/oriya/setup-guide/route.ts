import { NextResponse } from "next/server";
import { z } from "zod";
import { boundedBody } from "@/lib/camera-gateway-http";
import { runAsFarm } from "@/lib/farm-scope";
import { farmLinkConfig } from "@/lib/oriya-farm-link";
import { verifyOriyaSignature } from "@/lib/oriya-link.mjs";
import { claimOriyaRequestId } from "@/lib/oriya";
import { checkRateLimit } from "@/lib/rate-limit";
import { emailSetupGuideOnce, farmSetupGuide, guideAppUrl } from "@/lib/setup-guide";
import { setupGuideWhatsAppText } from "@/lib/setup-guide-rules.mjs";

export const runtime = "nodejs";

/**
 * The farmer setup guide for WhatsApp, through Oriya's Operator Mode. Flockence does not send WhatsApp itself: Oriya
 * asks, with its signed farm link, for the linked farm's guide (what to set up and record to get the most out of
 * Flockence, ticked against the farm's own records) and sends `formatted` from the authorised Operator Mode session —
 * once when the farm is linked, and whenever the farmer sends "guide".
 *  - The first request also emails the guide once to the farm's owners who have a real address (best effort).
 *  - Same signature, replay and rate rules as the warnings route. Free on every plan.
 */
const headers = { "Cache-Control": "private, no-store" };
const farmIdSchema = z.string().regex(/^[A-Za-z0-9_-]{3,64}$/);
const querySchema = z.strictObject({
  purpose: z.literal("flockence.setup-guide.v1"),
  farmId: farmIdSchema,
  requestId: z.string().regex(/^oriya-[0-9a-f-]{36}$/),
});
const respond = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });

export async function POST(request: Request) {
  const farmId = farmIdSchema.safeParse(request.headers.get("x-flockence-farm"));
  const raw = await boundedBody(request, 16_384).catch(() => null);
  if (!farmId.success || !raw?.length) return respond({ error: "INVALID_REQUEST" }, 400);
  let json: unknown;
  try { json = JSON.parse(raw.toString("utf8")); } catch { return respond({ error: "INVALID_REQUEST" }, 400); }
  const parsed = querySchema.safeParse(json);
  if (!parsed.success || parsed.data.farmId !== farmId.data) return respond({ error: "INVALID_REQUEST" }, 400);
  const ask = parsed.data;
  return runAsFarm(ask.farmId, async () => {
    const config = await farmLinkConfig();
    if (!config || !verifyOriyaSignature(config.secret, request.headers.get("x-oriya-timestamp"), request.headers.get("x-oriya-signature"), raw).ok) return respond({ error: "LINK_UNAUTHORIZED" }, 401);
    const limit = await checkRateLimit("oriya:setup-guide:" + ask.farmId, 10, 60_000);
    if (!limit.allowed) return respond({ error: "RATE_LIMITED" }, 429);
    if (!(await claimOriyaRequestId(ask.requestId))) return respond({ error: "ALREADY_RECEIVED" }, 409);

    const now = new Date();
    const { guide, farmName } = await farmSetupGuide(now);
    // The one automatic email; a failure here never stops the WhatsApp reply.
    let emailed = 0;
    try { emailed = await emailSetupGuideOnce(now); } catch { console.warn("[oriya/setup-guide] guide email unavailable"); }
    return respond({ version: 1, kind: "SETUP_GUIDE", preparedAt: now.toISOString(), guide, emailed, formatted: setupGuideWhatsAppText(guide, farmName, guideAppUrl()) });
  });
}
