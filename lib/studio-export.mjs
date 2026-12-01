// AgriData Studio exports, following how statistical agencies publish data (OECD/Eurostat "CSV with codes and labels",
// SDMX concepts and code lists, ISO 8601 periods, ISO 3166-2 areas, RFC 4180 CSV). Pure, so every rule is tested.
// Only published figures carry values; a hidden figure is exported with its status and no value, never zero.

import { STYLE, writeXlsx } from "./xlsx-writer.mjs";

export const EXPORT_VERSION = "1.0";
export const PUBLISHER = "Flockence AgriData Intelligence Studio";

/** ISO 3166-2:BB codes for the parishes; BB for the whole island. */
export const PARISH_ISO = Object.freeze({
  "Christ Church": "BB-01", "Saint Andrew": "BB-02", "Saint George": "BB-03", "Saint James": "BB-04", "Saint John": "BB-05", "Saint Joseph": "BB-06",
  "Saint Lucy": "BB-07", "Saint Michael": "BB-08", "Saint Peter": "BB-09", "Saint Philip": "BB-10", "Saint Thomas": "BB-11",
});
const PRODUCTION_CODE = { Broiler: "BROILER", Layer: "LAYER" };
const UNIT_CODE = { birds: "BIRDS", kg: "KG", g: "G", "% of live birds": "PT" };

/** SDMX observation and confidentiality status (CL_OBS_STATUS, CL_CONF_STATUS) for each Studio outcome. */
export const STATUS = Object.freeze({
  PUBLISHED: { obs: "A", conf: "F", label: "Normal value, free for publication" },
  TOO_FEW_FARMS: { obs: "A", conf: "C", label: "Confidential: too few contributing farms" },
  DOMINANT_FARM: { obs: "A", conf: "C", label: "Confidential: one farm dominates the total" },
  COMPLEMENTARY: { obs: "A", conf: "D", label: "Secondary confidentiality: hidden to protect another figure" },
  DELAY: { obs: "A", conf: "N", label: "Not yet for publication: within the publication delay" },
  NO_DATA: { obs: "M", conf: "F", label: "Missing: no participating farm recorded this" },
});

/** The columns of every tidy export, in order. Codes for machines, labels for people. */
export const TIDY_COLUMNS = Object.freeze([
  "DATAFLOW", "TABLE", "MEASURE", "MEASURE_LABEL", "UNIT_MEASURE", "UNIT_LABEL", "UNIT_MULT", "DECIMALS",
  "FREQ", "TIME_PERIOD", "PERIOD_START", "PERIOD_END", "REF_AREA", "REF_AREA_LABEL", "PRODUCTION_TYPE", "PRODUCTION_TYPE_LABEL",
  "OBS_VALUE", "OBS_STATUS", "CONF_STATUS", "STATUS_NOTE", "CONTRIBUTING_FARMS", "COMPARISON_PERIOD", "COMPARISON_VALUE",
  "DATA_SCOPE", "LABEL", "METHODOLOGY_VERSION", "DEMO",
]);

const FREQ = { month: "M", quarter: "Q", year: "A", none: "_Z" };
const decimalsOf = (format) => (format === "percent" ? 2 : format === "decimal1" ? 1 : 0);
const round = (v, d) => (v == null ? null : Math.round(v * 10 ** d) / 10 ** d);

/** SDMX/ISO 8601 time period for a bucket: 2025-09, 2025-Q3, 2025, or an interval for a whole period. */
export function timePeriod(bucket, grain) {
  const key = bucket.bucket ?? bucket.key; // figures carry "bucket", bucket lists carry "key"
  if (grain === "month" || grain === "quarter" || grain === "year") return key; // 2025-09, 2025-Q3, 2025
  return `${bucket.from}/${bucket.to}`;
}

/**
 * One row per figure (tidy / long format). result and comparison come from runQuery; context says what the export is.
 * context: { table, scope, demo }.
 */
export function tidyRows(result, comparison, context) {
  const decimals = decimalsOf(result.measure.format);
  const rows = [];
  for (const s of result.series) {
    const cmpSeries = comparison?.series.find((c) => c.group === s.group);
    s.points.forEach((p, i) => {
      const area = result.groupBy === "parish" ? { code: PARISH_ISO[s.group] ?? "_U", label: s.group === "Not recorded" ? "Parish not recorded" : s.group } : result.filters?.parish?.length === 1 ? { code: PARISH_ISO[result.filters.parish[0]] ?? "_U", label: result.filters.parish[0] } : { code: "BB", label: "Barbados (participating farms)" };
      const prod = result.groupBy === "production" ? s.group : result.filters?.production?.length === 1 ? result.filters.production[0] : null;
      const status = STATUS[p.published ? "PUBLISHED" : p.reason ?? "NO_DATA"] ?? STATUS.NO_DATA;
      const cmp = cmpSeries?.points[i];
      rows.push({
        DATAFLOW: "FLOCKENCE_AGRIDATA", TABLE: context.table, MEASURE: result.measure.id.toUpperCase(), MEASURE_LABEL: result.measure.name,
        UNIT_MEASURE: UNIT_CODE[result.measure.unit] ?? result.measure.unit.toUpperCase(), UNIT_LABEL: result.measure.unit, UNIT_MULT: 0, DECIMALS: decimals,
        FREQ: FREQ[result.grain] ?? "_Z", TIME_PERIOD: timePeriod(p, result.grain), PERIOD_START: p.from, PERIOD_END: p.to,
        REF_AREA: area.code, REF_AREA_LABEL: area.label,
        PRODUCTION_TYPE: prod ? PRODUCTION_CODE[prod] ?? "_U" : "_T", PRODUCTION_TYPE_LABEL: prod ? (prod === "Not recorded" ? "Not recorded" : prod) : "All production types",
        OBS_VALUE: p.published ? round(p.value, decimals) : null, OBS_STATUS: status.obs, CONF_STATUS: status.conf, STATUS_NOTE: p.published ? "" : status.label,
        CONTRIBUTING_FARMS: p.published ? p.contributingFarms : null,
        COMPARISON_PERIOD: cmp ? `${cmp.from}/${cmp.to}` : "", COMPARISON_VALUE: cmp?.published ? round(cmp.value, decimals) : null,
        DATA_SCOPE: context.scope, LABEL: "PARTICIPANTS", METHODOLOGY_VERSION: result.methodologyVersion, DEMO: context.demo ? "Y" : "N",
      });
    });
  }
  return rows;
}

/** A person-readable table: periods down, groups across, published values only, with a status code beside hidden cells. */
export function wideTable(result) {
  const groups = result.series.map((s) => s.group);
  const header = ["Period", ...groups.map((g) => (result.groupBy ? g : `${result.measure.name} (${result.measure.unit})`))];
  const decimals = decimalsOf(result.measure.format);
  const rows = result.buckets.map((b, i) => [b.label, ...result.series.map((s) => {
    const p = s.points[i];
    if (p.published) return round(p.value, decimals);
    const st = STATUS[p.reason ?? "NO_DATA"] ?? STATUS.NO_DATA;
    return st.obs === "M" ? ".." : st.conf.toLowerCase(); // OECD-style: ".." not available; c, d, n confidentiality flags
  })]);
  return { header, rows, decimals };
}

// ---------------------------------------------------------------------------------------------------------------
// CSV (RFC 4180, UTF-8 with BOM so Excel reads accents; CRLF line ends; no thousands separators; "." decimals)
// ---------------------------------------------------------------------------------------------------------------
const csvCell = (v) => {
  if (v == null) return "";
  const s = typeof v === "number" ? String(v) : String(v);
  // Cells starting with = + - @ are prefixed so a spreadsheet never runs them as formulas (CSV injection).
  const safe = typeof v === "string" && /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
export function toCsv(header, rows) {
  return "﻿" + [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
export function tidyCsv(tidy) {
  return toCsv(TIDY_COLUMNS, tidy.map((r) => TIDY_COLUMNS.map((c) => r[c])));
}
export function wideCsv(result) {
  const t = wideTable(result);
  return toCsv(t.header, t.rows);
}

// ---------------------------------------------------------------------------------------------------------------
// Metadata shared by every format
// ---------------------------------------------------------------------------------------------------------------
/** context: { title, scope, scopeLabel, demo, generatedAt (ISO), generatedBy, url, rules, methodologyVersion } */
export function readMe(context, tables) {
  const r = context.rules ?? { minFarms: 5, dominanceShare: 0.6, publicationDelayDays: 90 };
  return [
    ["Title", context.title],
    ["Publisher", PUBLISHER],
    ["Generated (UTC)", context.generatedAt],
    ["Generated by", context.generatedBy ?? ""],
    ["Data scope", context.scopeLabel ?? context.scope],
    ["What the figures are", "Totals of participating farms' own recorded data. They are not national statistics."],
    ["Disclosure rules", `A figure is shown only when at least ${r.minFarms} farms contributed, no farm makes up more than ${Math.round(r.dominanceShare * 100)}% of it, and the period ended at least ${r.publicationDelayDays} days ago. When a total is shown, another part may be hidden so a hidden figure can't be worked out.`],
    ["Status codes", "OBS_STATUS (SDMX): A normal, M missing. CONF_STATUS (SDMX): F free, C confidential, D secondary confidentiality, N not yet for publication. In tables: .. not available; c, d, n as above."],
    ["Periods and areas", "TIME_PERIOD follows ISO 8601 / SDMX (2025-09 month, 2025-Q3 quarter, 2025 year, start/end for a whole period). REF_AREA uses ISO 3166-2:BB parish codes; BB is all participating farms."],
    ["Methodology version", context.methodologyVersion],
    ["Tables in this export", tables.join("; ")],
    ["Suggested citation", `${PUBLISHER}, "${context.title}", participants' figures, ${context.scopeLabel ?? context.scope}, retrieved ${context.generatedAt.slice(0, 10)}.`],
    ["Terms", "Figures may be reused with the citation above. They must not be presented as official or national statistics."],
    ...(context.demo ? [["DEMO DATA", "Every figure in this export is invented for demonstration. It is not a real statistic."]] : []),
    ["Export format version", EXPORT_VERSION],
  ];
}

/** Definitions of the measures used, for the Definitions sheet / JSON structure. */
export function definitions(results) {
  const seen = new Map();
  for (const r of results) if (!seen.has(r.measure.id)) seen.set(r.measure.id, r.measure);
  return [...seen.values()].map((m) => ({ MEASURE: m.id.toUpperCase(), MEASURE_LABEL: m.name, UNIT: m.unit, LEVEL: m.level, METHOD: m.kind === "RATIO" ? "Ratio of two published figures (bird-weighted)" : m.kind === "AVERAGE_LEVEL" ? "Average level: bird-days ÷ days in the period" : "Sum over farms and days", DEFINITION: m.definition, CAVEAT: m.caveat }));
}

export const CODE_LISTS = Object.freeze([
  ["REF_AREA", "BB", "Barbados (all participating farms)"], ...Object.entries(PARISH_ISO).map(([name, code]) => ["REF_AREA", code, name]), ["REF_AREA", "_U", "Parish not recorded"],
  ["PRODUCTION_TYPE", "_T", "All production types"], ["PRODUCTION_TYPE", "BROILER", "Broiler"], ["PRODUCTION_TYPE", "LAYER", "Layer"], ["PRODUCTION_TYPE", "_U", "Not recorded"],
  ["FREQ", "M", "Monthly"], ["FREQ", "Q", "Quarterly"], ["FREQ", "A", "Annual"], ["FREQ", "_Z", "Whole period (not applicable)"],
  ["OBS_STATUS", "A", "Normal value"], ["OBS_STATUS", "M", "Missing value"],
  ["CONF_STATUS", "F", "Free"], ["CONF_STATUS", "C", "Confidential (primary)"], ["CONF_STATUS", "D", "Secondary confidentiality"], ["CONF_STATUS", "N", "Not for publication (delay)"],
  ["UNIT_MEASURE", "BIRDS", "Birds"], ["UNIT_MEASURE", "KG", "Kilograms"], ["UNIT_MEASURE", "G", "Grams"], ["UNIT_MEASURE", "PT", "Percent"],
]);

// ---------------------------------------------------------------------------------------------------------------
// JSON and Excel
// ---------------------------------------------------------------------------------------------------------------
/** parts: [{ id, title, result, comparison }] */
export function toJson(parts, context) {
  const data = parts.flatMap((p) => tidyRows(p.result, p.comparison, { table: p.title, scope: context.scope, demo: context.demo }));
  return JSON.stringify({
    meta: { schema: "flockence-agridata-tidy", version: EXPORT_VERSION, title: context.title, publisher: PUBLISHER, generatedAt: context.generatedAt, scope: context.scopeLabel ?? context.scope, demo: Boolean(context.demo), methodologyVersion: context.methodologyVersion, label: "PARTICIPANTS", notes: Object.fromEntries(readMe(context, parts.map((p) => p.title))) },
    structure: { columns: TIDY_COLUMNS, measures: definitions(parts.map((p) => p.result)), codeLists: CODE_LISTS.map(([list, code, label]) => ({ list, code, label })) },
    data,
  }, null, 2);
}

const numberStyle = (decimals) => (decimals === 2 ? STYLE.decimal2 : decimals === 1 ? STYLE.decimal1 : STYLE.integer);

/** A workbook: Read me, Data (tidy, filterable), one Table per part, Definitions, Code lists. Returns a Uint8Array. */
export function toXlsx(parts, context) {
  const tidy = parts.flatMap((p) => tidyRows(p.result, p.comparison, { table: p.title, scope: context.scope, demo: context.demo }));
  const header = TIDY_COLUMNS.map((c) => ({ v: c, s: STYLE.header }));
  const dataRows = tidy.map((r) => TIDY_COLUMNS.map((c) => {
    const v = r[c];
    if (c === "OBS_VALUE" || c === "COMPARISON_VALUE") return v == null ? null : { v, s: numberStyle(r.DECIMALS) };
    return v;
  }));
  const readme = readMe(context, parts.map((p) => p.title));
  const sheets = [
    { name: "Read me", widths: [24, 110], rows: [[{ v: context.title, s: STYLE.title }], [], ...readme.map(([k, v]) => [{ v: k, s: STYLE.bold }, { v, s: STYLE.wrap }])] },
    { name: "Data", freezeRows: 1, autoFilterRow: 0, widths: TIDY_COLUMNS.map((c) => (c.endsWith("LABEL") || c === "STATUS_NOTE" || c === "TABLE" ? 30 : c.includes("PERIOD") ? 22 : 14)), rows: [header, ...dataRows] },
    ...parts.map((p) => {
      const t = wideTable(p.result);
      return {
        name: p.title, freezeRows: 4, widths: [16, ...t.header.slice(1).map((h) => Math.max(12, Math.min(28, h.length + 2)))],
        rows: [
          [{ v: p.title, s: STYLE.title }],
          [{ v: `${p.result.measure.name} (${p.result.measure.unit}) · ${p.result.period.from} to ${p.result.period.to} · participants only${context.demo ? " · DEMO DATA, invented" : ""}`, s: STYLE.note }],
          [],
          t.header.map((h) => ({ v: h, s: STYLE.header })),
          ...t.rows.map((r) => r.map((v, i) => (i === 0 ? v : typeof v === "number" ? { v, s: numberStyle(t.decimals) } : v))),
          [],
          [{ v: "Notes: .. not available; c confidential; d hidden to protect another figure; n not yet publishable. Full detail and status codes in the Data sheet.", s: STYLE.note }],
        ],
      };
    }),
    { name: "Definitions", freezeRows: 1, widths: [18, 26, 16, 12, 34, 60, 50], rows: [["MEASURE", "MEASURE_LABEL", "UNIT", "LEVEL", "METHOD", "DEFINITION", "CAVEAT"].map((v) => ({ v, s: STYLE.header })), ...definitions(parts.map((p) => p.result)).map((d) => [d.MEASURE, d.MEASURE_LABEL, d.UNIT, d.LEVEL, { v: d.METHOD, s: STYLE.wrap }, { v: d.DEFINITION, s: STYLE.wrap }, { v: d.CAVEAT, s: STYLE.wrap }])] },
    { name: "Code lists", freezeRows: 1, autoFilterRow: 0, widths: [18, 12, 40], rows: [["CODE_LIST", "CODE", "LABEL"].map((v) => ({ v, s: STYLE.header })), ...CODE_LISTS] },
  ];
  return writeXlsx(sheets, { title: context.title, creator: PUBLISHER, created: new Date(context.generatedAt) });
}

/** A safe, informative file name: flockence-<title>-<from>_<to>[-DEMO].<ext> */
export function exportFileName(title, period, ext, demo) {
  const slug = String(title).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "export";
  return `flockence-${slug}${period ? `-${period.from}_${period.to}` : ""}${demo ? "-DEMO" : ""}.${ext}`;
}
