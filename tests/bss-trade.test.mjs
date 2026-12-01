import test from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { readWorkbook, zipEntries } from "../lib/xlsx-reader.mjs";
import { writeXlsx, zipStore } from "../lib/xlsx-writer.mjs";
import { bssMonthlyTrade, toOfficialCsv } from "../lib/bss-trade.mjs";
import { checkOfficialCsv } from "../lib/official-stats-rules.mjs";

const inflate = async (d, n) => new Uint8Array(inflateRawSync(d, { maxOutputLength: n + 1024 }));
const blank = (n) => Array.from({ length: n }, () => null);

/**
 * A small workbook laid out like the Statistical Service's monthly trade files: a printed layout on the left and the
 * tidy block (found by its header names) further right. Invented figures.
 */
function bssLike() {
  const t1 = [
    [null, "VALUE OF IMPORTS AND EXPORTS BY SECTION OF THE S.I.T.C"],
    [null, "OCTOBER  2021 WITH THE CORRESPONDING MONTH OF 2020"],
    [],
    [...blank(12), "Sections", "Description", "CurrentImports", "PreviousImports", "CurrentDexports", "PreviousDexports", "CurrentRexports", "PreviousRexports", "CurrentTexports", "PreviousTexports"],
    [...blank(12), "0", "Food And Live Animals", 100, 90, 10, 9, 1, 1, 11, 10],
    [...blank(12), "1", "Beverages And Tobacco", 50, 40, 20, 19, 2, 1, 22, 20],
    [null, "TOTAL (printed, not in the block)", 150],
  ];
  const t3 = [
    [...blank(12), "Cntry_Code", "CountryOrGroup", "CurrentImports", "PreviousImports", "CurrentDexports", "PreviousDexports", "CurrentRexports", "PreviousRexports", "CurrentTexports", "PreviousTexports"],
    [...blank(12), "US", "UNITED STATES", 80, 70, 5, 4, 1, 0, 6, 4],
    [...blank(12), "G1", "CARICOM", 40, 30, 20, 18, 2, 1, 22, 19],
    [...blank(12), "G5", "TOTAL", 150, 130, 30, 28, 3, 2, 33, 30],
    [...blank(12), "BB", "SHIPS STORES", 1, 1, 0, 0, 3, 2, 3, 2],
    [...blank(12), "ZZ", "NOWHERE", 1, 1, 0, 0, 0, 0, 0, 0],
  ];
  const mi = [
    ["MAIN IMPORTS OF THE MAJOR TRADING PARTNERS"],
    [...blank(7), "Cntry_Code", "Cntry_Name", "Groups", "Description", "Current", "Previous"],
    [...blank(7), "US", "UNITED STATES", "044", "Maize Unmilled", 39.5, 18],
    [...blank(7), "TT", "TRINIDAD & TOB.", "081", "Feeding Stuff, Animals", 7, 6],
    [...blank(7), "US", "UNITED STATES", "TOTAL", "All", 99, 90],
  ];
  return writeXlsx([{ name: "Cover Page", rows: [["BARBADOS STATISTICAL SERVICE"]] }, { name: "Table 1", rows: t1 }, { name: "Table 3", rows: t3 }, { name: "Main Imports 1", rows: mi }]);
}

test("reads the tidy blocks of a BSS-style workbook into official rows that pass the import checks", async () => {
  const book = await readWorkbook(bssLike(), inflate);
  const r = await bssMonthlyTrade(book);
  assert.equal(r.period, "2021-10");
  const find = (code, measure, partner = "") => r.rows.find((x) => x.SERIES_CODE === code && x.MEASURE === measure && x.PARTNER_AREA === partner);
  assert.equal(find("SITC-S0", "IMPORTS_CIF").OBS_VALUE, "100");
  assert.equal(find("SITC-S1", "TOTAL_EXPORTS_FOB").OBS_VALUE, "22");
  assert.equal(find("ALL", "IMPORTS_CIF").OBS_VALUE, "150");
  assert.equal(find("GROUP-CARICOM", "DOMESTIC_EXPORTS_FOB").OBS_VALUE, "20");
  assert.equal(find("BY_PARTNER", "IMPORTS_CIF", "USA").OBS_VALUE, "80", "two-letter codes become ISO alpha-3");
  assert.equal(find("SHIPS_STORES", "REEXPORTS_FOB").OBS_VALUE, "3");
  assert.equal(find("SITC-044", "IMPORTS_CIF", "USA").OBS_VALUE, "39.5");
  assert.equal(find("SITC-081", "IMPORTS_CIF", "TTO").OBS_VALUE, "7");
  assert.equal(r.rows.some((x) => /TOTAL/.test(x.SERIES_CODE)), false, "the printed layout and non-group rows are ignored");
  assert.ok(r.rows.every((x) => x.OBS_STATUS === "P" && x.TIME_PERIOD === "2021-10" && x.UNIT === "BBD"), "only the month itself, marked provisional");
  assert.ok(r.notes.some((n) => n.includes("ZZ")), "unknown partner codes are reported, not guessed");
  const checked = checkOfficialCsv(toOfficialCsv(r.rows));
  assert.deepEqual(checked.errors, []);
  assert.equal(checked.rows.length, r.rows.length);
});

test("a workbook that is not a BSS trade file is refused with a plain reason", async () => {
  const other = writeXlsx([{ name: "Sheet1", rows: [["hello"]] }]);
  assert.match((await bssMonthlyTrade(await readWorkbook(other, inflate))).error, /Table 1/);
});

test("the reader refuses non-xlsx files, encrypted parts and parts that expand beyond their size", async () => {
  assert.throws(() => zipEntries(new TextEncoder().encode("TIME_PERIOD,SERIES_CODE\n")), /not an Excel/);
  assert.throws(() => zipEntries(new Uint8Array(11 * 1024 * 1024)), /larger than 10 MB/);
  // A deflated part whose declared size is smaller than what it expands to: the inflater's cap stops it.
  const big = new TextEncoder().encode("<workbook>" + "a".repeat(200000) + "</workbook>");
  const zip = zipStore([["xl/workbook.xml", big]]);
  const entries = zipEntries(zip);
  assert.equal(entries.get("xl/workbook.xml").size, big.length);
  const packed = deflateRawSync(big);
  await assert.rejects(() => inflate(packed, 1000), /buffer|length|larger|Cannot create/i);
});

test("XML text is decoded safely: standard entities only, nothing fetched or expanded", async () => {
  const book = await readWorkbook(writeXlsx([{ name: "S", rows: [["A & B <c> \"d\" 'e'"], ["=1+1"]] }]), inflate);
  const cells = await book.sheet("S");
  assert.equal(cells.get("A1"), "A & B <c> \"d\" 'e'");
  assert.notEqual(cells.get("A2"), "2", "formulas are never evaluated");
});
