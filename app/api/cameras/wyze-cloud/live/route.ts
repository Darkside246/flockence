import { NextResponse } from "next/server";
import { currentUserOrRoleResponse } from "@/lib/current-user";
import { cameraViewRoles } from "@/lib/camera-guard";
import { premiumFeatureResponse } from "@/lib/farm-feature-access";
import { checkRateLimit } from "@/lib/rate-limit";
import { LIVE_MAX_SECONDS } from "@/lib/wyze-cloud-rules.mjs";
import { wyzeCloudEnabled, wyzeLiveCameras, wyzeLiveSignal } from "@/lib/wyze-cloud";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });

/**
 * Wyze live view. Without `camera`: the cameras that can be watched. With `camera=<id>`: a short-lived signed address
 * for that camera's live video, which the browser opens directly (the video never passes through this server).
 * Anyone allowed to view cameras; 20 starts per person per 10 minutes.
 */
export async function GET(request: Request) {
  const session = await currentUserOrRoleResponse(request, cameraViewRoles());
  if (session.response) return session.response;
  const locked = await premiumFeatureResponse();
  if (locked) return locked;
  if (!wyzeCloudEnabled()) return json({ enabled: false, cameras: [] });
  const camera = new URL(request.url).searchParams.get("camera");
  try {
    if (!camera) return json({ enabled: true, cameras: await wyzeLiveCameras(), maxSeconds: LIVE_MAX_SECONDS });
    if (!/^[a-f0-9]{64}$/.test(camera)) return json({ error: "Choose a Wyze camera." }, 400);
    const limit = await checkRateLimit("wyze-live:" + session.user.id, 20, 10 * 60_000);
    if (!limit.allowed) return json({ error: "Too many live views started. Try again in a few minutes." }, 429);
    const signal = await wyzeLiveSignal(camera);
    if (!signal) return json({ error: "That Wyze camera is not on the connected account." }, 404);
    return json({ ...signal, maxSeconds: LIVE_MAX_SECONDS });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Wyze did not answer. Try again in a minute." }, 502);
  }
}
