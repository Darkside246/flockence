import { NextResponse } from "next/server";
import { z } from "zod";
import { agridataAccess, agridataError, agridataHeaders, dateFrom } from "@/lib/agridata";
import { feedStoreReport, recordStockCount } from "@/lib/ledger-gaps";
import { earlierSubmission, requireSubmissionKey, submissionErrorResponse } from "@/lib/submission";

/** Feed store reconciliation between physical counts. Periods without counts say "not reconciled", never zero. */
export async function GET(request: Request) {
  const access = await agridataAccess(request, false);
  if (access.response) return access.response;
  return NextResponse.json({ feeds: await feedStoreReport() }, { headers: agridataHeaders });
}

const schema = z.object({ feedType: z.string().min(1).max(120), feedProductId: z.string().max(128).nullish(), quantity: z.number().min(0), unit: z.string().max(20), countedAt: z.string(), reason: z.string().max(300).nullish() });

/** Record a physical count of feed in the store (kg, lb or bags of a stated size). */
export async function POST(request: Request) {
  const access = await agridataAccess(request, true);
  if (access.response) return access.response;
  const body = await request.json().catch(() => null);
  // Inventory fix 2: every save carries a retry key; a resend gets the first record back, never a second one.
  const submission = requireSubmissionKey(body, agridataHeaders); if (submission.response) return submission.response;
  const earlier = await earlierSubmission(submission.key, "FeedStockCount", body, agridataHeaders); if (earlier) return earlier;
  const input = schema.safeParse(body);
  const countedAt = input.success ? dateFrom(input.data.countedAt) : null;
  if (!input.success || !countedAt) return NextResponse.json({ error: "Say which feed, how much and when it was counted." }, { status: 400, headers: agridataHeaders });
  try {
    return NextResponse.json(await recordStockCount({ ...input.data, countedAt }, access.user.id, { key: submission.key, input: body }), { status: 201, headers: agridataHeaders });
  } catch (error) { return submissionErrorResponse(error, agridataHeaders) ?? agridataError(error); }
}
