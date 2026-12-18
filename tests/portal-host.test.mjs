import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  appOrigin, expectedHostname, isPortalHost, partnerBaseUrl, portalDecision, portalOrigin, trustedOrigin,
} from "../lib/portal-host.mjs";

const ON = { APP_URL: "https://flockence.com", PORTAL_URL: "https://portal.flockence.com" };
const OFF = { APP_URL: "https://flockence.com" };
const onPortal = (path, extra = {}) => portalDecision({ host: "portal.flockence.com", path, ...extra }, ON);
const onMain = (path, extra = {}) => portalDecision({ host: "flockence.com", path, ...extra }, ON);

test("without PORTAL_URL nothing changes", () => {
  assert.equal(portalOrigin(OFF), null);
  for (const path of ["/", "/studio", "/partners", "/batches", "/api/batches"]) {
    assert.deepEqual(portalDecision({ host: "flockence.com", path }, OFF), { action: "next" });
    assert.deepEqual(portalDecision({ host: "portal.flockence.com", path }, OFF), { action: "next" });
  }
  assert.equal(partnerBaseUrl(OFF), "https://flockence.com");
});

test("a portal address that is not https, has credentials, or equals the main site is ignored", () => {
  assert.equal(portalOrigin({ ...ON, PORTAL_URL: "http://portal.flockence.com" }), null);
  assert.equal(portalOrigin({ ...ON, PORTAL_URL: "https://a:b@portal.flockence.com" }), null);
  assert.equal(portalOrigin({ ...ON, PORTAL_URL: "https://flockence.com/portal" }), null);
  assert.equal(portalOrigin({ ...ON, PORTAL_URL: "not a url" }), null);
  assert.equal(portalOrigin({ APP_URL: "http://localhost:3000", PORTAL_URL: "http://localhost:3001" }), "http://localhost:3001");
});

test("the portal host is matched exactly, ignoring case and a trailing dot", () => {
  assert.equal(isPortalHost("portal.flockence.com", ON), true);
  assert.equal(isPortalHost("PORTAL.flockence.com.", ON), true);
  assert.equal(isPortalHost("flockence.com", ON), false);
  assert.equal(isPortalHost("portal.flockence.com.evil.test", ON), false);
  assert.equal(isPortalHost(null, ON), false);
});

test("the portal serves the Studio, partner sign-in and their files", () => {
  for (const path of ["/studio", "/studio/explorer", "/studio/topic/feed", "/partners", "/partners/continue",
    "/api/studio/query", "/api/studio/dashboards", "/api/partners/start", "/_next/static/chunks/a.js", "/brand/logo.svg",
    "/icons/icon-192.png", "/favicon.ico", "/robots.txt"]) {
    assert.deepEqual(onPortal(path), { action: "next" }, path);
  }
});

test("the portal opens the Studio at its root", () => {
  assert.deepEqual(onPortal("/"), { action: "redirect", location: "https://portal.flockence.com/studio" });
  assert.deepEqual(onPortal("/", { search: "?scope=DEMO" }), { action: "redirect", location: "https://portal.flockence.com/studio?scope=DEMO" });
});

test("no farm page, farm API or farm file is reachable on the portal", () => {
  for (const path of ["/batches", "/operations", "/finances", "/settings", "/team", "/vision", "/cameras",
    "/api/batches", "/api/finance-overview", "/api/auth/login", "/api/cameras/x", "/api/integrations/oriya/provision",
    "/sw.js", "/offline.html", "/manifest.webmanifest", "/studios", "/partnersx", "/api/studiox", "/design-system", "/platform"]) {
    assert.deepEqual(onPortal(path), { action: "not-found" }, path);
  }
});

test("steward sign-in pages on the portal go to the main site; writes to them do not", () => {
  assert.deepEqual(onPortal("/login", { search: "?next=%2Fstudio" }), { action: "redirect", location: "https://flockence.com/login?next=%2Fstudio" });
  assert.deepEqual(onPortal("/forgot-password"), { action: "redirect", location: "https://flockence.com/forgot-password" });
  assert.deepEqual(onPortal("/login", { method: "POST" }), { action: "not-found" });
});

test("on the main site partner sign-in pages move to the portal; the Studio and farm app stay", () => {
  assert.deepEqual(onMain("/partners"), { action: "redirect", location: "https://portal.flockence.com/partners" });
  assert.deepEqual(onMain("/partners/continue"), { action: "redirect", location: "https://portal.flockence.com/partners/continue" });
  for (const path of ["/", "/studio", "/batches", "/api/partners/start", "/api/studio/query"]) assert.deepEqual(onMain(path), { action: "next" }, path);
  assert.deepEqual(onMain("/partners", { method: "POST" }), { action: "next" });
});

test("writes are trusted from the main site everywhere, and from the portal only on portal APIs", () => {
  assert.equal(trustedOrigin("https://flockence.com", "/api/batches", ON), true);
  assert.equal(trustedOrigin("https://flockence.com", "/api/studio/query", ON), true);
  assert.equal(trustedOrigin("https://portal.flockence.com", "/api/studio/dashboards", ON), true);
  assert.equal(trustedOrigin("https://portal.flockence.com", "/api/partners/start", ON), true);
  assert.equal(trustedOrigin("https://portal.flockence.com", "/api/batches", ON), false);
  assert.equal(trustedOrigin("https://portal.flockence.com", "/api/auth/login", ON), false);
  assert.equal(trustedOrigin("https://portal.flockence.com", "/api/studio/query", OFF), false);
  assert.equal(trustedOrigin("https://evil.test", "/api/studio/query", ON), false);
  assert.equal(trustedOrigin(null, "/api/studio/query", ON), false);
  assert.equal(trustedOrigin("", "/api/studio/query", { PORTAL_URL: "https://portal.flockence.com" }), false);
});

test("the main site's origin is read as before, including test addresses", () => {
  assert.equal(appOrigin({ APP_URL: "http://flockence.test" }), "http://flockence.test");
  assert.equal(trustedOrigin("http://flockence.test", "/api/batches", { APP_URL: "http://flockence.test" }), true);
  assert.equal(appOrigin({}), null);
});

test("the sign-in check expects the host the form was sent from", () => {
  assert.equal(expectedHostname("https://portal.flockence.com", "/api/partners/start", ON), "portal.flockence.com");
  assert.equal(expectedHostname("https://flockence.com", "/api/auth/login", ON), "flockence.com");
  assert.equal(expectedHostname("https://portal.flockence.com", "/api/auth/login", ON), "flockence.com");
  assert.equal(expectedHostname(null, "", {}), null);
});

test("partner emails link to the portal when it is configured", () => {
  assert.equal(partnerBaseUrl(ON), "https://portal.flockence.com");
});

test("the middleware applies the portal decision before anything else", () => {
  const source = readFileSync(new URL("../middleware.ts", import.meta.url), "utf8");
  const decision = source.indexOf("portalDecision(");
  assert.ok(decision > 0);
  assert.ok(decision < source.indexOf("FLOCKENCE_ORIYA_ONLY"));
  assert.ok(decision < source.indexOf("NextResponse.next()"));
});

test("origin checks and partner links go through the portal rules", () => {
  assert.match(readFileSync(new URL("../lib/request-origin.ts", import.meta.url), "utf8"), /trustedOrigin\(/);
  assert.match(readFileSync(new URL("../lib/partner-accounts.ts", import.meta.url), "utf8"), /partnerBaseUrl\(\)/);
  assert.match(readFileSync(new URL("../app/api/partners/start/route.ts", import.meta.url), "utf8"), /accountCaptchaResponse\([^)]*request\)/);
});
