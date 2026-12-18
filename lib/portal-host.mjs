/**
 * The partner and Government portal on its own address (for example https://portal.flockence.com).
 *
 * Switched on by PORTAL_URL. When it is unset nothing changes: the Studio stays at /studio on the main site.
 * When it is set:
 *  - On the portal host only the Studio, partner sign-in and the files they need are served. Every farm page and
 *    farm API answers 404 there, so the portal never shows or reaches the farm app.
 *  - "/" on the portal opens the Studio. Data stewards' sign-in pages go to the main site, because farm accounts keep
 *    their host-only cookie on the main site and never on the portal.
 *  - On the main site, partner sign-in pages move to the portal, so partner sessions live on the portal host only.
 *    Old emailed links (flockence.com/partners/continue#t=...) still work: browsers keep the "#" part on a redirect.
 *  - Writes are accepted from the portal's origin only for the portal's own API routes.
 *
 * Pure functions, tested in tests/portal-host.test.mjs. Used by middleware.ts and lib/request-origin.ts.
 */

const PORTAL_PAGES = ["/studio", "/partners"];
const PORTAL_APIS = ["/api/studio", "/api/partners"];
const PORTAL_FILES = ["/_next/", "/brand/", "/icons/"];
const PORTAL_SINGLE_FILES = new Set(["/favicon.ico", "/robots.txt"]);
/** Farm account pages a data steward may need from the portal's sign-in screen: sent to the main site. */
const MAIN_SITE_PAGES = new Set(["/login", "/forgot-password", "/reset-password"]);

const under = (path, prefix) => path === prefix || path.startsWith(prefix + "/");

/** A plain https origin (or http on localhost for development), otherwise null. */
export function originOf(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return null;
    if (url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** The main site's origin from APP_URL, read exactly as before this module existed (any parseable address). */
export function appOrigin(env = process.env) {
  try {
    const origin = new URL(env.APP_URL ?? "").origin;
    return origin && origin !== "null" ? origin : null;
  } catch {
    return null;
  }
}

/** Lower-case host (with port when not the default) from a Host header, or "". */
export function hostOf(value) {
  return typeof value === "string" ? value.trim().toLowerCase().replace(/\.$/, "") : "";
}

/** The portal's origin, or null when the portal is not configured or would clash with the main site. */
export function portalOrigin(env = process.env) {
  const portal = originOf(env.PORTAL_URL);
  if (!portal) return null;
  const app = appOrigin(env);
  return app && app === portal ? null : portal;
}

/** True when the request's Host header is the portal's host. */
export function isPortalHost(host, env = process.env) {
  const portal = portalOrigin(env);
  return portal !== null && hostOf(host) === new URL(portal).host;
}

/** Paths the portal serves. */
export function isPortalPath(path) {
  if (typeof path !== "string") return false;
  return PORTAL_PAGES.some((p) => under(path, p)) || PORTAL_APIS.some((p) => under(path, p))
    || PORTAL_FILES.some((p) => path.startsWith(p)) || PORTAL_SINGLE_FILES.has(path);
}

/** API routes that accept writes from the portal's origin. */
export function isPortalApiPath(path) {
  return typeof path === "string" && PORTAL_APIS.some((p) => under(path, p));
}

/**
 * What to do with a request, given its host and path.
 * Returns { action: "next" } | { action: "redirect", location } | { action: "not-found" }.
 * `search` is the query string including "?" (or "").
 */
export function portalDecision({ host, path, search = "", method = "GET" }, env = process.env) {
  const portal = portalOrigin(env);
  if (!portal) return { action: "next" };
  const query = typeof search === "string" && search.startsWith("?") ? search : "";
  const readOnly = method === "GET" || method === "HEAD";
  if (isPortalHost(host, env)) {
    if (path === "/") return { action: "redirect", location: `${portal}/studio${query}` };
    if (isPortalPath(path)) return { action: "next" };
    const app = appOrigin(env);
    if (app && readOnly && MAIN_SITE_PAGES.has(path)) return { action: "redirect", location: `${app}${path}${query}` };
    return { action: "not-found" };
  }
  // Main site: partner sign-in pages move to the portal. Partner API routes stay, so nothing in flight breaks.
  if (readOnly && under(path, "/partners")) return { action: "redirect", location: `${portal}${path}${query}` };
  return { action: "next" };
}

/**
 * Whether a request's Origin header is trusted for a write: the main site always, the portal only for its own API
 * routes. `path` is the request's path on this server.
 */
export function trustedOrigin(origin, path, env = process.env) {
  if (typeof origin !== "string" || !origin) return false;
  const app = appOrigin(env);
  if (app && origin === app) return true;
  const portal = portalOrigin(env);
  return portal !== null && origin === portal && isPortalApiPath(path);
}

/** The hostname a sign-in check (captcha) should expect for a request from this origin. */
export function expectedHostname(origin, path, env = process.env) {
  const portal = portalOrigin(env);
  if (portal && origin === portal && isPortalApiPath(path)) return new URL(portal).hostname;
  const app = appOrigin(env);
  return app ? new URL(app).hostname : null;
}

/** The address partner emails should link to: the portal when configured, otherwise the main site. */
export function partnerBaseUrl(env = process.env) {
  return portalOrigin(env) ?? appOrigin(env);
}
