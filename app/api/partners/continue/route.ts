import { NextResponse } from "next/server";
import { accountClientIp, accountFormOriginResponse, accountRateLimitResponse, readAccountForm } from "@/lib/account-form-security";
import { agridataEnabled } from "@/lib/agridata";
import { completePartnerLink, partnerCookie } from "@/lib/partner-accounts";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store, private" };

/** Step 2: the button on the link page. Spends the link once, then signs in or records the join request. */
export async function POST(request: Request) {
  if (!agridataEnabled()) return NextResponse.json({ error: "Not available." }, { status: 404, headers });
  const origin = accountFormOriginResponse(request);
  if (origin) return origin;
  const limit = await accountRateLimitResponse("partner-link:ip:" + (accountClientIp(request) || "unknown"), 30, 15 * 60_000, "Too many attempts. Wait a few minutes.");
  if (limit) return limit;
  const form = await readAccountForm(request);
  if (typeof form?.token !== "string") return NextResponse.json({ error: "This link is not complete. Open it again from the email." }, { status: 400, headers });
  const result = await completePartnerLink(form.token, form.name);
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status, headers });
  if ("pending" in result) return NextResponse.json({ pending: true, organisation: result.organisation }, { headers });
  return NextResponse.json({ signedIn: true, next: "/studio" }, { headers: { ...headers, "Set-Cookie": partnerCookie(result.session.token, result.session.maxAge) } });
}
