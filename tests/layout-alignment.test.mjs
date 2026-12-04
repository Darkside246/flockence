// Owner standing rule (4 Dec 2026): keep things inline, uniform and symmetrical, always. Side-by-side fields share rows
// so a long label or a hint never pushes a box out of line, and the floating Record activity button never covers content.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("fields side by side share label, box and hint rows (subgrid); checkbox and radio labels keep one line", () => {
  const css = read("app/styles/base.css");
  assert.match(css, /:is\(\.grid2, \.ds-form-grid\) > \* \{ grid-row: span 3; \}/);
  assert.match(css, /:is\(\.grid2, \.ds-form-grid\) > label:not\(:has\(> input\[type="checkbox"\], > input\[type="radio"\]\)\) \{ grid-template-rows: subgrid;/);
});

test("pages leave room at the bottom for the floating Record activity button", () => {
  assert.match(read("app/styles/quick-log.css"), /body:has\(\.quicklog-fab\) \.shell \.main \{ padding-bottom:/);
});

test("the rule is written down for every future change", () => {
  const agents = read("AGENTS.md");
  assert.match(agents, /## Layout — owner standing rule, 4 December 2026/);
  assert.match(agents, /Keep things inline, uniform and symmetrical, always\./);
});
