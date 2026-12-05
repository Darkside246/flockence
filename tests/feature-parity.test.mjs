// Directive §73 (feature parity): every page and API route in the recorded inventory (ROUTE_MAPPING.md) still exists
// as a page or route file, or as a page that redirects to its replacement; and each workspace row names where its
// routes went. Run with `npm test`. When a route is retired on purpose, the mapping must say where it went, and this
// test keeps that honest.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const mapping = readFileSync(new URL("docs/flockence-modernization/ROUTE_MAPPING.md", root), "utf8");
const paths = [...new Set([...mapping.matchAll(/`(\/[a-z0-9/-]*)`/g)].map((m) => m[1]))];

const fileFor = (p) => (p.startsWith("/api/") ? `app${p}/route.ts` : `app${p === "/" ? "" : p}/page.tsx`);

test("the route inventory is not empty", () => {
  assert.ok(paths.filter((p) => p.startsWith("/api/")).length >= 100, "API routes listed");
  assert.ok(paths.filter((p) => !p.startsWith("/api/")).length >= 40, "pages listed");
});

test("every page and API route in the inventory is still reachable", () => {
  const missing = paths.filter((p) => !existsSync(new URL(fileFor(p), root)) && !existsSync(new URL(fileFor(p).replace(/\.tsx?$/, ".js"), root)));
  assert.deepEqual(missing, [], "routes in ROUTE_MAPPING.md without a page or route file");
});

test("pages that were merged into another page redirect to it (old deep links keep working)", () => {
  for (const [old, target] of [["/house", "/housing"], ["/pens", "/housing"]]) {
    const src = readFileSync(new URL(fileFor(old), root), "utf8");
    assert.match(src, /redirect\(|router\.replace\(|location\.replace\(/, `${old} redirects`);
    assert.ok(src.includes(`"${target}`), `${old} goes to ${target}`);
  }
});

test("every workspace row says where its routes went and what happens to old links", () => {
  const rows = mapping.split("\n").filter((l) => /^\| (\d|–) \|/.test(l));
  assert.ok(rows.length >= 10, "nine workspaces plus Settings");
  for (const row of rows) {
    const cells = row.split("|").map((c) => c.trim());
    assert.ok(cells[3] && cells[3].includes("/"), `${cells[2]}: routes it absorbs`);
    assert.ok(cells[4], `${cells[2]}: deep-link rule`);
  }
});
