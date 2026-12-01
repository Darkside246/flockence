import { NextResponse } from "next/server";
import { z } from "zod";
import { agridataAccess, agridataHeaders } from "@/lib/agridata";
import { SharingError, farmSharing, grantConsent, withdrawConsent } from "@/lib/data-sharing";

const fail = (error: unknown) => error instanceof SharingError
  ? NextResponse.json({ error: error.message }, { status: error.status, headers: agridataHeaders })
  : NextResponse.json({ error: "That could not be saved. Try again." }, { status: 503, headers: agridataHeaders });
const ownerOnly = () => NextResponse.json({ error: "Only the farm owner decides what the farm shares." }, { status: 403, headers: agridataHeaders });

/** The Data Sharing Centre: open programmes, this farm's consents and history, and who received what. */
export async function GET(request: Request) {
  const access = await agridataAccess(request, false);
  if (access.response) return access.response;
  return NextResponse.json(await farmSharing(), { headers: agridataHeaders });
}

const grant = z.object({ programmeId: z.string().min(1).max(128), datasets: z.array(z.string().max(40)).min(1).max(10), expiresAt: z.string().nullish() });

/** The owner agrees to share chosen datasets with a programme. */
export async function POST(request: Request) {
  const access = await agridataAccess(request, true);
  if (access.response) return access.response;
  if (access.user.role !== "OWNER") return ownerOnly();
  const input = grant.safeParse(await request.json().catch(() => null));
  const expiresAt = input.success && input.data.expiresAt ? new Date(input.data.expiresAt) : null;
  if (!input.success || (expiresAt && Number.isNaN(expiresAt.getTime()))) return NextResponse.json({ error: "Choose the programme and what to share." }, { status: 400, headers: agridataHeaders });
  try { return NextResponse.json(await grantConsent({ ...input.data, expiresAt }, access.user.id), { status: 201, headers: agridataHeaders }); } catch (error) { return fail(error); }
}

/** The owner stops sharing with a programme. */
export async function DELETE(request: Request) {
  const access = await agridataAccess(request, true);
  if (access.response) return access.response;
  if (access.user.role !== "OWNER") return ownerOnly();
  const input = z.object({ programmeId: z.string().min(1).max(128) }).safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "Choose the programme." }, { status: 400, headers: agridataHeaders });
  try { return NextResponse.json(await withdrawConsent(input.data.programmeId, access.user.id), { headers: agridataHeaders }); } catch (error) { return fail(error); }
}

