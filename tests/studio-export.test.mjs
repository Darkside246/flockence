import test from "node:test";
import assert from "node:assert/strict";
import { checkQuery, runQuery, runWithComparison } from "../lib/studio-rules.mjs";
import { columnName, crc32, sheetNames, writeXlsx } from "../lib/xlsx-writer.mjs";
import { exportFileName, PARISH_ISO, tidyCsv, tidyRows, TIDY_COLUMNS, timePeriod, toCsv, toJson, toXlsx, wideTable } from "../lib/studio-export.mjs";

const NOW = new Date("2026-12-01T12:00:00Z");
const OLD = { from: "2025-01-01", to: "2025-03-31" };
function rows(n, period, values, extra = () => ({})) {
  const out = [];
  for (let d = Date.parse(period.from + "T00:00:00Z"); d <= Date.parse(period.to + "T00:00:00Z"); d += 86_400_000) {
    const day = new Date(d).toISOString().slice(0, 10);
    for (let i = 0; i < n; i++) out.push({ farmId: `f${i}`, day, parish: "Saint Philip", production: "Broiler", ...values(i), ...extra(i) });
  }
  return out;
}
const q = (over = {}) => checkQuery({ measure: "losses", period: OLD, grain: "month", groupBy: null, ...over }).query;
const ctx = { title: "Losses brief", scope: "INTERNAL", scopeLabel: "All farms (steward dry run)", demo: false, generatedAt: "2026-12-01T12:00:00Z", methodologyVersion: "2026.12-1" };

/** Reads a stored zip back: [{ name, data }], checking each CRC. */
function unzip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = [];
  let at = 0;
  while (view.getUint32(at, true) === 0x04034b50) {
    const method = view.getUint16(at + 8, true), crc = view.getUint32(at + 14, true), size = view.getUint32(at + 18, true), nameLen = view.getUint16(at + 26, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 30, at + 30 + nameLen));
    const data = bytes.subarray(at + 30 + nameLen, at + 30 + nameLen + size);
    assert.equal(method, 0);
    assert.equal(crc32(data), crc, `CRC of ${name}`);
    out.push({ name, text: new TextDecoder().decode(data) });
    at += 30 + nameLen + size;
  }
  assert.equal(view.getUint32(bytes.length - 22, true), 0x06054b50, "end of central directory");
  return out;
}

test("xlsx basics: column letters, safe unique sheet names, CRC-32", () => {
  assert.deepEqual([0, 25, 26, 51, 52, 701, 702].map(columnName), ["A", "Z", "AA", "AZ", "BA", "ZZ", "AAA"]);
  assert.deepEqual(sheetNames(["Data", "data", "A/B:C?*[x]", "x".repeat(40)]), ["Data", "data (2)", "A B C x", "x".repeat(31)]);
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
});

test("a workbook has every part, inline strings (never formulas), numbers as numbers, and escaped text", () => {
  const file = writeXlsx([{ name: "Data", freezeRows: 1, autoFilterRow: 0, rows: [["A", "B"], ["=SUM(A1)", 12.5], ["<&>", null]] }], { title: "T", created: NOW });
  const parts = unzip(file);
  const names = parts.map((p) => p.name);
  for (const n of ["[Content_Types].xml", "_rels/.rels", "docProps/core.xml", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/worksheets/sheet1.xml"]) assert.ok(names.includes(n), n);
  const sheet = parts.find((p) => p.name === "xl/worksheets/sheet1.xml").text;
  assert.match(sheet, /<c r="A2" t="inlineStr"><is><t xml:space="preserve">=SUM\(A1\)<\/t><\/is><\/c>/, "a formula-looking text is stored as text");
  assert.doesNotMatch(sheet, /<f>/, "no formulas");
  assert.match(sheet, /<c r="B2"><v>12.5<\/v><\/c>/);
  assert.match(sheet, /&lt;&amp;&gt;/);
  assert.match(sheet, /<pane ySplit="1"/);
  assert.match(sheet, /<autoFilter ref="A1:B3"\/>/);
  assert.match(parts.find((p) => p.name === "xl/workbook.xml").text, /_xlnm\._FilterDatabase/);
});

test("tidy rows: SDMX status codes, ISO periods and parish codes, hidden figures without values", () => {
  const data = [
    ...rows(6, OLD, () => ({ deaths: 3 }), () => ({ parish: "Saint Philip" })).map((r) => ({ ...r, farmId: r.farmId + "p" })),
    ...rows(2, OLD, () => ({ deaths: 1 }), () => ({ parish: "Saint Lucy" })).map((r) => ({ ...r, farmId: r.farmId + "l" })),
  ];
  const result = runQuery(data, q({ groupBy: "parish" }), { now: NOW });
  const tidy = tidyRows(result, null, { table: "Losses by parish", scope: "INTERNAL", demo: false });
  const lucy = tidy.find((r) => r.REF_AREA === PARISH_ISO["Saint Lucy"] && r.TIME_PERIOD === "2025-01");
  assert.equal(lucy.OBS_VALUE, null, "a hidden figure is never zero");
  assert.equal(lucy.CONF_STATUS, "C");
  assert.equal(lucy.CONTRIBUTING_FARMS, null, "and doesn't say how many farms");
  const philip = tidy.find((r) => r.REF_AREA === "BB-10" && r.TIME_PERIOD === "2025-01");
  assert.equal(philip.CONF_STATUS, "D", "complementary suppression is secondary confidentiality");
  assert.equal(philip.FREQ, "M");
  assert.equal(philip.LABEL, "PARTICIPANTS");
  assert.deepEqual(Object.keys(philip), [...TIDY_COLUMNS]);
  assert.equal(timePeriod({ key: "all", from: "2025-01-01", to: "2025-03-31" }, "none"), "2025-01-01/2025-03-31");
  const published = runQuery(rows(5, OLD, () => ({ deaths: 2 })), q({ grain: "quarter" }), { now: NOW });
  const t = tidyRows(published, null, { table: "x", scope: "INTERNAL", demo: false })[0];
  assert.equal(t.TIME_PERIOD, "2025-Q1");
  assert.equal(t.OBS_VALUE, 5 * 2 * 90);
  assert.equal(t.OBS_STATUS, "A");
  assert.equal(t.CONF_STATUS, "F");
  assert.equal(t.REF_AREA, "BB");
  assert.equal(t.UNIT_MEASURE, "BIRDS");
});

test("comparison values sit beside the figure they compare with", () => {
  const data = rows(5, { from: "2024-01-01", to: "2025-03-31" }, () => ({ deaths: 1 }));
  const both = runWithComparison(data, data, q({ compare: "previous_year" }), { now: NOW });
  const t = tidyRows(both.current, both.comparison, { table: "x", scope: "INTERNAL", demo: false });
  assert.equal(t[0].COMPARISON_PERIOD, "2024-01-01/2024-01-31");
  assert.equal(t[0].COMPARISON_VALUE, 155);
});

test("CSV: UTF-8 BOM, CRLF, quoting, and no formula injection", () => {
  const csv = toCsv(["a", "b"], [["x,y", 'say "hi"'], ["=cmd()", -5], ["+1", null]]);
  assert.ok(csv.startsWith("﻿a,b\r\n"));
  assert.match(csv, /"x,y","say ""hi"""\r\n/);
  assert.match(csv, /'=cmd\(\),-5\r\n/, "text starting with = is defused; a negative number stays a number");
  assert.match(csv, /'\+1,\r\n/);
  const tidy = tidyCsv(tidyRows(runQuery(rows(5, OLD, () => ({ deaths: 2 })), q(), { now: NOW }), null, { table: "x", scope: "INTERNAL", demo: true }));
  assert.equal(tidy.split("\r\n")[0].replace("﻿", ""), TIDY_COLUMNS.join(","));
  assert.match(tidy.split("\r\n")[1], /,Y$/, "demo exports are marked in every row");
});

test("wide table: numbers stay numbers; hidden cells carry the OECD-style flag", () => {
  const data = [
    ...rows(6, OLD, () => ({ deaths: 3 }), () => ({ parish: "Saint Philip" })).map((r) => ({ ...r, farmId: r.farmId + "p" })),
    ...rows(2, OLD, () => ({ deaths: 1 }), () => ({ parish: "Saint Lucy" })).map((r) => ({ ...r, farmId: r.farmId + "l" })),
  ];
  const t = wideTable(runQuery(data, q({ groupBy: "parish" }), { now: NOW }));
  assert.deepEqual(t.header, ["Period", "Saint Lucy", "Saint Philip"]);
  assert.deepEqual(t.rows[0], ["Jan 2025", "c", "d"]);
  const plain = wideTable(runQuery(rows(5, OLD, () => ({ deaths: 2 })), q(), { now: NOW }));
  assert.equal(typeof plain.rows[0][1], "number");
});

test("JSON and Excel carry the same figures, the read-me, definitions and code lists", () => {
  const result = runQuery(rows(5, OLD, () => ({ deaths: 2, birdDays: 1000 })), q(), { now: NOW });
  const parts = [{ id: "w1", title: "Losses by month", result, comparison: null }];
  const json = JSON.parse(toJson(parts, { ...ctx, demo: true }));
  assert.equal(json.meta.demo, true);
  assert.equal(json.data.length, 3);
  assert.equal(json.data[0].OBS_VALUE, 310);
  assert.ok(json.structure.codeLists.some((c) => c.code === "BB-10"));
  assert.match(json.meta.notes["DEMO DATA"], /invented/);
  const book = unzip(toXlsx(parts, ctx));
  const sheets = book.filter((p) => p.name.startsWith("xl/worksheets/"));
  assert.equal(sheets.length, 5, "Read me, Data, the table, Definitions, Code lists");
  const wb = book.find((p) => p.name === "xl/workbook.xml").text;
  for (const n of ["Read me", "Data", "Losses by month", "Definitions", "Code lists"]) assert.match(wb, new RegExp(`name="${n}"`));
  assert.match(sheets[1].text, /<v>310<\/v>/);
  assert.match(sheets[0].text, /Suggested citation/);
});

test("file names are safe and say when data is invented", () => {
  assert.equal(exportFileName("Live birds / parish: Q1!", { from: "2025-01-01", to: "2025-03-31" }, "xlsx", true), "flockence-live-birds-parish-q1-2025-01-01_2025-03-31-DEMO.xlsx");
  assert.equal(exportFileName("", null, "csv", false), "flockence-export.csv");
});
