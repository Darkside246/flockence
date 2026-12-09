import { NextResponse } from "next/server";
import { z } from "zod";
import { SETTINGS_ROLES } from "@/lib/farm-roles";
import { currentUserOrRoleResponse } from "@/lib/current-user";
import { isTrustedAppOrigin } from "@/lib/request-origin";
import { checkRateLimit } from "@/lib/rate-limit";
import { prisma } from "@/lib/prisma";
import { currentFarmId, ensureFarm } from "@/lib/operations";
import { FARM_TIME_ZONE } from "@/lib/poultry-metrics.mjs";
import { LAYOUT_KEY } from "@/lib/sensor-trigger-rules.mjs";
import { BUCKET_MINUTES, CSV_DEVICES, MAX_ROWS_PER_REQUEST, TEMP_RANGE_C, bucketOf, farmLocalToUtc } from "@/lib/thermometer-csv.mjs";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store" };

async function guard(request: Request, write: boolean) {
  const access = await currentUserOrRoleResponse(request, SETTINGS_ROLES);
  if (access.response) return access.response;
  if (write && !isTrustedAppOrigin(request)) return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403, headers });
  if (write) {
    // A year of one thermometer is about 53 requests of 2,000 rows.
    const limit = await checkRateLimit("thermometer-import:" + access.user.farmId, 400, 15 * 60_000);
    if (!limit.allowed) return NextResponse.json({ error: "Too many uploads at once. Wait a few minutes and carry on." }, { status: 429, headers });
  }
  return null;
}

/** The farm's thermometer names (from readings and from the pen layout), so an imported file can join the right one. */
export async function GET(request: Request) {
  const refused = await guard(request, false);
  if (refused) return refused;
  const farmId = currentFarmId();
  const [groups, layout] = await Promise.all([
    prisma.thermometerReading.groupBy({ by: ["sensor"], where: { farmId }, _count: { _all: true }, _min: { readAt: true }, _max: { readAt: true }, orderBy: { sensor: "asc" }, take: 200 }),
    prisma.setting.findUnique({ where: { farmId_key: { farmId, key: LAYOUT_KEY } }, select: { value: true } }),
  ]);
  let layoutNames: string[] = [];
  try { layoutNames = Object.keys((JSON.parse(layout?.value ?? "{}") as { sensors?: Record<string, unknown> }).sensors ?? {}); } catch { /* no layout */ }
  const byName = new Map(groups.map((g) => [g.sensor, { name: g.sensor, readings: g._count._all, first: g._min.readAt?.toISOString() ?? null, last: g._max.readAt?.toISOString() ?? null }]));
  for (const name of layoutNames) if (!byName.has(name)) byName.set(name, { name, readings: 0, first: null, last: null });
  return NextResponse.json({ sensors: [...byName.values()].sort((a, b) => a.name.localeCompare(b.name)), timeZone: FARM_TIME_ZONE }, { headers });
}

const row = z.object({
  local: z.string().regex(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/),
  c: z.number().finite().min(TEMP_RANGE_C[0]).max(TEMP_RANGE_C[1]),
  rh: z.number().finite().min(0).max(100).nullable(),
}).strict();
const body = z.object({
  sensor: z.string().trim().min(1).max(60).regex(/^[^\u0000-\u001f<>]+$/),
  device: z.enum(CSV_DEVICES as unknown as ["SWITCHBOT", "OTHER"]),
  rows: z.array(row).min(1).max(MAX_ROWS_PER_REQUEST),
}).strict();

/**
 * Stores one piece of an imported file (at most 2,000 five-minute rows, farm clock). A 5-minute slot that already has a
 * reading for that thermometer (a live reading or an earlier import) is left as it is, so importing twice adds nothing.
 */
export async function POST(request: Request) {
  const refused = await guard(request, true);
  if (refused) return refused;
  const raw = await request.text();
  if (raw.length > 400_000) return NextResponse.json({ error: "Send at most 2,000 rows at a time." }, { status: 413, headers });
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { parsed = null; }
  const input = body.safeParse(parsed);
  if (!input.success) return NextResponse.json({ error: "These rows could not be read. Choose the file again." }, { status: 400, headers });
  const { sensor, rows, device } = input.data;
  // Labelled by origin (CSV_SWITCHBOT, CSV_OTHER): an import of 5-minute averages, told apart from live readings.
  const source = `CSV_${device}`;

  const readings: { local: string; readAt: Date; c: number; rh: number | null }[] = [];
  for (const r of rows) {
    const readAt = bucketOf(r.local) === r.local ? farmLocalToUtc(r.local, FARM_TIME_ZONE) : null;
    if (readAt && readAt.getTime() <= Date.now() + 60_000) readings.push({ local: r.local, readAt, c: r.c, rh: r.rh });
  }
  if (!readings.length) return NextResponse.json({ added: 0, skipped: rows.length }, { headers });

  await ensureFarm();
  const farmId = currentFarmId();
  const times = readings.map((r) => r.readAt.getTime());
  const slot = (ms: number) => Math.floor(ms / (BUCKET_MINUTES * 60_000));
  const existing = await prisma.thermometerReading.findMany({
    where: { farmId, sensor, readAt: { gte: new Date(Math.min(...times)), lt: new Date(Math.max(...times) + BUCKET_MINUTES * 60_000) } },
    select: { readAt: true }, take: 20_000,
  });
  const taken = new Set(existing.map((e) => slot(e.readAt.getTime())));
  const fresh = readings.filter((r) => !taken.has(slot(r.readAt.getTime())));
  const result = fresh.length ? await prisma.thermometerReading.createMany({
    data: fresh.map((r) => ({ farmId, sensor, readAt: r.readAt, temperatureC: r.c, humidityPercent: r.rh, source })),
    skipDuplicates: true,
  }) : { count: 0 };
  return NextResponse.json({ added: result.count, skipped: rows.length - result.count }, { headers });
}
