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

test("an empty wrapper in a form grid leaves no gap (Daily check: Flock and date on a phone)", () => {
  assert.match(read("app/styles/base.css"), /:is\(\.grid2, \.ds-form-grid\) > :is\(div, p, span, section\):empty \{ display: none; \}/);
});

test("Data quality's daily checks cover exactly the last 14 days, from midnight", () => {
  assert.match(read("lib/farm-data.ts"), /const since = new Date\(dayKey\(new Date\(now\.getTime\(\) - 13 \* DAY\)\) \+ "T00:00:00Z"\);/);
});

test("Finances: entry cards two by two on wide screens, the same height in a row", () => {
  const css = read("app/styles/components.css");
  assert.match(css, /\.finance-forms \{ display: grid; grid-template-columns: minmax\(0, 1fr\); gap: var\(--space-4\); align-items: stretch; \}/);
  assert.match(css, /@media \(min-width: 1100px\) \{ \.finance-forms \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \} \}/);
});

test("a lone button beside a field lines up with the field's box", () => {
  assert.match(read("app/styles/base.css"), /> div:not\(\.span-2\):has\(> :is\(button, \.button, \.ds-actions\):only-child\) > :is\(button, \.button, \.ds-actions\) \{ grid-row: 2; align-self: center;/);
});

test("the supplier picker lines up with the field beside it", () => {
  assert.match(read("app/farm-records.css"), /:is\(\.grid2, \.ds-form-grid\) > \.supplier-picker \{ grid-template-rows: subgrid;/);
  assert.match(read("components/supplier-picker.tsx"), /<div className="supplier-picker-extra">/, "Clear and the message share the hint row");
});

test("the sidebar Record activity button is filled, not styled as the Search box", () => {
  assert.match(read("app/styles/quick-log.css"), /\.nav-command-trigger \.record-activity-sidebar, \.record-activity-sidebar \{[^}]*background: var\(--ds-accent\)/);
});

test("the poultry theme's search-box style leaves the Record activity button alone", () => {
  assert.match(read("app/poultry-refinement.css"), /:is\(\.nav-command-trigger button:not\(\.record-activity-trigger\),/);
});
