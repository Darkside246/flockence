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
      const ok = source.includes(`id="${hash}"`) || (route === "/health" && healthTabForHash(hash));
      assert.ok(ok, `${route} has no section or tab for #${hash} (${label})`);
    }
  }
});

test("header actions are things to do, not views the workspace menu already lists", () => {
  // Labels are verbs (record, report, export, look up, add): something to do, not a view to go to.
  for (const [route, a] of Object.entries(PAGE_ACTIONS)) for (const act of [a.primary, a.secondary].filter(Boolean)) {
    assert.match(act[0], /^(Record|Report|Export|Look up|Add)\b/, route + ": " + act[0]);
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
