import test from "node:test";
import assert from "node:assert/strict";
import { checkImportMeta, checkOfficialCsv, officialResult, parseCsv, parsePeriod, templateCsv } from "../lib/official-stats-rules.mjs";

const HEAD = "TIME_PERIOD,SERIES_CODE,SERIES_LABEL,MEASURE,UNIT,OBS_VALUE,REF_AREA,PARTNER_AREA,OBS_STATUS,NOTE";

test("CSV parsing follows RFC 4180: quotes, doubled quotes, commas and line breaks inside quotes, BOM, CRLF", () => {
  assert.deepEqual(parseCsv('﻿a,b\r\n"x, y","say ""hi"""\r\n"two\nlines",3\n'), [["a", "b"], ["x, y", 'say "hi"'], ["two\nlines", "3"]]);
  assert.deepEqual(parseCsv("a,b\n\n1,2"), [["a", "b"], ["1", "2"]], "blank lines are skipped");
  assert.deepEqual(parseCsv("a,,c"), [["a", "", "c"]]);
});

test("periods: annual, quarterly and monthly, with exact start and end dates", () => {
  assert.deepEqual(parsePeriod("2021"), { freq: "A", timePeriod: "2021", start: "2021-01-01", end: "2021-12-31" });
  assert.deepEqual(parsePeriod("2024-q1"), { freq: "Q", timePeriod: "2024-Q1", start: "2024-01-01", end: "2024-03-31" });
  assert.deepEqual(parsePeriod("2024-02"), { freq: "M", timePeriod: "2024-02", start: "2024-02-01", end: "2024-02-29" });
  assert.deepEqual(parsePeriod("2021-M10").timePeriod, "2021-10");
  for (const bad of ["21", "2021-13", "2021-Q5", "Oct 2021", "2021/10"]) assert.equal(parsePeriod(bad), null, bad);
});

test("a good file imports every row; the template's own example rows pass", () => {
  const ok = checkOfficialCsv(templateCsv());
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.rows.length, 3);
  assert.equal(ok.rows[2].value, null);
  assert.equal(ok.rows[2].obsStatus, "M");
  assert.deepEqual(ok.summary, { rows: 3, series: 3, from: "2021-10-01", to: "2022-01-01" });
});

test("one bad row stops the whole import, and each problem names its line", () => {
  const csv = [HEAD,
    "2021-10,0207,Poultry,IMPORT_VALUE,BBD,1234.5,BB,USA,A,",
    "Oct 2021,0207,Poultry,IMPORT_VALUE,BBD,1,BB,USA,A,",
    "2021-11,0207,Poultry,IMPORT_VALUE,BBD,\"1,234\",BB,USA,A,",
    "2021-12,0207,Poultry,IMPORT_VALUE,BBD,,BB,USA,A,",
    "2021-12,0207,Poultry,IMPORT_VALUE,BBD,5,BB-12,USA,A,",
    "2021-12,0207,Poultry,IMPORT_VALUE,BBD,5,BB,US,A,",
    "2021-10,0207,Poultry,IMPORT_VALUE,BBD,9,BB,USA,A,",
  ].join("\n");
  const r = checkOfficialCsv(csv);
  assert.equal(r.rows.length, 0, "nothing is imported");
  assert.deepEqual(r.errors.map((e) => e.line), [3, 4, 5, 6, 7, 8]);
  assert.match(r.errors[0].message, /TIME_PERIOD/);
  assert.match(r.errors[1].message, /thousands separators/);
  assert.match(r.errors[2].message, /OBS_STATUS M/);
  assert.match(r.errors[3].message, /BB-01 to BB-11/);
  assert.match(r.errors[4].message, /3-letter/);
  assert.match(r.errors[5].message, /Duplicate/);
});

test("missing columns and oversized files are refused up front", () => {
  assert.match(checkOfficialCsv("TIME_PERIOD,OBS_VALUE\n2021,1").errors[0].message, /Missing column\(s\): SERIES_CODE/);
  assert.match(checkOfficialCsv([HEAD, "2021,A,B,C,D,1,BB,,A,"].join("\n"), { maxRows: 0 }).errors[0].message, /At most 0 rows/);
  assert.match(checkOfficialCsv("").errors[0].message, /empty/);
});

test("import details need a source, a dataset, a title and the licence notice", () => {
  assert.ok(checkImportMeta({ source: "bss", dataset: "bss_trade_imports", title: "Imports 2021", licence: "Contains information licensed under the BSS Open Licence Agreement.", sourceUrl: "https://stats.gov.bb/?p=1303" }).meta);
  assert.equal(checkImportMeta({ source: "bss", dataset: "bss_trade_imports", title: "Imports", licence: "Contains information licensed under the BSS Open Licence." }).meta.source, "BSS");
  assert.match(checkImportMeta({ source: "BSS", dataset: "X1", title: "Imports", licence: "short" }).error, /licence/);
  assert.match(checkImportMeta({ source: "BSS", dataset: "X1", title: "Imports", licence: "a long enough licence notice", sourceUrl: "javascript:alert(1)" }).error, /web address/);
});

test("official series use the Studio's chart shape, labelled OFFICIAL, with partner breakdowns", () => {
  const obs = [
    { timePeriod: "2021-10", periodStart: "2021-10-01", periodEnd: "2021-10-31", value: 100, obsStatus: "A", partnerArea: "USA", freq: "M" },
    { timePeriod: "2021-10", periodStart: "2021-10-01", periodEnd: "2021-10-31", value: 50, obsStatus: "A", partnerArea: "JAM", freq: "M" },
    { timePeriod: "2021-11", periodStart: "2021-11-01", periodEnd: "2021-11-30", value: null, obsStatus: "M", partnerArea: "USA", freq: "M" },
  ];
  const total = officialResult(obs, { seriesLabel: "Poultry", measure: "IMPORT_VALUE", unit: "BBD", source: "BSS" });
  assert.equal(total.label, "OFFICIAL");
  assert.deepEqual(total.series[0].points.map((p) => p.value), [150, null]);
  assert.equal(total.series[0].points[1].reason, "NO_DATA");
  const byPartner = officialResult(obs, { seriesLabel: "Poultry", measure: "IMPORT_VALUE", unit: "BBD", source: "BSS", groupByPartner: true });
  assert.deepEqual(byPartner.series.map((s) => s.group), ["JAM", "USA"]);
});
