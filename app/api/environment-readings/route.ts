import { NextResponse } from "next/server";
import { currentUserOrResponse } from "@/lib/current-user";
import { ensureFarm } from "@/lib/operations";
import { ENVIRONMENT_WINDOW_DAYS, latestEnvironmentReadings } from "@/lib/environment-readings";

/** Directive §48: the latest reading from each of this farm's room thermometers, with its time. Read-only. */
export async function GET(request: Request) {
  const session = await currentUserOrResponse(request);
  if (session.response) return session.response;
  await ensureFarm();
  return NextResponse.json({ windowDays: ENVIRONMENT_WINDOW_DAYS, readings: await latestEnvironmentReadings() }, { headers: { "Cache-Control": "private, no-store" } });
}
