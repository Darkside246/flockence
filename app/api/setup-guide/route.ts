import { NextResponse } from "next/server";
import { currentUserOrResponse } from "@/lib/current-user";
import { accountFormOriginResponse, accountRateLimitResponse } from "@/lib/account-form-security";
import { farmSetupGuide, guideAppUrl, mailableAddress } from "@/lib/setup-guide";
import { setupGuideEmail, setupGuideWhatsAppText } from "@/lib/setup-guide-rules.mjs";
import { sendSetupGuideEmail } from "@/lib/mail";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store" };

/** The setup guide for the signed-in user's farm: each step, whether it is done, and the next ones to do. */
export async function GET(request: Request) {
  const session = await currentUserOrResponse(request);
  if (session.response) return session.response;
  const { guide, farmName } = await farmSetupGuide();
  return NextResponse.json({ guide, whatsappText: setupGuideWhatsAppText(guide, farmName, guideAppUrl()) }, { headers });
}

/** Email the guide to the signed-in user (only to their own address). */
export async function POST(request: Request) {
  const session = await currentUserOrResponse(request);
  if (session.response) return session.response;
  const origin = accountFormOriginResponse(request);
  if (origin) return origin;
  const { id, email, farmId } = session.user;
  const limit = await accountRateLimitResponse("setup-guide-email:" + id, 3, 60 * 60_000, "The guide was sent recently. Try again later.");
  if (limit) return limit;
  if (!mailableAddress(email)) return NextResponse.json({ error: "Add an email address to your account first." }, { status: 400, headers });
  const { guide, farmName } = await farmSetupGuide();
  const sent = await sendSetupGuideEmail(email, setupGuideEmail(guide, farmName, guideAppUrl()), `flockence-setup-guide-${farmId}-${id}-${Date.now()}`);
  if (!sent) return NextResponse.json({ error: "Email is not available right now." }, { status: 503, headers });
  return NextResponse.json({ sent: true }, { headers });
}
