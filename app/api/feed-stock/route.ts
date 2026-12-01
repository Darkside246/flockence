import { NextResponse } from "next/server";
import { z } from "zod";
import { agridataAccess, agridataError, agridataHeaders, dateFrom } from "@/lib/agridata";
import { feedStoreReport, recordStockCount } from "@/lib/ledger-gaps";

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
  const input = schema.safeParse(await request.json().catch(() => null));
  const countedAt = input.success ? dateFrom(input.data.countedAt) : null;
  if (!input.success || !countedAt) return NextResponse.json({ error: "Say which feed, how much and when it was counted." }, { status: 400, headers: agridataHeaders });
  try {
    return NextResponse.json(await recordStockCount({ ...input.data, countedAt }, access.user.id), { status: 201, headers: agridataHeaders });
  } catch (error) { return agridataError(error); }
}
