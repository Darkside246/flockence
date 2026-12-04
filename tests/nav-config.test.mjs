import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { WORKSPACES, BOTTOM_BAR, visibleWorkspaces, allDestinations, canManage } from "../lib/nav-config.mjs";

const labels = (session) => visibleWorkspaces(session).map((w) => w.label);
const hrefs = (session) => visibleWorkspaces(session).flatMap((w) => w.items.map(([, href]) => href));

test("nine farm workspaces plus Settings & administration, in the directive's order (§37)", () => {
  assert.deepEqual(WORKSPACES.map((w) => w.label), ["Overview", "Daily operations", "Flocks & housing", "Production", "Health & biosecurity",
    "Inventory & supplies", "Business & finances", "Intelligence & reports", "Farm monitoring", "Settings & administration"]);
});

test("every destination is listed once and has a page", () => {
  const all = allDestinations().map(([, href]) => href);
  assert.equal(new Set(all).size, all.length, "a destination is listed twice");
  for (const href of [...all, ...BOTTOM_BAR.map(([, h]) => h)]) {
    const page = new URL(`../app${href === "/" ? "" : href}/page.tsx`, import.meta.url);
    assert.ok(existsSync(page), "no page for " + href);
  }
});

test("Team only for owners and supervisors; Movements also needs the AgriData switch", () => {
  assert.equal(canManage("OWNER") && canManage("MANAGER"), true);
  assert.equal(canManage("WORKER") || canManage("READ_ONLY") || canManage(undefined), false);
  for (const role of ["WORKER", "READ_ONLY"]) {
    assert.ok(!hrefs({ role, agridata: true }).includes("/team"));
    assert.ok(!hrefs({ role, agridata: true }).includes("/movements"));
  }
  assert.ok(hrefs({ role: "MANAGER" }).includes("/team"));
  assert.ok(!hrefs({ role: "OWNER", agridata: false }).includes("/movements"));
  assert.ok(hrefs({ role: "OWNER", agridata: true }).includes("/movements"));
});

test("everyone keeps Settings and all nine workspaces; nothing is empty", () => {
  for (const role of ["OWNER", "MANAGER", "WORKER", "READ_ONLY"]) {
    assert.equal(labels({ role }).length, 10, role);
    assert.ok(hrefs({ role }).includes("/settings"), role);
    assert.ok(visibleWorkspaces({ role }).every((w) => w.items.length > 0));
  }
});

test("the sidebar, drawer, bottom bar and search use this one configuration", () => {
  const nav = readFileSync(new URL("../components/nav.tsx", import.meta.url), "utf8");
  assert.match(nav, /from "@\/lib\/nav-config\.mjs"/);
  assert.match(nav, /BOTTOM_BAR\.slice\(0, 3\)\.map\(/, "the bottom bar comes from the shared list (split around Record)");
  assert.ok(!/const groups\s*[:=]/.test(nav), "nav.tsx must not keep its own group list");
});
