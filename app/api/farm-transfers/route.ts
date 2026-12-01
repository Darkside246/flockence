import { NextResponse } from "next/server";
import { z } from "zod";
import { agridataAccess, agridataError, agridataHeaders, dateFrom } from "@/lib/agridata";
import { cancelTransfer, confirmTransferReturn, dispatchTransfer, listTransfers, receiveTransfer } from "@/lib/ledger-gaps";

/** This farm's transfers of birds and feed, each with what the other farm reports. */
export async function GET(request: Request) {
  const access = await agridataAccess(request, false);
  if (access.response) return access.response;
  return NextResponse.json({ transfers: await listTransfers() }, { headers: agridataHeaders });
}

const dispatch = z.object({
  kind: z.enum(["BIRDS", "FEED"]), date: z.string(), external: z.boolean().default(false), counterpartName: z.string().max(120).nullish(),
  submissionId: z.string().max(64).nullish(), notes: z.string().max(500).nullish(), batchId: z.string().max(128).optional(),
  quantity: z.number().positive(), unit: z.string().max(20).optional(), feedType: z.string().max(120).optional(), feedProductId: z.string().max(128).nullish(),
});

/** Send birds or feed to another farm (or record that they went outside Flockence). Gives a reference to pass on. */
export async function POST(request: Request) {
  const access = await agridataAccess(request, true);
  if (access.response) return access.response;
  const input = dispatch.safeParse(await request.json().catch(() => null));
  const date = input.success ? dateFrom(input.data.date) : null;
  if (!input.success || !date) return NextResponse.json({ error: "Say what was sent, how much and when." }, { status: 400, headers: agridataHeaders });
  try {
    const result = await dispatchTransfer({ ...input.data, date }, access.user.id);
    return NextResponse.json({ ...result, transfer: { ...result.transfer, quantity: Number(result.transfer.quantity) } }, { status: result.repeated ? 200 : 201, headers: agridataHeaders });
  } catch (error) { return agridataError(error); }
}

const answer = z.discriminatedUnion("action", [
  z.object({ action: z.literal("receive"), reference: z.string().max(20), date: z.string(), receivedQuantity: z.number().min(0), reason: z.string().max(40).nullish(), batchId: z.string().max(128).optional(), feedType: z.string().max(120).optional(), feedProductId: z.string().max(128).nullish(), notes: z.string().max(500).nullish() }),
  z.object({ action: z.literal("cancel"), reference: z.string().max(20), reason: z.string().min(3).max(300) }),
  z.object({ action: z.literal("confirm-return"), reference: z.string().max(20), quantity: z.number().int().positive(), date: z.string() }),
]);

/** Receive a transfer by its reference, cancel one this farm sent, or confirm birds sent back have arrived. */
export async function PATCH(request: Request) {
  const access = await agridataAccess(request, true);
  if (access.response) return access.response;
  const input = answer.safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "Check the transfer reference and the details." }, { status: 400, headers: agridataHeaders });
  try {
    const data = input.data;
    if (data.action === "cancel") return NextResponse.json(await cancelTransfer(data.reference, data.reason, access.user.id), { headers: agridataHeaders });
    const date = dateFrom(data.date);
    if (!date) return NextResponse.json({ error: "Enter a valid date." }, { status: 400, headers: agridataHeaders });
    if (data.action === "confirm-return") return NextResponse.json(await confirmTransferReturn(data.reference, data.quantity, date, access.user.id), { headers: agridataHeaders });
    const result = await receiveTransfer({ ...data, date }, access.user.id);
    return NextResponse.json(result, { status: result.repeated ? 200 : 201, headers: agridataHeaders });
  } catch (error) { return agridataError(error); }
}
