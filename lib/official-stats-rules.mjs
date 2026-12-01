// Official statistics in the AgriData Studio: imports from published sources (Barbados Statistical Service, FAOSTAT,
// WITS / UN Comtrade). Pure rules, tested without a database. Official figures are already public, so the participant
// disclosure rules don't apply; they are always labelled with their source and licence and never mixed with
// participants' figures.

/** The import template (tidy, one row per figure, SDMX-style column names). */
export const REQUIRED_COLUMNS = Object.freeze(["TIME_PERIOD", "SERIES_CODE", "SERIES_LABEL", "MEASURE", "UNIT", "OBS_VALUE"]);
export const OPTIONAL_COLUMNS = Object.freeze(["REF_AREA", "PARTNER_AREA", "OBS_STATUS", "NOTE"]);
export const MAX_ROWS = 50_000;
export const MAX_BYTES = 8 * 1024 * 1024;
const OBS_STATUSES = new Set(["A", "E", "P", "M", "B"]); // normal, estimated, provisional, missing, break in series
const AREA = /^BB(-(0[1-9]|1[01]))?$/;
const CODE = /^[A-Za-z0-9_.\-]{1,40}$/;
const PARTNER = /^[A-Z]{3}$/;
const NUMBER = /^-?\d+(\.\d+)?$/;

/** RFC 4180 CSV: quotes, doubled quotes, commas and line breaks inside quotes, CRLF or LF, optional UTF-8 BOM. */
export function parseCsv(text) {
  const s = String(text ?? "").replace(/^﻿/, "");
  const rows = [];
  let row = [], field = "", quoted = false, i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"') { if (s[i + 1] === '"') { field += '"'; i += 2; continue; } quoted = false; i += 1; continue; }
      field += ch; i += 1; continue;
    }
    if (ch === '"' && field === "") { quoted = true; i += 1; continue; }
    if (ch === ",") { row.push(field); field = ""; i += 1; continue; }
    if (ch === "\r" || ch === "\n") {
      row.push(field); field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
      i += ch === "\r" && s[i + 1] === "\n" ? 2 : 1;
      continue;
    }
    field += ch; i += 1;
  }
  if (field !== "" || row.length) { row.push(field); if (row.length > 1 || row[0] !== "") rows.push(row); }
  return rows;
}

const pad = (n) => String(n).padStart(2, "0");
const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** ISO 8601 / SDMX periods: 2021 (annual), 2021-Q4 (quarterly), 2021-10 or 2021-M10 (monthly). */
export function parsePeriod(value) {
  const v = String(value ?? "").trim().toUpperCase();
  let m = /^(\d{4})$/.exec(v);
  if (m) return { freq: "A", timePeriod: m[1], start: `${m[1]}-01-01`, end: `${m[1]}-12-31` };
  m = /^(\d{4})-Q([1-4])$/.exec(v);
  if (m) { const y = Number(m[1]), q = Number(m[2]), sm = (q - 1) * 3 + 1; return { freq: "Q", timePeriod: `${y}-Q${q}`, start: `${y}-${pad(sm)}-01`, end: `${y}-${pad(sm + 2)}-${lastDay(y, sm + 2)}` }; }
  m = /^(\d{4})-M?(0[1-9]|1[0-2])$/.exec(v);
  if (m) { const y = Number(m[1]), mo = Number(m[2]); return { freq: "M", timePeriod: `${y}-${pad(mo)}`, start: `${y}-${pad(mo)}-01`, end: `${y}-${pad(mo)}-${lastDay(y, mo)}` }; }
  return null;
}

/**
 * Checks an import file. Returns { rows, errors, summary }. Any error means nothing is imported: a partial import of
 * official statistics would be worse than none. At most 25 errors are listed, each with its line number.
 */
export function checkOfficialCsv(text, { maxRows = MAX_ROWS } = {}) {
  const errors = [];
  if (String(text ?? "").length > MAX_BYTES) return { rows: [], errors: [{ line: 0, message: "The file is larger than 8 MB. Split it by year." }], summary: null };
  const table = parseCsv(text);
  if (!table.length) return { rows: [], errors: [{ line: 0, message: "The file is empty." }], summary: null };
  const header = table[0].map((h) => h.trim().toUpperCase());
  const missing = REQUIRED_COLUMNS.filter((c) => !header.includes(c));
  if (missing.length) return { rows: [], errors: [{ line: 1, message: `Missing column(s): ${missing.join(", ")}. Download the template for the expected columns.` }], summary: null };
  const unknown = header.filter((h) => h && !REQUIRED_COLUMNS.includes(h) && !OPTIONAL_COLUMNS.includes(h));
  if (unknown.length) errors.push({ line: 1, message: `Unknown column(s): ${unknown.join(", ")}.` });
  const body = table.slice(1);
  if (body.length > maxRows) return { rows: [], errors: [{ line: 0, message: `At most ${maxRows.toLocaleString("en-GB")} rows per import.` }], summary: null };
  const at = (row, col) => { const i = header.indexOf(col); return i < 0 ? "" : String(row[i] ?? "").trim(); };
  const rows = [];
  const seen = new Set();
  body.forEach((r, k) => {
    const line = k + 2;
    const fail = (message) => { if (errors.length < 25) errors.push({ line, message }); };
    if (r.length !== header.length) { fail(`Expected ${header.length} fields, found ${r.length}.`); return; }
    const period = parsePeriod(at(r, "TIME_PERIOD"));
    if (!period) { fail(`TIME_PERIOD "${at(r, "TIME_PERIOD")}" is not 2021, 2021-Q4 or 2021-10.`); return; }
    const seriesCode = at(r, "SERIES_CODE"), measure = at(r, "MEASURE").toUpperCase(), unit = at(r, "UNIT");
    if (!CODE.test(seriesCode)) { fail("SERIES_CODE must be 1–40 letters, digits, dots, dashes or underscores."); return; }
    if (!CODE.test(measure)) { fail("MEASURE must be 1–40 letters, digits, dots, dashes or underscores."); return; }
    const seriesLabel = at(r, "SERIES_LABEL");
    if (!seriesLabel || seriesLabel.length > 200) { fail("SERIES_LABEL is required (at most 200 characters)."); return; }
    if (!unit || unit.length > 20) { fail("UNIT is required (at most 20 characters, for example BBD, KG, HEAD)."); return; }
    const refArea = (at(r, "REF_AREA") || "BB").toUpperCase();
    if (!AREA.test(refArea)) { fail(`REF_AREA "${refArea}" must be BB or a parish code BB-01 to BB-11.`); return; }
    const partnerArea = at(r, "PARTNER_AREA").toUpperCase() || null;
    if (partnerArea && !PARTNER.test(partnerArea)) { fail(`PARTNER_AREA "${partnerArea}" must be a 3-letter ISO country code.`); return; }
    const obsStatus = (at(r, "OBS_STATUS") || "A").toUpperCase();
    if (!OBS_STATUSES.has(obsStatus)) { fail(`OBS_STATUS "${obsStatus}" must be A, E, P, M or B.`); return; }
    const raw = at(r, "OBS_VALUE");
    let value = null;
    if (raw === "") { if (obsStatus !== "M") { fail("OBS_VALUE is empty; use OBS_STATUS M for a missing value."); return; } }
    else if (!NUMBER.test(raw)) { fail(`OBS_VALUE "${raw}" must be a plain number with a "." decimal point and no thousands separators.`); return; }
    else value = Number(raw);
    const note = at(r, "NOTE").slice(0, 300) || null;
    const key = [period.timePeriod, seriesCode, measure, refArea, partnerArea ?? ""].join("|");
    if (seen.has(key)) { fail(`Duplicate figure for ${seriesCode} ${measure} ${period.timePeriod}${partnerArea ? " " + partnerArea : ""}.`); return; }
    seen.add(key);
    rows.push({ seriesCode, seriesLabel, measure, unit, refArea, partnerArea, freq: period.freq, timePeriod: period.timePeriod, periodStart: period.start, periodEnd: period.end, value, obsStatus, note });
  });
  const series = new Set(rows.map((r) => `${r.seriesCode}|${r.measure}`));
  const periods = rows.map((r) => r.periodStart).sort();
  return { rows: errors.length ? [] : rows, errors, summary: rows.length ? { rows: rows.length, series: series.size, from: periods[0], to: periods[periods.length - 1] } : null };
}

/** Import details: a source code, a dataset code, a title and the licence notice the source requires. */
export function checkImportMeta(input) {
  const m = input ?? {};
  const source = String(m.source ?? "").trim().toUpperCase(), dataset = String(m.dataset ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9_]{2,20}$/.test(source)) return { error: "Source: 2–20 capital letters, digits or underscores (for example BSS)." };
  if (!/^[A-Z0-9_]{2,60}$/.test(dataset)) return { error: "Dataset: 2–60 capital letters, digits or underscores (for example BSS_TRADE_IMPORTS)." };
  const title = String(m.title ?? "").trim().slice(0, 200);
  if (title.length < 3) return { error: "Give the import a title." };
  const licence = String(m.licence ?? "").trim().slice(0, 600);
  if (licence.length < 10) return { error: "Paste the source's licence or attribution notice; it is shown with every figure." };
  let sourceUrl = null;
  if (m.sourceUrl) { try { const u = new URL(String(m.sourceUrl)); if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error(); sourceUrl = u.href.slice(0, 500); } catch { return { error: "The source link must be a web address." }; } }
  return { meta: { source, dataset, title, licence, sourceUrl, notes: String(m.notes ?? "").trim().slice(0, 1000) || null } };
}

/** The template users download: the header and three EXAMPLE rows to replace. */
export function templateCsv() {
  const head = [...REQUIRED_COLUMNS, ...OPTIONAL_COLUMNS];
  const rows = [
    ["2021-10", "0207", "Meat and edible offal of poultry (HS 0207)", "IMPORT_VALUE", "BBD", "123456.78", "BB", "USA", "A", "EXAMPLE: replace with the published figure"],
    ["2021-10", "0207", "Meat and edible offal of poultry (HS 0207)", "IMPORT_QUANTITY", "KG", "45678", "BB", "USA", "A", "EXAMPLE"],
    ["2022", "POULTRY_STOCKS", "Chickens, stocks", "STOCKS", "HEAD", "", "BB", "", "M", "EXAMPLE: missing value"],
  ];
  return "﻿" + [head, ...rows].map((r) => r.map((v) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(",")).join("\r\n") + "\r\n";
}

/**
 * Observations of one series (and optionally one partner) as the Studio's chart and table shape, labelled OFFICIAL.
 * obs: [{ timePeriod, periodStart, periodEnd, value, obsStatus, partnerArea }] for one series and measure.
 */
export function officialResult(obs, { seriesLabel, measure, unit, source, groupByPartner = false }) {
  const keys = [...new Map(obs.map((o) => [o.timePeriod, o])).values()].sort((a, b) => (a.periodStart < b.periodStart ? -1 : 1));
  const buckets = keys.map((o) => ({ key: o.timePeriod, label: o.timePeriod, from: o.periodStart, to: o.periodEnd }));
  const groups = groupByPartner ? [...new Set(obs.map((o) => o.partnerArea ?? "Total"))].sort() : ["All"];
  const totalFor = (tp, group) => {
    const rows = obs.filter((o) => o.timePeriod === tp && (!groupByPartner || (o.partnerArea ?? "Total") === group));
    const vals = rows.map((o) => o.value).filter((v) => v != null);
    return rows.length ? { value: vals.length ? vals.reduce((s, v) => s + Number(v), 0) : null, status: rows.every((o) => o.obsStatus === "A") ? "A" : rows[0].obsStatus } : null;
  };
  const series = groups.map((group) => ({ group, points: buckets.map((b) => {
    const t = totalFor(b.key, group);
    return { bucket: b.key, label: b.label, from: b.from, to: b.to, published: t?.value != null, value: t?.value ?? null, reason: t?.value != null ? null : "NO_DATA", detail: t && t.status !== "A" ? `Status ${t.status}` : null, contributingFarms: 0 };
  }) }));
  return {
    measure: { id: `official_${measure.toLowerCase()}`, name: `${seriesLabel}: ${measure.replace(/_/g, " ").toLowerCase()}`, short: measure, unit, kind: "SUM", level: "OFFICIAL", definition: `Published by ${source}.`, caveat: "Official statistics as published by the source; not participants' figures.", format: "integer" },
    period: { from: buckets[0]?.from ?? "", to: buckets[buckets.length - 1]?.to ?? "" }, grain: keys[0]?.freq === "Q" ? "quarter" : keys[0]?.freq === "A" ? "year" : "month",
    groupBy: groupByPartner ? "partner" : null, filters: {}, buckets, series, totals: null,
    coverage: { farms: 0, published: series.flatMap((s) => s.points).filter((p) => p.published).length, suppressed: 0 },
    label: "OFFICIAL", methodologyVersion: source, rules: { minFarms: 0, dominanceShare: 1, publicationDelayDays: 0 },
  };
}
