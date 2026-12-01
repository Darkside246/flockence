import { NextResponse } from "next/server";
import { z } from "zod";
import { boundedBody } from "@/lib/camera-gateway-http";
import { runAsFarm } from "@/lib/farm-scope";
import { farmLinkConfig } from "@/lib/oriya-farm-link";
import { verifyOriyaSignature } from "@/lib/oriya-link.mjs";
import { claimOriyaRequestId } from "@/lib/oriya";
import { checkRateLimit } from "@/lib/rate-limit";
import { farmPerformance } from "@/lib/analytics";
import { METRIC_IDS, metric } from "@/lib/catalogue.mjs";

export const runtime = "nodejs";

/**
 * The narrow analysis service for Oriya (AgriData 1d). Oriya asks, with its signed farm link, for the linked farm's own
 * performance figures, nothing else: no other farm, no raw records, no money, no sharing. Each figure comes with its
 * metric definition, level and what was missing, so Oriya can say how sure it is and never invent a number.
 * Same signature, replay and rate rules as the pen report. Free on every plan (owner's decision for WhatsApp look-ups).
 */
const headers = { "Cache-Control": "private, no-store" };
const farmIdSchema = z.string().regex(/^[A-Za-z0-9_-]{3,64}$/);
const querySchema = z.strictObject({
  purpose: z.literal("flockence.farm-insights.v1"),
  farmId: farmIdSchema,
  requestId: z.string().regex(/^oriya-[0-9a-f-]{36}$/),
  flock: z.string().trim().min(1).max(120).optional(),
  metrics: z.array(z.enum(METRIC_IDS as [string, ...string[]])).max(10).optional(),
});
const respond = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });

export async function POST(request: Request) {
  const farmId = farmIdSchema.safeParse(request.headers.get("x-flockence-farm"));
  const raw = await boundedBody(request, 2048).catch(() => null);
  if (!farmId.success || !raw?.length) return respond({ error: "INVALID_REQUEST" }, 400);
  let json: unknown;
  try { json = JSON.parse(raw.toString("utf8")); } catch { return respond({ error: "INVALID_REQUEST" }, 400); }
  const parsed = querySchema.safeParse(json);
  if (!parsed.success || parsed.data.farmId !== farmId.data) return respond({ error: "INVALID_REQUEST" }, 400);
  const ask = parsed.data;
  return runAsFarm(ask.farmId, async () => {
    const config = await farmLinkConfig();
    if (!config || !verifyOriyaSignature(config.secret, request.headers.get("x-oriya-timestamp"), request.headers.get("x-oriya-signature"), raw).ok) return respond({ error: "LINK_UNAUTHORIZED" }, 401);
    const limit = await checkRateLimit("oriya:insights:" + ask.farmId, 15, 60_000);
    if (!limit.allowed) return respond({ error: "RATE_LIMITED" }, 429);
    if (!(await claimOriyaRequestId(ask.requestId))) return respond({ error: "ALREADY_RECEIVED" }, 409);

    const perf = await farmPerformance();
    const target = ask.flock?.toLowerCase();
    const flocks = perf.flocks.filter((f) => !target || f.id === ask.flock || f.name.toLowerCase() === target);
    if (target && !flocks.length) return respond({ error: "FLOCK_NOT_FOUND" }, 404);
    const wanted = ask.metrics?.length ? new Set(ask.metrics) : null;
    const body = flocks.slice(0, 10).map((f) => ({
      flock: f.name, status: f.status, ageDays: f.ageDays,
      figures: f.figures.filter((g) => !wanted || wanted.has(g.metric)).map((g) => ({ ...g, definition: metric(g.metric)?.formula ?? null })),
    }));
    const formatted = body.map((f) => `${f.flock} (day ${f.ageDays}): ` + f.figures.map((g) => g.value === null ? `${g.name} not available (${g.missing.join("; ") || "not recorded"})` : `${g.name} ${g.value} ${g.unit}${g.level === "STATISTICAL" ? " (an association, not a cause)" : ""}`).join("; ")).join("\n");
    return respond({ version: 1, kind: "FARM_INSIGHTS", preparedAt: perf.preparedAt, flocks: body, more: flocks.length > 10, formatted });
  });
}
