// Phase 13 (directive §76–77): fixes from the before-and-after screenshot review, each kept by a test.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("a wide table scrolls inside its box; hidden headings cannot widen the page (Flocks on a tablet)", () => {
  assert.match(read("app/styles/components.css"), /\.ds-table-wrap \{ position: relative; overflow-x: auto;/);
  assert.match(read("app/styles/base.css"), /\.table-scroll, \.table-wrap \{ position: relative; max-width: 100%; overflow-x: auto;/);
});

test("Trace leaves out details that were not recorded instead of printing null", () => {
  assert.match(read("app/trace/page.tsx"), /filter\(\(\[k,v\]\)=>!\["entryLagHours"\]\.includes\(k\)&&v!=null&&v!==""\)/);
});

test("the record check for forms is not cached (farm-scoped read)", () => {
  const route = read("app/api/day-records/route.ts");
  assert.match(route, /const headers = \{ "Cache-Control": "private, no-store" \};/);
  const calls = route.match(/NextResponse\.json\([^\r\n]*/g) ?? [];
  assert.ok(calls.length >= 4);
  for (const call of calls) assert.match(call, /headers \}\);$/, call);
});
