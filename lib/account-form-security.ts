import { isIP } from "node:net";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { expectedHostname } from "@/lib/portal-host.mjs";
import { isTrustedAppOrigin } from "@/lib/request-origin";
import { accountCaptchaSiteKey, verifySignupCaptcha, type CaptchaAction } from "@/lib/signup-captcha";

export function accountClientIp(request: Request) {
  const ip = request.headers.get("x-real-ip")?.trim() ?? "";
  return isIP(ip) ? ip : "";
}

function refuse(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export function accountFormOriginResponse(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
    return refuse("Submit this form from Flockence.", 415);
  }
  if ((process.env.APP_URL || accountCaptchaSiteKey() !== null) && !isTrustedAppOrigin(request)) {
    return refuse("Submit this form from the Flockence website.", 403);
  }
  return null;
}

/** `request`, when given, lets a form on the partner portal be checked against the portal's own hostname. */
export async function accountCaptchaResponse(token: unknown, action: CaptchaAction, request?: Request) {
  if (accountCaptchaSiteKey() === null) return null;
  let path = "";
  try { path = request ? new URL(request.url).pathname : ""; } catch { /* main site */ }
  const hostname = expectedHostname(request?.headers.get("origin") ?? null, path);
  if (!hostname) return refuse("Account security check is temporarily unavailable.", 503);
  const status = await verifySignupCaptcha(token, hostname, action);
  if (status === "unavailable") return refuse("Account security check is temporarily unavailable.", 503);
  if (status === "rejected") return refuse("Could not verify the security check. Please try again.", 400);
  return null;
}

// Account forms carry short strings. Avoid buffering uploads under the larger camera proxy limit.
export async function readAccountForm(request: Request, limit = 16 * 1024): Promise<Record<string, unknown> | null> {
  const reader = request.body?.getReader();
  if (!reader) return null;
  try {
    let length = 0;
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
    const value: unknown = JSON.parse(text + decoder.decode());
    return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function accountRateLimitResponse(key: string, limit: number, windowMs: number, error: string) {
  const result = await checkRateLimit(key, limit, windowMs);
  if (result.allowed) return null;
  return NextResponse.json({ error, retryAfterSeconds: result.retryAfterSeconds }, {
    status: 429,
    headers: { "Retry-After": String(result.retryAfterSeconds), "Cache-Control": "no-store" },
  });
}
