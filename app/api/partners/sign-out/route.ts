import { NextResponse } from "next/server";
import { partnerCookie, signOutPartner } from "@/lib/partner-accounts";
import { isTrustedAppOrigin } from "@/lib/request-origin";

export const runtime = "nodejs";

/** Ends this partner session on the server and clears the cookie. */
export async function POST(request: Request) {
  if (process.env.APP_URL && !isTrustedAppOrigin(request)) return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403 });
  await signOutPartner(request);
  return NextResponse.json({ signedOut: true }, { headers: { "Cache-Control": "no-store, private", "Set-Cookie": partnerCookie("", 0) } });
}
