import { NextResponse } from "next/server";
import { createOnce, earlierSubmission, requireSubmissionKey, submissionErrorResponse } from "@/lib/submission";
import { currentUserOrResponse, currentUserOrRoleResponse } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { currentFarmId, ensureFarm } from "@/lib/operations";
import { meterUsage, tankUsage } from "@/lib/farm-engine.mjs";
import { penRecordDenied } from "@/lib/pen-access";
import { readingFromEntry } from "@/lib/water-measure.mjs";
import { loadWaterPoints } from "@/lib/water-points";

/**
 * Water meter and tank readings. GET returns each meter or tank's readings with the water used between them, worked out
 * from the readings (a meter that goes backwards, or a tank that rises without a refill, is flagged, not turned into a number).
 */
export async function GET(request: Request) {
  const session = await currentUserOrResponse(request);
  if (session.response) return session.response;
  await ensureFarm();
  const batchId = new URL(request.url).searchParams.get("batchId");
  const rows = await prisma.waterReading.findMany({ where: { farmId: currentFarmId(), ...(batchId ? { batchId } : {}) }, orderBy: { readAt: "asc" }, take: 500 });
  const sources = [...new Set(rows.map(r => `${r.kind}::${r.source}`))].map(k => {
    const rs = rows.filter(r => `${r.kind}::${r.source}` === k);
    const usage = rs[0].kind === "TANK"
      ? tankUsage(rs.map(r => ({ at: r.readAt, levelL: Number(r.readingL), addedL: r.addedL == null ? 0 : Number(r.addedL), otherUseL: r.otherUseL == null ? 0 : Number(r.otherUseL) })))
      : meterUsage(rs.map(r => ({ at: r.readAt, reading: Number(r.readingL) })));
    return { source: rs[0].source, kind: rs[0].kind, batchId: rs.at(-1)!.batchId, last: { readingL: Number(rs.at(-1)!.readingL), readAt: rs.at(-1)!.readAt }, usage: usage.slice(-14) };
  });
  return NextResponse.json({ sources });
}

export async function POST(request: Request) {
  const session = await currentUserOrRoleResponse(request);
  if (session.response) return session.response;
  await ensureFarm();
  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return NextResponse.json({ error: "Send the reading." }, { status: 400 }); }
  const payload = { ...input };
  const n = (v: unknown) => (v === "" || v == null ? null : Number(v));
  let source = typeof input.source === "string" ? input.source.trim().slice(0, 80) : "";
  let kind = input.kind === "TANK" ? "TANK" : "METER";
  let readingL = n(input.readingL), addedL = n(input.addedL), otherUseL = n(input.otherUseL);
  let raw: string | null = null;
  // A reading at a set-up water point gives what the worker read (meter figure in its unit, depth before and after,
  // how full the founts were): it is turned into litres here, and the raw figures are kept in the notes.
  if (typeof input.waterPoint === "string" && input.waterPoint.trim()) {
    const wanted = input.waterPoint.trim().toLowerCase();
    const point = (await loadWaterPoints()).find((p) => p.name.toLowerCase() === wanted);
    if (!point) return NextResponse.json({ error: "That water point is not set up on this farm." }, { status: 404 });
    const entry = input.entry && typeof input.entry === "object" ? input.entry as Record<string, unknown> : {};
    const converted = readingFromEntry(point, entry);
    if (!converted.ok) return NextResponse.json({ error: converted.error }, { status: 400 });
    source = point.name; kind = converted.kind; readingL = converted.readingL;
    addedL = converted.addedL; otherUseL = converted.otherUseL; raw = converted.raw;
    if (!input.batchId && Array.isArray(point.batchIds) && point.batchIds.length === 1) input.batchId = point.batchIds[0];
  }
  const readAt = input.readAt ? new Date(String(input.readAt)) : new Date();
  if (!source) return NextResponse.json({ error: "Name the meter or tank." }, { status: 400 });
  if (readingL == null || !Number.isFinite(readingL) || readingL < 0) return NextResponse.json({ error: "Enter the reading in litres." }, { status: 400 });
  if ([addedL, otherUseL].some(v => v != null && (!Number.isFinite(v) || v < 0))) return NextResponse.json({ error: "Refill and other use must be zero or more litres." }, { status: 400 });
  if (!Number.isFinite(readAt.getTime()) || readAt.getTime() > Date.now() + 5 * 60000) return NextResponse.json({ error: "The reading time must be now or earlier." }, { status: 400 });
  const batchId = typeof input.batchId === "string" && input.batchId ? input.batchId : null;
  const penDenied = await penRecordDenied(session.user, { batchId }, true);
  if (penDenied) return penDenied;
  if (batchId && !(await prisma.batch.findFirst({ where: { id: batchId, farmId: currentFarmId() }, select: { id: true } }))) return NextResponse.json({ error: "Flock not found." }, { status: 404 });
  const submission = requireSubmissionKey(payload);
  if (submission.response) return submission.response;
  const earlier = await earlierSubmission(submission.key, "WaterReading", payload);
  if (earlier) return earlier;
  // Preserve retries of readings saved by the previous client-key-as-id implementation.
  const legacy = await prisma.waterReading.findFirst({ where: { id: "water:" + submission.key, farmId: currentFarmId() } });
  if (legacy) return NextResponse.json({ reading: legacy, repeated: true });
  const prev = await prisma.waterReading.findFirst({ where: { farmId: currentFarmId(), source, kind, readAt: { lt: readAt } }, orderBy: { readAt: "desc" } });
  const result = await createOnce(submission.key, "WaterReading", payload, (tx) => tx.waterReading.create({
    data: {
      farmId: currentFarmId(), batchId, source, kind, readingL,
      addedL: kind === "TANK" ? addedL : null, otherUseL: kind === "TANK" ? otherUseL : null, readAt,
      notes: [raw, typeof input.notes === "string" ? input.notes : null].filter(Boolean).join(" · ").slice(0, 300) || null,
      createdByUserId: session.user!.id,
    },
  })).catch((error) => {
    const response = submissionErrorResponse(error);
    if (response) return response;
    throw error;
  });
  if (result instanceof NextResponse) return result;
  const reading = result;
  const [interval] = !prev ? [null] : kind === "METER"
    ? meterUsage([{ at: prev.readAt, reading: Number(prev.readingL) }, { at: reading.readAt, reading: readingL }])
    : tankUsage([{ at: prev.readAt, levelL: Number(prev.readingL) }, { at: reading.readAt, levelL: readingL, addedL: addedL ?? 0, otherUseL: otherUseL ?? 0 }]);
  return NextResponse.json({ reading, usedSinceLast: interval ?? null, note: prev ? null : "First reading for this meter or tank. Water used is worked out from the next one." }, { status: 201 });
}
