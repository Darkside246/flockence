import { NextResponse } from "next/server";
import { z } from "zod";
import { boundedBody } from "@/lib/camera-gateway-http";
import { runAsFarm } from "@/lib/farm-scope";
import { prisma } from "@/lib/prisma";
import { farmLinkConfig } from "@/lib/oriya-farm-link";
import { verifyOriyaSignature } from "@/lib/oriya-link.mjs";
import { claimOriyaRequestId } from "@/lib/oriya";
import { checkRateLimit } from "@/lib/rate-limit";
import { farmWarnings } from "@/lib/flock-cycle";
import { warningsWhatsAppText } from "@/lib/farm-alert-rules.mjs";

export const runtime = "nodejs";

/**
 * Early warnings for WhatsApp, through Oriya's Operator Mode. Flockence does not send WhatsApp itself: Oriya asks, with
 * its signed farm link, for the linked farm's current early warnings (water drop, rising losses, feed drop, heat with
 * losses) and sends them from the authorised Operator Mode session, on a command or on its own schedule.
 *  - Each warning has a stable id; Oriya passes the ids it has already sent in `sent`, and gets only the new ones back.
 *  - `formatted` is the ready WhatsApp text (empty when there is nothing new). Never a diagnosis.
 *  - Same signature, replay and rate rules as the pen report and insights. Free on every plan: it is about bird welfare.
 */
const headers = { "Cache-Control": "private, no-store" };
const farmIdSchema = z.string().regex(/^[A-Za-z0-9_-]{3,64}$/);
const warningId = z.string().regex(/^[A-Z_]{3,32}:[A-Za-z0-9_-]{3,64}:\d{4}-\d{2}-\d{2}$/);
const querySchema = z.strictObject({
  purpose: z.literal("flockence.farm-warnings.v1"),
  farmId: farmIdSchema,
  requestId: z.string().regex(/^oriya-[0-9a-f-]{36}$/),
  sent: z.array(warningId).max(200).optional(),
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
    const limit = await checkRateLimit("oriya:warnings:" + ask.farmId, 15, 60_000);
    if (!limit.allowed) return respond({ error: "RATE_LIMITED" }, 429);
    if (!(await claimOriyaRequestId(ask.requestId))) return respond({ error: "ALREADY_RECEIVED" }, 409);

    const now = new Date();
    const already = new Set(ask.sent ?? []);
    // Only warnings about the last two days: older ones are history, not news.
    const cutoff = new Date(now.getTime() - 2 * 86_400_000).toISOString().slice(0, 10);
    const all = (await farmWarnings(now)).filter((w) => w.day >= cutoff);
    const fresh = all.filter((w) => !already.has(w.id));
    const farm = await prisma.farm.findUnique({ where: { id: ask.farmId }, select: { name: true } });
    const warnings = fresh.map((w) => ({ id: w.id, flock: w.flock, kind: w.kind, day: w.day, severity: w.severity, text: w.text, why: w.why }));
    return respond({ version: 1, kind: "FARM_WARNINGS", preparedAt: now.toISOString(), warnings, stillOpen: all.length - fresh.length, formatted: warningsWhatsAppText(fresh, farm?.name ?? "your farm") });
  });
}
