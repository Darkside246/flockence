// Directive §50: consistent loading, empty and error states. A failed load says what went wrong with Try again; the
// empty message only shows once the records have arrived and there are none.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadList, loadStatus } from "../lib/page-load.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const reply = (status, body) => async () => ({ ok: status < 400, status, json: async () => (body === undefined ? Promise.reject(new Error("no body")) : body) });

test("a list arrives as a list", async () => {
  assert.deepEqual(await loadList("/x", "flocks", reply(200, [{ id: 1 }])), [{ id: 1 }]);
  assert.deepEqual(await loadList("/x", "flocks", reply(200, [])), [], "an empty farm is an empty list, not an error");
});

test("a failed request is an error with the server's own message, never an empty list", async () => {
  await assert.rejects(loadList("/x", "flocks", reply(401, { error: "Sign in to continue." })), /Sign in to continue\./);
  await assert.rejects(loadList("/x", "flocks", reply(500, undefined)), /Your flocks could not be loaded \(500\)\./);
  await assert.rejects(loadList("/x", "flocks", async () => { throw new TypeError("network"); }), /Check the connection/);
  await assert.rejects(loadList("/x", "reports", reply(200, { error: "odd" })), /Your reports could not be read/, "an answer that is not a list is not shown as one");
});

test("loading, ready and failed", () => {
  assert.equal(loadStatus(null, null), "loading");
  assert.equal(loadStatus([], null), "ready");
  assert.equal(loadStatus(null, "Sign in to continue."), "failed");
  assert.equal(loadStatus([], "x"), "failed");
});

test("Flocks, Inventory, Health, Planning and Reports use the shared states, and show empty only once loaded", () => {
  const pages = {
    "app/batches/page.tsx": /listStatus!=="ready"\?<LoadState [^]*?\/>:visibleBatches\.length===0\?/,
    "app/inventory/page.tsx": /loadState!=="ready"\?<LoadState [^]*?\/>:data\.length===0\?/,
    "app/planning/page.tsx": /status!=="ready"\?null:rows\.length===0\?/,
    "app/reports/page.tsx": /status!=="ready"\?null:data\.length===0\?/,
    "app/health/page.tsx": /tab==="overview"&&loaded&&/,
  };
  for (const [path, emptyOnlyWhenLoaded] of Object.entries(pages)) {
    const page = read(path);
    assert.match(page, /<LoadState /, path);
    assert.match(page, /loadList/, path);
    assert.match(page, emptyOnlyWhenLoaded, path);
  }
  assert.doesNotMatch(read("app/health/page.tsx"), /fetch\("\/api\/health\/cases"\)\.then\(r=>r\.json\(\)\),fetch/, "Health no longer reads an error as the list");
  assert.doesNotMatch(read("app/reports/page.tsx"), /fetch\("\/api\/reports"\)\.then\(r=>r\.json\(\)\)\.then\(setData\)/);
});

test("the shared state: a busy skeleton while loading, an alert with Try again when it failed", () => {
  const src = read("components/page-states.tsx");
  assert.match(src, /export function LoadState/);
  assert.match(src, /aria-busy="true" role="status"/);
  assert.match(src, /className="ds-error load-state" role="alert"[^]*Try again/);
});
