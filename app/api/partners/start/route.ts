import { NextResponse } from "next/server";
import { accountCaptchaResponse, accountClientIp, accountFormOriginResponse, accountRateLimitResponse, readAccountForm } from "@/lib/account-form-security";
import { agridataEnabled } from "@/lib/agridata";
import { startPartnerEmail } from "@/lib/partner-accounts";
import { normaliseEmail } from "@/lib/partner-rules.mjs";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store, private" };
const SAME_ANSWER = "If this address can use the Flockence AgriData Studio, a link is on its way. It works once and expires in 15 minutes. Check your junk folder if it does not arrive.";

/** Step 1 of partner sign-in or joining: a work email. The answer is the same whether or not the address has access. */
export async function POST(request: Request) {
  if (!agridataEnabled()) return NextResponse.json({ error: "Not available." }, { status: 404, headers });
  const origin = accountFormOriginResponse(request);
  if (origin) return origin;
  const form = await readAccountForm(request);
  if (!form) return NextResponse.json({ error: "Enter your work email address." }, { status: 400, headers });
  const captcha = await accountCaptchaResponse(form.captchaToken, "login", request);
  if (captcha) return captcha;
  const busy = "Too many requests. Wait a few minutes and try again.";
  const ip = accountClientIp(request) || "unknown";
  const ipLimit = await accountRateLimitResponse("partner-start:ip:" + ip, 10, 15 * 60_000, busy);
  if (ipLimit) return ipLimit;
  const email = normaliseEmail(form.email);
  if (!email) return NextResponse.json({ error: "Enter your work email address, like name@agriculture.gov.bb." }, { status: 400, headers });
  const emailLimit = await accountRateLimitResponse("partner-start:email:" + email, 3, 15 * 60_000, busy);
  if (emailLimit) return emailLimit;
  const result = await startPartnerEmail(email);
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: 400, headers });
  return NextResponse.json({ message: SAME_ANSWER }, { headers });
}
