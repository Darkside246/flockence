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

test("Record activity is part of the navigation, never floating over a page", () => {
  const css = read("app/styles/quick-log.css"), nav = read("components/nav.tsx");
  assert.doesNotMatch(css, /position: fixed/, "no floating button");
  assert.match(nav, /<RecordActivity placement="sidebar"\/>/);
  assert.match(nav, /BOTTOM_BAR\.slice\(0, 3\)[\s\S]*<RecordActivity placement="bar"\/>[\s\S]*BOTTOM_BAR\.slice\(3\)/, "in the middle of the phone's bottom bar");
  assert.match(read("components/record-activity.tsx"), /createPortal\(<div className="command-backdrop"[\s\S]*document\.body\)/, "the dialog opens above everything");
  assert.match(read("app/styles/shell.css"), /\.bottom-nav \{\s*display: grid; grid-auto-flow: column; grid-auto-columns: minmax\(0, 1fr\);/);
});

test("the rule is written down for every future change", () => {
  const agents = read("AGENTS.md");
  assert.match(agents, /## Layout — owner standing rule, 4 December 2026/);
  assert.match(agents, /Keep things inline, uniform and symmetrical, always\./);
});
