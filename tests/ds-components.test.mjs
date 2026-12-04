// Flockence 2.0 Phase 5c (directive §51–§53): shared page parts. They reuse the existing design-system classes and the
// existing <dialog> pattern, show missing values as "Not known" (never 0), and the pilot page uses them.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NOT_KNOWN, formatDate, formatNumber, isNotKnown } from "../lib/ds-format.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("numbers: grouped, fixed decimals on request, unit after the value; missing is '—', never 0", () => {
  assert.equal(formatNumber(1234567, { locale: "en-US" }), "1,234,567");
  assert.equal(formatNumber(2.5, { digits: 2, unit: "kg", locale: "en-US" }), "2.50 kg");
  assert.equal(formatNumber(0, { unit: "birds", locale: "en-US" }), "0 birds", "a real zero stays zero");
  for (const missing of [null, undefined, NaN, Infinity]) assert.equal(formatNumber(missing, { unit: "kg" }), NOT_KNOWN);
});

test("dates read '3 Dec 2026' the same on every page; invalid or missing is '—'", () => {
  assert.equal(formatDate("2026-12-03", "en-GB"), "3 Dec 2026");
  assert.equal(formatDate(null), NOT_KNOWN);
  assert.equal(formatDate("not a date"), NOT_KNOWN);
});

test("isNotKnown marks null, undefined, non-finite numbers and '—', not 0 or empty text", () => {
  for (const v of [null, undefined, NaN, Infinity, NOT_KNOWN]) assert.equal(isNotKnown(v), true, String(v));
  for (const v of [0, "", "0", "abc"]) assert.equal(isNotKnown(v), false, JSON.stringify(v));
});

test("the shared parts render the existing ds-* classes and the existing dialog, not a second look", () => {
  const ds = read("components/ds/index.tsx");
  for (const cls of ["ds-page-header", "ds-empty", "ds-error", "ds-field", "ds-field-hint", "ds-field-error", "ds-table-wrap", "ds-table", "ds-actions"]) {
    assert.match(ds, new RegExp(`className="${cls}"`), cls);
  }
  assert.match(ds, /<dialog ref=\{ref\} className="ui-dialog ui-drawer"/, "the drawer is the app's native dialog");
  const css = read("app/styles/components.css");
  for (const cls of [".ds-page-header", ".ds-empty", ".ds-error", ".ds-field", ".ds-table"]) assert.ok(css.includes(cls + " {") || css.includes(cls + ","), cls);
});

test("accessibility: fields point at their hint and error, tables have captions and scroll by keyboard, errors are announced", () => {
  const ds = read("components/ds/index.tsx");
  assert.match(ds, /"aria-describedby"/);
  assert.match(ds, /"aria-invalid": error \? true : undefined/);
  assert.match(ds, /<label htmlFor=\{controlId\}>/);
  assert.match(ds, /<caption className=/);
  assert.match(ds, /role="region" aria-label=\{caption\} tabIndex=\{0\}/);
  assert.match(ds, /className="ds-error" role="alert"/);
  assert.match(ds, /scope="col"/);
  assert.match(ds, /scope="row"/);
  assert.match(read("app/styles/components.css"), /\.sr-only \{/);
});

test("pilot: the Farm data page uses the shared table, empty and error states instead of its own", () => {
  const page = read("app/farm-data/page.tsx");
  assert.match(page, /from "@\/components\/ds"/);
  assert.equal((page.match(/<DataTable /g) ?? []).length, 3);
  assert.doesNotMatch(page, /<table className="ds-table">/, "no hand-built tables left on the page");
  assert.doesNotMatch(page, /<p className="notice" role="alert">\{err\}<\/p>/);
  assert.match(page, /<ErrorState title=/);
});
