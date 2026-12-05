// Directive §52: "Place units next to numerical controls." Number fields whose label did not say what was counted or
// measured now show the unit beside the box, and the unit stays in line with neighbouring fields (owner's layout rule).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const FIELDS = [
  ["app/operations/page.tsx", "Number", '"birds"'],
  ["app/operations/page.tsx", "Dead on arrival", '"birds"'],
  ["components/slaughter-form.tsx", "Dead on arrival", '"birds"'],
  ["components/slaughter-form.tsx", "Refused alive by the processor", '"birds"'],
  ["components/health/case-board.tsx", "Deaths so far", '"birds"'],
  ["app/layers/page.tsx", "Cracked / broken", '"eggs"'],
  ["app/layers/page.tsx", "Kept for the house", '"eggs"'],
  ["app/layers/page.tsx", "Set for hatching", '"eggs"'],
  ["app/farm-setup/page.tsx", "Length", '{pen.unit === "m" ? "m" : "ft"}'],
  ["app/farm-setup/page.tsx", "Width", '{pen.unit === "m" ? "m" : "ft"}'],
  ["app/settings/page.tsx", "Latitude", '"°"'],
  ["app/settings/page.tsx", "Longitude", '"°"'],
];

test("each of these number fields shows its unit right after the box", () => {
  for (const [path, label, unit] of FIELDS) {
    assert.ok(read(path).includes(`>${label}<Unit unit=${unit}><input`), `${path}: ${label}`);
  }
  assert.match(read("app/layers/page.tsx"), /\{gradeLabels\[grade\]\}\s*<Unit unit="eggs"><input/, "egg grades are counted in eggs");
});

test("the unit part matches FormField's and lines up with fields beside it", () => {
  assert.match(read("components/ds/index.tsx"), /export function Unit[^]*className="ds-field-control"[^]*className="ds-field-unit"/);
  assert.match(read("app/styles/base.css"), /> label > :is\(input, select, textarea, \.auth-password, \.ds-field-control\) \{ align-self: start; \}/);
});
