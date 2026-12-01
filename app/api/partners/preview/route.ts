import { NextResponse } from "next/server";
import { accountClientIp, accountFormOriginResponse, accountRateLimitResponse, readAccountForm } from "@/lib/account-form-security";
import { agridataEnabled } from "@/lib/agridata";
import { previewPartnerLink } from "@/lib/partner-accounts";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store, private" };

/** What an emailed link is for, before its button is pressed. Never spends the link. */
export async function POST(request: Request) {
  if (!agridataEnabled()) return NextResponse.json({ error: "Not available." }, { status: 404, headers });
  const origin = accountFormOriginResponse(request);
  if (origin) return origin;
  const limit = await accountRateLimitResponse("partner-link:ip:" + (accountClientIp(request) || "unknown"), 30, 15 * 60_000, "Too many attempts. Wait a few minutes.");
  if (limit) return limit;
  const form = await readAccountForm(request);
  const link = typeof form?.token === "string" ? await previewPartnerLink(form.token) : null;
  if (!link) return NextResponse.json({ error: "This link has expired or has already been used. Ask for a new one." }, { status: 410, headers });
  return NextResponse.json({ link }, { headers });
}
