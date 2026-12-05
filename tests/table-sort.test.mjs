// Directive §53: sorting where supported, and rarely used row actions in one consistent menu while the everyday action
// stays visible. Sorting only runs on lists the page holds in full; a missing value always sorts last, never as 0.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sortRows, nextSort, ariaSort, isUnknown } from "../lib/table-sort.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("figures sort as numbers, words naturally, dates by time", () => {
  assert.deepEqual(sortRows([10, 9, 100], (v) => v, "asc"), [9, 10, 100]);
  assert.deepEqual(sortRows(["Pen 10", "pen 2", "Pen 1"], (v) => v, "asc"), ["Pen 1", "pen 2", "Pen 10"]);
  const d = (s) => new Date(s);
  assert.deepEqual(sortRows([d("2026-12-03"), d("2026-01-01"), d("2026-06-01")], (v) => v, "desc").map((x) => x.toISOString().slice(0, 10)), ["2026-12-03", "2026-06-01", "2026-01-01"]);
});

test("a value that is not known stays at the bottom both ways, and 0 is a real figure", () => {
  const rows = [{ n: null }, { n: 5 }, { n: 0 }, { n: undefined }, { n: Number.NaN }, { n: 12 }];
  assert.deepEqual(sortRows(rows, (r) => r.n, "asc").slice(0, 3).map((r) => r.n), [0, 5, 12]);
  assert.deepEqual(sortRows(rows, (r) => r.n, "desc").slice(0, 3).map((r) => r.n), [12, 5, 0]);
  for (const r of sortRows(rows, (r) => r.n, "desc").slice(3)) assert.ok(isUnknown(r.n));
  assert.equal(isUnknown(new Date("nope")), true);
  assert.equal(isUnknown(0), false);
});

test("ties keep the server's order and the input list is not changed", () => {
  const rows = [{ k: 1, id: "a" }, { k: 1, id: "b" }, { k: 0, id: "c" }];
  assert.deepEqual(sortRows(rows, (r) => r.k, "desc").map((r) => r.id), ["a", "b", "c"]);
  assert.deepEqual(rows.map((r) => r.id), ["a", "b", "c"]);
});

test("a new column starts in its natural direction; pressing it again reverses; only it carries aria-sort", () => {
  const s = nextSort(null, "live", "desc");
  assert.deepEqual(s, { key: "live", direction: "desc" });
  assert.deepEqual(nextSort(s, "live", "desc"), { key: "live", direction: "asc" });
  assert.deepEqual(nextSort(s, "name", "asc"), { key: "name", direction: "asc" });
  assert.equal(ariaSort(s, "live"), "descending");
  assert.equal(ariaSort(s, "name"), undefined);
});

test("the shared header and menu: a real button, aria-sort, and a More menu that closes with Escape", () => {
  const ds = read("components/ds/index.tsx");
  assert.match(ds, /export function SortHeader[^]*aria-sort=\{state\}[^]*<button type="button" className="ds-sort"/);
  assert.match(ds, /export function RowMenu[^]*aria-expanded=\{place !== null\}[^]*aria-controls=\{id\}/);
  assert.match(ds, /e\.key === "Escape"[^]*close\(true\)/, "Escape closes and returns focus to More");
  assert.match(ds, /if \(shown\.length === 0\) return null/, "no empty menu");
  assert.match(ds, /More<span className="sr-only"> actions for \{label\}<\/span>/, "each More says which row it is for");
  assert.match(ds, /sortValue\?: \(row: Row\) => SortValue/, "DataTable columns can sort too");
});

const SORTED = {
  "app/batches/page.tsx": ["flockSort", ["name", "live", "age", "harvest", "target"]],
  "app/inventory/page.tsx": ["stockSort", ["product", "quantity", "weight", "lot", "useBy", "cost"]],
  "app/reports/page.tsx": ["reportSort", ["batch", "cost", "sales", "profit", "fcr"]],
  "app/suppliers/page.tsx": ["supplierSort", ["name", "kind"]],
};

test("Flocks, Inventory stock, Batch profitability and Suppliers sort by their columns", () => {
  for (const [path, [name, columns]] of Object.entries(SORTED)) {
    const src = read(path);
    assert.match(src, new RegExp(`const ${name} ?= ?useTableSort\\(`), path);
    assert.match(src, new RegExp(`\\{${name}\\.rows\\.map\\(|= ?${name}\\.rows;`), path + " shows the sorted rows");
    for (const c of columns) assert.ok(src.includes(`<SortHeader sorting={${name}} column="${c}"`), `${path}: ${c}`);
  }
});

test("sorting only where the page holds the whole list: recent expenses (latest 100) stay newest first", () => {
  assert.match(read("app/api/expenses/route.ts"), /orderBy: \{ date: "desc" \}, take: 100/);
  assert.doesNotMatch(read("app/finances/page.tsx"), /useTableSort/);
  for (const api of ["app/api/inventory/route.ts", "app/api/reports/route.ts", "app/api/suppliers/route.ts"]) assert.doesNotMatch(read(api), /take:/, api);
  assert.doesNotMatch(read("app/api/batches/route.ts").replace(/layerStageEvents:[^\n]*/, ""), /take:/);
});

test("rarely used row actions sit under More; the everyday action stays visible", () => {
  const flocks = read("app/batches/page.tsx");
  assert.match(flocks, />Edit flock<\/button>/, "Edit stays a visible button");
  assert.match(flocks, /<RowMenu label=\{b\.name\} items=\{\[[^]*label:"Close flock"[^]*label:"Delete flock",danger:true/);
  assert.doesNotMatch(flocks, />Delete flock<\/button>|>Close flock<\/button>/);
  const suppliers = read("app/suppliers/page.tsx");
  assert.match(suppliers, />Edit<\/button>/);
  assert.match(suppliers, /<RowMenu label=\{s\.name\} items=\{\[\{ label: s\.active \? "Make inactive" : "Make active"/);
});
