import { NextResponse } from "next/server";
import { currentUserOrResponse } from "@/lib/current-user";
import { ensureFarm } from "@/lib/operations";
import { getFarmWeather } from "@/lib/weather";
import { heatForecast } from "@/lib/heat-forecast";

/** The 48-hour heat forecast for each pen (lib/heat-forecast.ts). Any farm member may read it; nothing is changed. */
export async function GET(request: Request) {
  const session = await currentUserOrResponse(request);
  if (session.response) return session.response;
  await ensureFarm();
  // A fresh forecast when the stored one is old; if the provider is down, the last stored forecast is used.
  const weather = await getFarmWeather().catch(() => null);
  const forecast = await heatForecast({ weather: weather?.configured ? weather.weather : null });
  return NextResponse.json(forecast, { headers: { "Cache-Control": "private, no-store" } });
}
