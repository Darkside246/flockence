import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runVisionRounds } from "@/lib/vision-schedule";
import { runDailyReports } from "@/lib/vision-daily-report";
import { runPeopleRetention } from "@/lib/vision-people";
import { runDueFarmDeletions } from "@/lib/farm-deletion";
import { visionStorageDir } from "@/lib/vision-inspection";
import { runAllFarmAlerts } from "@/lib/farm-alerts";
import { runAllSensorPolls } from "@/lib/sensor-accounts";
import { runAllSensorTriggers } from "@/lib/sensor-triggers";
import { runAllWeather } from "@/lib/weather";

export const runtime = "nodejs";
export const maxDuration = 900;
const headers = { "Cache-Control": "no-store" };

/**
 * Automatic camera vision round, called by flockence-vision-rounds.timer on the VPS (ops/systemd). Only a caller with
 * VISION_ROUNDS_TOKEN may start a round; every farm's own switch, plan, quiet hours and daily limit still apply.
 * The same round then sends any daily Vision email reports that are due (lib/vision-daily-report.ts).
 */
export async function POST(request: Request) {
  const expected = process.env.VISION_ROUNDS_TOKEN ?? "";
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(expected)) return NextResponse.json({ error: "Automatic camera rounds are not set up on this server." }, { status: 503, headers });
  const given = (request.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  const digest = (value: string) => createHash("sha256").update(value).digest();
  if (!timingSafeEqual(digest(given), digest(expected))) return NextResponse.json({ error: "Not allowed." }, { status: 401, headers });
  // Govee and SensorPush thermometers connected in Settings → Devices, read first so the round sees fresh temperatures.
  const sensors = await runAllSensorPolls().catch(() => ({ farms: 0, stored: 0 }));
  // Pens whose sensor is past its limit (Settings → Devices → Sensors and pens): that pen's camera is checked and records a clip.
  const sensorTriggers = await runAllSensorTriggers().catch(() => ({ farms: 0, fired: 0 }));
  // Outside weather for farms that pinned their location, at most hourly (AgriData 1e), for the analysis area.
  const weather = await runAllWeather().catch(() => ({ farms: 0, fetched: 0 }));
  const results = await runVisionRounds();
  const dailyReports = await runDailyReports().catch((error) => [{ farmId: "*", sent: 0, skipped: `error: ${error instanceof Error ? error.name : "unknown"}` }]);
  // Farm alerts from the farm's own records (missed checks, low feed, withdrawals...), for people who ticked Farm alerts.
  const farmAlerts = await runAllFarmAlerts().catch((error) => [{ farmId: "*", sent: 0, skipped: `error: ${error instanceof Error ? error.name : "unknown"}` }]);
  // People data past each farm's keep period (or all of it, when the timeline is off) is removed.
  const peopleRemoved = await runPeopleRetention().catch(() => 0);
  // Farms whose 30-day deletion grace period is over (lib/farm-deletion.ts).
  const farmDeletions = await runDueFarmDeletions(visionStorageDir()).catch(() => []);
  return NextResponse.json({ farms: results.length, results, sensors, sensorTriggers, weather, dailyReports, farmAlerts, peopleRemoved, farmDeletions }, { headers });
}
