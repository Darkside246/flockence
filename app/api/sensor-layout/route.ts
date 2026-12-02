import { NextResponse } from "next/server";
import { SETTINGS_ROLES } from "@/lib/farm-roles";
import { currentUserOrResponse, currentUserOrRoleResponse } from "@/lib/current-user";
import { isTrustedAppOrigin } from "@/lib/request-origin";
import { checkRateLimit } from "@/lib/rate-limit";
import { readSensorsNow, saveLayout, sensorBoard, sensorSettings } from "@/lib/sensor-triggers";

const headers = { "Cache-Control": "private, no-store" };

/**
 * Pen sensors. ?board=1: the dashboard card (anyone on the farm). Otherwise Settings: every sensor, pens, limits and
 * recent triggers (owners and managers).
 */
export async function GET(request: Request) {
  if (new URL(request.url).searchParams.get("board") === "1") {
    const session = await currentUserOrResponse(request);
    if (session.response) return session.response;
    return NextResponse.json(await sensorBoard(), { headers });
  }
  const access = await currentUserOrRoleResponse(request, SETTINGS_ROLES);
  if (access.response) return access.response;
  return NextResponse.json(await sensorSettings(), { headers });
}

/**
 * Read now: every connected sensor account, straight away, for anyone on the farm. Once a minute per farm, because
 * Govee and SensorPush limit how often their clouds may be asked (and a sensor only uploads every few minutes anyway).
 */
export async function POST(request: Request) {
  const session = await currentUserOrResponse(request);
  if (session.response) return session.response;
  if (!isTrustedAppOrigin(request)) return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403, headers });
  const limit = await checkRateLimit("sensor-read:" + session.user.farmId, 1, 60_000);
  if (!limit.allowed) return NextResponse.json({ error: `The sensors were read less than a minute ago. Try again in ${limit.retryAfterSeconds} s.` }, { status: 429, headers });
  const result = await readSensorsNow();
  return NextResponse.json({ ...result, board: await sensorBoard() }, { headers });
}

/** Save what is shown, each sensor's pen and limits, the cooldown and the daily limit. */
export async function PUT(request: Request) {
  const access = await currentUserOrRoleResponse(request, SETTINGS_ROLES);
  if (access.response) return access.response;
  if (!isTrustedAppOrigin(request)) return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403, headers });
  const limit = await checkRateLimit("sensor-layout:" + access.user.farmId, 30, 15 * 60_000);
  if (!limit.allowed) return NextResponse.json({ error: "Too many changes at once. Try again shortly." }, { status: 429, headers });
  const result = await saveLayout(await request.json().catch(() => null), access.user.id);
  if ("error" in result && result.error) return NextResponse.json({ error: result.error }, { status: 400, headers });
  return NextResponse.json(await sensorSettings(), { headers });
}
