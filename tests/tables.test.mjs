// Directive §53: one table design language. Farm tables use the shared table (ds-table in a ds-table-wrap that scrolls on
// a phone), every header cell is scoped for screen readers, numbers line up on the right, and dates read the same way
// everywhere: a calendar date as "3 Dec 2026", a moment as "3 Dec 2026, 14:05".
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { formatDate, formatDateTime, NOT_KNOWN } from "../lib/ds-format.mjs";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const walk = (dir) => readdirSync(new URL(dir, root)).flatMap((f) => {
  const p = dir + "/" + f;
  if (statSync(new URL(p, root)).isDirectory()) return f === "api" || f === "studio" ? [] : walk(p);
  return p.endsWith(".tsx") ? [p] : [];
});
// Studio (the research catalogue) has its own st-table design for published statistics; it is not a farm page.
const FARM_FILES = [...walk("app"), ...walk("components")].filter((p) => !p.includes("/studio"));
const tablesIn = (src) => [...src.matchAll(/<table\b[^]*?<\/table>/g)].map((m) => m[0]);

test("farm tables use the shared table, never the older data-table style", () => {
  for (const path of FARM_FILES) {
    const src = read(path);
    assert.doesNotMatch(src, /className="data-table"|className="table-scroll"/, path);
    for (const t of tablesIn(src)) {
      if (path === "components/sensor-layout.tsx") continue; // a settings grid of inputs, not a record table
      assert.match(t, /^<table className=\{?"ds-table/, path);
    }
  }
});

test("every header cell in a farm table says whether it heads a column or a row", () => {
  for (const path of FARM_FILES) for (const t of tablesIn(read(path))) {
    for (const th of t.match(/<th\b[^>]*>/g) ?? []) assert.match(th, /scope=/, `${path}: ${th}`);
  }
});

test("tables show dates through the shared formats, not the browser's default", () => {
  for (const path of FARM_FILES) for (const t of tablesIn(read(path))) {
    assert.doesNotMatch(t, /new Date\([^)]*\)\.toLocale(Date)?String\(\)/, path);
  }
  for (const [path, fn] of [["app/batches/page.tsx", "formatDate"], ["app/finances/page.tsx", "formatDate"], ["app/inventory/page.tsx", "formatDate"],
    ["app/planning/page.tsx", "formatDate"], ["app/devices/page.tsx", "formatDateTime"], ["app/movements/page.tsx", "formatDateTime"],
    ["app/operations/page.tsx", "formatDateTime"], ["components/monitoring-operations.tsx", "formatDateTime"]]) assert.ok(read(path).includes(fn + "("), path);
});

test("a calendar date and a moment, each one way; missing is Not known, never a made-up date", () => {
  assert.match(formatDate("2026-12-03T00:00:00.000Z", "en-GB"), /^3 Dec 2026$/);
  assert.match(formatDateTime(new Date(2026, 11, 3, 14, 5), "en-GB"), /^3 Dec 2026,? 14:05$/);
  for (const bad of [null, undefined, "", "not a date"]) { assert.equal(formatDate(bad), NOT_KNOWN); assert.equal(formatDateTime(bad), NOT_KNOWN); }
});

test("number columns in the converted tables are right-aligned", () => {
  assert.match(read("components/vision-intelligence.tsx"), /<th scope="col" className="num">Placed<\/th>/);
  assert.match(read("components/flock-numbers.tsx"), /<th scope="col" className="num">Live<\/th>/);
  assert.match(read("app/page.tsx"), /<th scope="col" className="num">Value<\/th>/);
});
