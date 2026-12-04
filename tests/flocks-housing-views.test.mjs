import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const flocks = read("app/batches/page.tsx");
const detail = read("components/flock-detail.tsx");
const housing = read("app/housing/page.tsx");

test("active and past flocks are two lists, and past flocks keep their history", () => {
  assert.match(flocks, /const isPast=\(b:Batch\)=>\["CLOSED","SLAUGHTERED"\]\.includes\(b\.status\)/);
  assert.match(flocks, /aria-selected=\{view==="active"\}[^]*Active \(\{activeCount\}\)/);
  assert.match(flocks, /aria-selected=\{view==="past"\}[^]*Past \(\{pastCount\}\)/);
  assert.doesNotMatch(flocks, /Include completed flocks/);
});

test("each flock opens a detail view with identity, population, location, source and plan", () => {
  assert.match(flocks, /<button type="button" className="flock-open" onClick=\{\(\)=>setViewing\(b\)\}/);
  for (const heading of ["Birds and location", "Where the flock came from", "Harvest plan"]) assert.ok(detail.includes(heading), heading);
  for (const field of ["Breed", "Strain or line", "Hatchery or source", "Source lot", "Placement quality", "Hatch date", "Placed on", "Price per chick", "Target harvest age", "Target live weight"]) assert.ok(detail.includes(`"${field}"`), field);
  assert.match(detail, /flockLocation\(/, "location from the flock records");
  assert.match(detail, /"Not known: " \+ \(flock\.liveBirdCountError/, "unknown live birds are never 0");
  assert.match(detail, /const NOT_RECORDED = "Not recorded"/);
});

test("the detail view changes nothing itself: edit, mortality, close and typed-confirm delete stay where they were", () => {
  assert.doesNotMatch(detail, /fetch\(/);
  assert.match(flocks, /onEdit=\{id=>\{const b=batches\.find\(x=>x\.id===id\);setViewing\(null\);if\(b\)setEditing\(b\)\}\}/);
  assert.match(flocks, /onRecordMortality=\{recordMortalityFor\}/);
  assert.match(flocks, /setMort\(m=>\(\{\.\.\.m,batchId:id\}\)\)/, "the mortality shortcut fills in the flock");
  assert.match(flocks, /<TypeToConfirm open=\{deleting!==null\}/, "deletion keeps the typed confirmation");
  assert.match(flocks, /Start a new flock/);
});

test("pen setup is grouped by equipment, with every field kept", () => {
  const legends = [...housing.matchAll(/<fieldset className="pen-group"><legend>([^<]+)<\/legend>/g)].map((m) => m[1]);
  assert.deepEqual(legends, ["House and size", "Feeders", "Drinkers", "Ventilation", "Heating", "Water storage"]);
  for (const f of ["Housing mode", "Orientation", "Length (m)", "Width (m)", "Feeder pans", "Pan diameter (cm)", "Nipples", "Bell drinkers", "Fans", "Fan capacity (m³/h)", "Heat sources", "Water tank (L)", "Notes<textarea"]) assert.ok(housing.includes(f), f);
});
