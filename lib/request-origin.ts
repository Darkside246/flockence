import { trustedOrigin } from "@/lib/portal-host.mjs";

function pathOf(request: Request) {
  try { return new URL(request.url).pathname; } catch { return ""; }
}

/**
 * Origin supplied by the browser for changes to an account: the main site (APP_URL), or the partner portal
 * (PORTAL_URL) for the portal's own API routes only (lib/portal-host.mjs).
 */
export function isTrustedAppOrigin(request: Request) {
  return trustedOrigin(request.headers.get("origin"), pathOf(request));
}
