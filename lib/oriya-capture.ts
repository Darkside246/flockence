import { NextResponse } from "next/server";
import { z } from "zod";
import { boundedBody } from "@/lib/camera-gateway-http";
import { runAsFarm } from "@/lib/farm-scope";
import { farmLinkConfig } from "@/lib/oriya-farm-link";
import { verifyOriyaSignature } from "@/lib/oriya-link.mjs";
import { claimOriyaRequestId } from "@/lib/oriya";
import { checkRateLimit } from "@/lib/rate-limit";
import { prisma } from "@/lib/prisma";
import { currentFarmId } from "@/lib/operations";
import { feedLabel } from "@/lib/feed-catalogue";
import { calendarDateInTimeZone } from "@/lib/poultry-metrics.mjs";
import { ACTOR_KINDS, ACTOR_ROLES, RECORDING_ROLES, type CaptureContext } from "@/lib/capture-forms.mjs";

/**
 * Shared checks for WhatsApp capture through Oriya (docs/whatsapp-capture/HANDOVER_PROMPT.md section 5). Every capture
 * route is off unless the server sets ORIYA_CAPTURE=on, and then answers only a fresh request signed with this farm's
 * own Oriya link secret, used once. On every plan: WhatsApp recording is free (owner, 30 November 2026), so there is no
 * premium gate here.
 */

export const captureHeaders = { "Cache-Control": "private, no-store" };
export const captureEnabled = () => process.env.ORIYA_CAPTURE === "on";
export function captureRespond(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: captureHeaders });
}

const farmIdSchema = z.string().regex(/^[A-Za-z0-9_-]{3,64}$/);
export const requestIdSchema = z.string().regex(/^oriya-[0-9a-f-]{36}$/);
/** Who is recording, as Oriya knows them. The role decides what they may do, as in the app. */
export const actorSchema = z.strictObject({
  kind: z.enum(ACTOR_KINDS as [string, ...string[]]),
  ref: z.string().regex(/^[A-Za-z0-9_:-]{1,80}$/),
  name: z.string().trim().min(1).max(80),
  role: z.enum(ACTOR_ROLES as [string, ...string[]]),
});
export type CaptureActor = z.infer<typeof actorSchema>;
export const actorMayRecord = (actor: CaptureActor) => RECORDING_ROLES.includes(actor.role);

type Signed<T> = { farmId: string; body: T };

/**
 * Reads and checks a signed capture request, then runs `handle` inside the farm's scope. The farm comes from the
 * header and must match the body; the signature is checked with that farm's own link secret before anything is read.
 */
export async function signedCapture<T extends { farmId: string; requestId: string }>(
  request: Request, schema: z.ZodType<T>, limitName: string, perMinute: number, maxBytes: number,
  handle: (input: Signed<T>) => Promise<Response>,
): Promise<Response> {
  if (!captureEnabled()) return captureRespond({ error: "NOT_FOUND" }, 404);
  const farmId = farmIdSchema.safeParse(request.headers.get("x-flockence-farm"));
  const raw = await boundedBody(request, maxBytes).catch(() => null);
  if (!farmId.success || !raw?.length) return captureRespond({ error: "INVALID_REQUEST" }, 400);
  let json: unknown;
  try { json = JSON.parse(raw.toString("utf8")); } catch { return captureRespond({ error: "INVALID_REQUEST" }, 400); }
  const parsed = schema.safeParse(json);
  if (!parsed.success || parsed.data.farmId !== farmId.data) return captureRespond({ error: "INVALID_REQUEST" }, 400);
  const body = parsed.data;
  return runAsFarm(body.farmId, async () => {
    const config = await farmLinkConfig();
    if (!config || !verifyOriyaSignature(config.secret, request.headers.get("x-oriya-timestamp"),
      request.headers.get("x-oriya-signature"), raw).ok) return captureRespond({ error: "LINK_UNAUTHORIZED" }, 401);
    const limit = await checkRateLimit(`oriya:capture:${limitName}:${body.farmId}`, perMinute, 60_000);
    if (!limit.allowed) return captureRespond({ error: "RATE_LIMITED" }, 429);
    if (!(await claimOriyaRequestId(body.requestId))) return captureRespond({ error: "ALREADY_RECEIVED" }, 409);
    return handle({ farmId: body.farmId, body });
  });
}

/** This farm's choices for capture: active flocks (with house), active feeds and measures, and today's farm date. */
export async function captureContext(now = new Date()): Promise<CaptureContext> {
  const farmId = currentFarmId();
  const [flocks, feeds, measures, water] = await Promise.all([
    prisma.batch.findMany({
      where: { farmId, status: "ACTIVE" }, orderBy: { name: "asc" }, take: 60,
      select: { id: true, name: true, placementHouse: true, productionType: true, species: true },
    }),
    prisma.feedProduct.findMany({ where: { farmId, active: true }, orderBy: { name: "asc" }, take: 60, select: { id: true, name: true, brand: true } }),
    prisma.feedMeasure.findMany({ where: { farmId, active: true }, orderBy: { name: "asc" }, take: 30, select: { id: true, name: true } }),
    // The farm's meters and tanks, most recently read first, so the farmer picks a name instead of typing a new one.
    prisma.waterReading.groupBy({ by: ["source", "kind"], where: { farmId }, _max: { readAt: true }, orderBy: { _max: { readAt: "desc" } }, take: 20 }),
  ]);
  // Two flocks with the same name are told apart by their house, so a pick by name is never ambiguous.
  const names = new Map<string, number>();
  for (const f of flocks) names.set(f.name.toLowerCase(), (names.get(f.name.toLowerCase()) ?? 0) + 1);
  return {
    flocks: flocks.map((f) => ({
      id: f.id,
      // The same rule as the egg collection route's isLayer.
      layer: f.productionType === "LAYER" || f.species.toUpperCase() === "LAYER",
      label: (f.placementHouse && (names.get(f.name.toLowerCase()) ?? 0) > 1 ? `${f.name} (${f.placementHouse})` : f.placementHouse ? `${f.name} - ${f.placementHouse}` : f.name).slice(0, 80),
    })),
    feeds: feeds.map((f) => ({ id: f.id, label: feedLabel({ brand: f.brand ?? "", name: f.name }).slice(0, 80) })),
    measures: measures.map((m) => ({ id: m.id, label: m.name.slice(0, 80) })),
    waterSources: water.map((w) => ({ source: w.source, kind: w.kind })),
    today: calendarDateInTimeZone(now) ?? now.toISOString().slice(0, 10),
    now: now.toISOString(),
  };
}
