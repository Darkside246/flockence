import { NextResponse } from "next/server";
import { currentUserOrResponse, currentUserOrRoleResponse } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { currentFarmId, ensureFarm } from "@/lib/operations";
import { penRecordDenied } from "@/lib/pen-access";
import { claimSubmission, createOnce, earlierSubmission, keepSubmission, requireSubmissionKey, submissionErrorResponse } from "@/lib/submission";

export async function GET(request: Request) {
  const session = await currentUserOrResponse(request);
  if (session.response) return session.response;
  await ensureFarm();
  return NextResponse.json(await prisma.healthObservation.findMany({ where: { farmId: currentFarmId() }, orderBy: { observedAt: "desc" }, take: 200, include: { batch: true, healthCase: true } }));
}

export async function POST(request: Request) {
  const session = await currentUserOrRoleResponse(request);
  if (session.response) return session.response;
  try {
    await ensureFarm();
    const input = await request.json();
    // Inventory fix 2: every save carries a retry key; a resend gets the first record back, never a second one.
    const submission = requireSubmissionKey(input); if (submission.response) return submission.response;
    const earlier = await earlierSubmission(submission.key, "HealthObservation", input); if (earlier) return earlier;
    if (!input.symptom || !input.observedAt) return NextResponse.json({ error: "Symptom and observation date are required." }, { status: 400 });
    const penDenied = await penRecordDenied(session.user, { batchId: typeof input.batchId === "string" ? input.batchId : null });
    if (penDenied) return penDenied;
    const observation = await createOnce(submission.key, "HealthObservation", input, (tx) => tx.healthObservation.create({ data: { farmId: currentFarmId(), batchId: input.batchId || null, healthCaseId: input.healthCaseId || null, observedAt: new Date(input.observedAt), symptom: input.symptom, category: input.category || null, affectedCount: Math.max(1, Number(input.affectedCount || 1)), severity: input.severity || "MODERATE", notes: input.notes || null, temperatureC: input.temperatureC === undefined || input.temperatureC === "" ? null : Number(input.temperatureC), humidityPercent: input.humidityPercent === undefined || input.humidityPercent === "" ? null : Number(input.humidityPercent), waterChange: typeof input.waterChange === "boolean" ? input.waterChange : null, feedChange: typeof input.feedChange === "boolean" ? input.feedChange : null, ventilationIssue: typeof input.ventilationIssue === "boolean" ? input.ventilationIssue : null, beddingIssue: typeof input.beddingIssue === "boolean" ? input.beddingIssue : null, imageUrl: input.imageUrl || null } }));
    return NextResponse.json(observation, { status: 201 });
  } catch (error) { const keyed = submissionErrorResponse(error); if (keyed) return keyed; return NextResponse.json({ error: error instanceof Error ? error.message : "Could not record observation." }, { status: 400 }); }
}
