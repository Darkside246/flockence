import { NextResponse } from "next/server";
import { z } from "zod";
import { agridataAccess, agridataError, agridataHeaders, dateFrom } from "@/lib/agridata";
import { listLineages, recordLineage, reverseLineage } from "@/lib/ledger-gaps";

const leg = z.object({ batchId: z.string().min(1).max(128), quantity: z.number().int().positive() });
const target = z.object({ existingBatchId: z.string().min(1).max(128).nullish(), name: z.string().max(120).optional(), house: z.string().max(120).nullish(), quantity: z.number().int().positive() });
const schema = z.object({ kind: z.enum(["SPLIT", "MERGE"]), date: z.string(), notes: z.string().max(500).optional(), sources: z.array(leg).min(1).max(20), targets: z.array(target).min(1).max(20) });

/** Recent splits and merges, and whether each can still be reversed. */
export async function GET(request: Request) {
  const access = await agridataAccess(request, false);
  if (access.response) return access.response;
  return NextResponse.json({ lineages: await listLineages() }, { headers: agridataHeaders });
}

/** Reverse a split or merge while nothing was recorded on its flocks since. */
export async function PATCH(request: Request) {
  const access = await agridataAccess(request, true);
  if (access.response) return access.response;
  const input = z.object({ lineageId: z.string().min(1).max(128), reason: z.string().min(3).max(300) }).safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "Choose the split or merge and say why it is being reversed." }, { status: 400, headers: agridataHeaders });
  try { return NextResponse.json(await reverseLineage(input.data.lineageId, input.data.reason, access.user.id), { headers: agridataHeaders }); } catch (error) { return agridataError(error); }
}

/** Split one flock into others, or merge flocks into one. Birds are moved, never created or removed. */
export async function POST(request: Request) {
  const access = await agridataAccess(request, true);
  if (access.response) return access.response;
  const input = schema.safeParse(await request.json().catch(() => null));
  const date = input.success ? dateFrom(input.data.date) : null;
  if (!input.success || !date) return NextResponse.json({ error: "Choose the flocks, the birds moved and the date." }, { status: 400, headers: agridataHeaders });
  try {
    return NextResponse.json(await recordLineage({ ...input.data, date }, access.user.id), { status: 201, headers: agridataHeaders });
  } catch (error) { return agridataError(error); }
}
