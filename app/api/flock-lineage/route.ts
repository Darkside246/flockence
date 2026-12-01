import { NextResponse } from "next/server";
import { z } from "zod";
import { agridataAccess, agridataError, agridataHeaders, dateFrom } from "@/lib/agridata";
import { recordLineage } from "@/lib/ledger-gaps";

const leg = z.object({ batchId: z.string().min(1).max(128), quantity: z.number().int().positive() });
const target = z.object({ existingBatchId: z.string().min(1).max(128).nullish(), name: z.string().max(120).optional(), house: z.string().max(120).nullish(), quantity: z.number().int().positive() });
const schema = z.object({ kind: z.enum(["SPLIT", "MERGE"]), date: z.string(), notes: z.string().max(500).optional(), sources: z.array(leg).min(1).max(20), targets: z.array(target).min(1).max(20) });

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
