// Barbados Statistical Service monthly trade workbooks (stats.gov.bb, "Trade Statistics", e.g. Oct2021.xlsx) turned
// into the Studio's official-statistics CSV (lib/official-stats-rules.mjs), so they go through the same checks,
// preview and licence notice as any other import.
//
// Each table in those workbooks carries a tidy block beside the printed layout (headers such as Sections, Description,
// CurrentImports ... or Cntry_Code, Groups, Current, Previous). Only those blocks are read, found by their header names,
// so a shifted column does not silently misread a figure. Only the month itself is taken (the "current" columns,
// provisional, status P); the same month a year earlier comes from that year's own workbook.
//   Table 1        -> trade by SITC section (imports c.i.f., domestic exports, re-exports, total exports)
//   Table 3        -> trade by main partner country, and by group (CARICOM, OECS, ...)
//   Main Imports 1 -> each main partner's leading imports by SITC group (maize 044, animal feed 081, soya 222, ...)

export const BSS_SOURCE = { source: "BSS", dataset: "BSS_MONTHLY_TRADE", title: "Monthly merchandise trade (Barbados Statistical Service)", sourceUrl: "https://stats.gov.bb/?p=1303" };

const MONTHS = ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"];

/** ISO 3166 alpha-2 to alpha-3 for Barbados' trading partners (BSS uses alpha-2). */
export const ISO3 = {
  US: "USA", CA: "CAN", GB: "GBR", DE: "DEU", FR: "FRA", NL: "NLD", BE: "BEL", IE: "IRL", IT: "ITA", ES: "ESP", PT: "PRT", DK: "DNK",
  SE: "SWE", NO: "NOR", FI: "FIN", CH: "CHE", AT: "AUT", PL: "POL", JP: "JPN", CN: "CHN", HK: "HKG", TW: "TWN", KR: "KOR", IN: "IND",
  TH: "THA", VN: "VNM", MY: "MYS", SG: "SGP", ID: "IDN", PH: "PHL", AU: "AUS", NZ: "NZL", BR: "BRA", AR: "ARG", CL: "CHL", CO: "COL",
  MX: "MEX", VE: "VEN", PE: "PER", CR: "CRI", PA: "PAN", GT: "GTM", HN: "HND", DO: "DOM", CU: "CUB", HT: "HTI", PR: "PRI", ZA: "ZAF",
  AE: "ARE", IL: "ISR", TR: "TUR", RU: "RUS", EG: "EGY", MA: "MAR", NG: "NGA", GH: "GHA",
  AG: "ATG", BS: "BHS", BZ: "BLZ", DM: "DMA", GD: "GRD", GY: "GUY", JM: "JAM", KN: "KNA", LC: "LCA", MS: "MSR", SR: "SUR", TT: "TTO",
  VC: "VCT", VI: "VIR", AI: "AIA", VG: "VGB", KY: "CYM", TC: "TCA", BM: "BMU", AW: "ABW", CW: "CUW", SX: "SXM", MQ: "MTQ", GP: "GLP", GF: "GUF",
};

const MEASURES = [
  ["CurrentImports", "IMPORTS_CIF", "Imports (c.i.f.)"],
  ["CurrentDexports", "DOMESTIC_EXPORTS_FOB", "Domestic exports (f.o.b.)"],
  ["CurrentRexports", "REEXPORTS_FOB", "Re-exports (f.o.b.)"],
  ["CurrentTexports", "TOTAL_EXPORTS_FOB", "Total exports (f.o.b.)"],
];

const NUMBER = /^-?\d+(\.\d+)?(E[+-]?\d+)?$/i;
const tidyLabel = (s) => String(s).replace(/\s+/g, " ").trim();
const plain = (v) => { const n = Number(v); return Number.isFinite(n) ? String(Math.round(n * 100) / 100) : null; };

/** Finds a header row in a sheet's cells by its header names, and returns column letters for each and the row. */
function findBlock(cells, names) {
  const byRow = new Map();
  for (const [ref, value] of cells) {
    const m = /^([A-Z]+)(\d+)$/.exec(ref);
    if (!m) continue;
    const row = Number(m[2]);
    if (!byRow.has(row)) byRow.set(row, new Map());
    byRow.get(row).set(String(value).trim(), m[1]);
  }
  for (const [row, map] of [...byRow].sort((a, b) => a[0] - b[0])) {
    if (names.every((n) => map.has(n))) return { row, cols: Object.fromEntries(names.map((n) => [n, map.get(n)])), lastRow: Math.max(...byRow.keys()) };
  }
  return null;
}

/** The month a workbook covers, from Table 1's title ("OCTOBER  2021 WITH THE CORRESPONDING MONTH OF 2020"). */
export function bssPeriod(cells) {
  for (const value of cells.values()) {
    const m = /\b([A-Z]+)\s+(\d{4})\s+WITH THE CORRESPONDING MONTH/i.exec(String(value));
    if (m) { const month = MONTHS.indexOf(m[1].toUpperCase()); if (month >= 0) return `${m[2]}-${String(month + 1).padStart(2, "0")}`; }
  }
  return null;
}

/**
 * Converts an opened BSS workbook (lib/xlsx-reader.mjs readWorkbook) into official-statistics rows.
 * Returns { period, rows, notes } or { error }.
 */
export async function bssMonthlyTrade(book) {
  if (!book.sheetNames.includes("Table 1")) return { error: "This does not look like a Statistical Service monthly trade workbook (no \"Table 1\" sheet)." };
  const t1 = await book.sheet("Table 1");
  const period = bssPeriod(t1);
  if (!period) return { error: "Could not find the month in Table 1's title." };
  const rows = [], notes = [];
  const cell = (cells, col, row) => cells.get(col + row);
  const note = "Provisional (BSS marks the current year with *).";

  // Table 1: SITC sections.
  const s = findBlock(t1, ["Sections", "Description", ...MEASURES.map((m) => m[0])]);
  if (!s) notes.push("Table 1: the data block was not found; sections skipped.");
  else for (let r = s.row + 1; r <= s.lastRow; r++) {
    const code = String(cell(t1, s.cols.Sections, r) ?? "").trim();
    if (!/^\d$/.test(code)) continue;
    const label = tidyLabel(cell(t1, s.cols.Description, r) ?? "");
    for (const [col, measure] of MEASURES) {
      const v = plain(cell(t1, s.cols[col], r));
      if (v != null) rows.push({ TIME_PERIOD: period, SERIES_CODE: `SITC-S${code}`, SERIES_LABEL: `SITC section ${code}: ${label}`, MEASURE: measure, UNIT: "BBD", OBS_VALUE: v, REF_AREA: "BB", PARTNER_AREA: "", OBS_STATUS: "P", NOTE: note });
    }
  }

  // Table 3: partners and groups.
  if (book.sheetNames.includes("Table 3")) {
    const t3 = await book.sheet("Table 3");
    const b = findBlock(t3, ["Cntry_Code", "CountryOrGroup", ...MEASURES.map((m) => m[0])]);
    if (!b) notes.push("Table 3: the data block was not found; partners skipped.");
    else for (let r = b.row + 1; r <= b.lastRow; r++) {
      const code = String(cell(t3, b.cols.Cntry_Code, r) ?? "").trim().toUpperCase();
      const name = tidyLabel(cell(t3, b.cols.CountryOrGroup, r) ?? "");
      if (!code || !name) continue;
      let series, label, partner = "";
      if (/^G\d$/.test(code)) { series = name.toUpperCase() === "TOTAL" ? "ALL" : `GROUP-${name.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`; label = name.toUpperCase() === "TOTAL" ? "All partners (total)" : `Partner group: ${name}`; }
      else if (code === "BB") { series = "SHIPS_STORES"; label = "Ships' stores"; }
      else if (ISO3[code]) { series = "BY_PARTNER"; label = "Trade by partner country"; partner = ISO3[code]; }
      else { notes.push(`Table 3: partner code ${code} (${name}) is not in the country list; skipped.`); continue; }
      for (const [col, measure] of MEASURES) {
        const v = plain(cell(t3, b.cols[col], r));
        if (v != null) rows.push({ TIME_PERIOD: period, SERIES_CODE: series, SERIES_LABEL: label, MEASURE: measure, UNIT: "BBD", OBS_VALUE: v, REF_AREA: "BB", PARTNER_AREA: partner, OBS_STATUS: "P", NOTE: note });
      }
    }
  }

  // Main Imports 1: leading imports by SITC group from each main partner.
  if (book.sheetNames.includes("Main Imports 1")) {
    const mi = await book.sheet("Main Imports 1");
    const b = findBlock(mi, ["Cntry_Code", "Cntry_Name", "Groups", "Description", "Current"]);
    if (!b) notes.push("Main Imports 1: the data block was not found; skipped.");
    else {
      const seen = new Set();
      for (let r = b.row + 1; r <= b.lastRow; r++) {
        const code = String(cell(mi, b.cols.Cntry_Code, r) ?? "").trim().toUpperCase();
        const group = String(cell(mi, b.cols.Groups, r) ?? "").trim();
        const v = plain(cell(mi, b.cols.Current, r));
        if (!code || !/^\d{3}$/.test(group) || v == null || !NUMBER.test(String(cell(mi, b.cols.Current, r)))) continue;
        if (!ISO3[code]) { notes.push(`Main Imports 1: partner code ${code} is not in the country list; skipped.`); continue; }
        const key = group + "|" + code;
        if (seen.has(key)) continue;
        seen.add(key);
        rows.push({ TIME_PERIOD: period, SERIES_CODE: `SITC-${group}`, SERIES_LABEL: `SITC group ${group}: ${tidyLabel(cell(mi, b.cols.Description, r) ?? "")}`, MEASURE: "IMPORTS_CIF", UNIT: "BBD", OBS_VALUE: v, REF_AREA: "BB", PARTNER_AREA: ISO3[code], OBS_STATUS: "P", NOTE: "Main imports from this partner only (BSS lists each main partner's leading groups). " + note });
      }
    }
  }
  if (!rows.length) return { error: "No figures were found in this workbook." };
  return { period, rows, notes: [...new Set(notes)] };
}

const COLUMNS = ["TIME_PERIOD", "SERIES_CODE", "SERIES_LABEL", "MEASURE", "UNIT", "OBS_VALUE", "REF_AREA", "PARTNER_AREA", "OBS_STATUS", "NOTE"];
const quote = (v) => { const s = String(v ?? ""); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
/** The rows as the official-statistics CSV (the import template's columns). */
export function toOfficialCsv(rows) {
  return [COLUMNS.join(","), ...rows.map((r) => COLUMNS.map((c) => quote(r[c])).join(","))].join("\r\n") + "\r\n";
}

export const BSS_LICENCE_HINT = "Source: Barbados Statistical Service, Monthly Overseas Trade statistics (stats.gov.bb). Paste the Service's own terms of use here before importing.";
