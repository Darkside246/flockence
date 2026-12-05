// Directive §50: each listed page's header has one primary action (and at most one secondary) instead of a decorative
// badge, and every action leads to a section or tab that exists on that page.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { PAGE_ACTIONS } from "../lib/page-actions.mjs";
import { healthTabForHash } from "../lib/health-operations.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
/** The page's source plus the components it imports, where its sections live. */
const pageSource = (route) => {
  const page = read("app" + route + "/page.tsx");
  const parts = [...page.matchAll(/from "@\/components\/([a-z0-9/-]+)"/g)].map((m) => "components/" + m[1] + ".tsx").filter((f) => existsSync(new URL("../" + f, import.meta.url)));
  return page + parts.map(read).join("\n");
};

test("every action points at a section or tab that exists on its page", () => {
  for (const [route, a] of Object.entries(PAGE_ACTIONS)) {
    for (const [label, href] of [a.primary, a.secondary].filter(Boolean)) {
      const [path, hash] = href.split("#");
      assert.equal(path, route, label + " stays on its own page");
      const source = pageSource(route);
      // A section with that id, or a tab the page opens from the address (["round","Daily check"] on Operations).
      const ok = source.includes(`id="${hash}"`) || new RegExp(`\\["${hash}", ?"`).test(source) || (route === "/health" && healthTabForHash(hash));
      assert.ok(ok, `${route} has no section or tab for #${hash} (${label})`);
    }
  }
});

test("header actions are things to do, not views the workspace menu already lists", () => {
  // Labels are verbs (record, report, export, look up, add, start, send, count, set up): something to do, not a view.
  for (const [route, a] of Object.entries(PAGE_ACTIONS)) for (const act of [a.primary, a.secondary].filter(Boolean)) {
    assert.match(act[0], /^(Record|Report|Export|Look up|Add|Start|Send|Count|Set up)\b/, route + ": " + act[0]);
  }
  for (const route of ["/inventory", "/planning"]) assert.equal(PAGE_ACTIONS[route], undefined, route + ": all views, no header action");
});

test("the header shows the actions where the badge was, one primary each", () => {
  for (const route of Object.keys(PAGE_ACTIONS)) {
    const page = read("app" + route + "/page.tsx");
    const header = page.slice(page.indexOf('<header className="topbar">'), page.indexOf("</header>"));
    assert.match(header, new RegExp(`<PageActions path="${route}" />`), route);
    assert.doesNotMatch(header, /className="badge"/, route + " no longer has a decorative badge");
  }
  assert.match(read("components/page-actions.tsx"), /\{a\.secondary && <a className="button"[^]*<a className="button button-primary"/);
});

// §50, the rest of the workspace pages: one header structure everywhere (title, one-line description, then the
// registered actions), with no decorative badge or kicker above the title.
const WORKSPACE_PAGES = ["/account", "/batches", "/cameras", "/devices", "/farm-data", "/finances", "/health", "/health/tests", "/health/treatments",
  "/housing", "/inventory", "/layers", "/layers/packing", "/layers/performance", "/movements", "/operations", "/performance", "/planning",
  "/reports", "/settings/plan", "/suppliers", "/team", "/trace", "/vision", "/vision/reports", "/layers/[id]"];
const headerOf = (page) => { const start = page.search(/<header className="topbar/); return start < 0 ? "" : page.slice(start, page.indexOf("</header>", start)); };

test("every workspace page's header: a title, a description, and no badge or kicker", () => {
  for (const route of WORKSPACE_PAGES) {
    const header = headerOf(read("app" + route + "/page.tsx"));
    assert.ok(header, route + " has the standard header");
    assert.match(header, /<h1>/, route);
    assert.match(header, /<p>/, route + " has a one-line description");
    assert.doesNotMatch(header, /className="badge|hero-kicker/, route);
  }
});

test("a page with registered actions shows them through PageActions, not hand-made buttons", () => {
  for (const route of Object.keys(PAGE_ACTIONS)) assert.doesNotMatch(headerOf(read("app" + route + "/page.tsx")), /className="ds-actions"/, route);
});
