/**
 * Thermometer history from a CSV export (owner, 9 Dec 2026): the Govee Home app's "Export data" file (sent by email) and
 * similar ones.
 *
 *   Timestamp for sample frequency every 1 min min, Temperature_Celsius,Relative_Humidity
 *   2026-07-11 17:07:00,28.7,79.9
 *
 * Times are the farm's own clock (no time zone in the file). Rows are averaged into 5-minute buckets: live sensors are
 * read every 5 to 10 minutes, and a month of 1-minute rows per thermometer would crowd out the readings the heat
 * forecast and hot-hours suggestion look at. Pure: runs in the browser (parsing) and on the server (checking again).
 */

export const BUCKET_MINUTES = 5;
export const CSV_DEVICES = Object.freeze(["GOVEE", "OTHER"]);
export const MAX_ROWS_PER_REQUEST = 2000;
export const TEMP_RANGE_C = Object.freeze([-20, 70]);

const STAMP = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/;

/** "YYYY-MM-DD HH:MM" of the 5-minute bucket a farm-clock time falls in, or null when it is not a real time. */
export function bucketOf(stamp, minutes = BUCKET_MINUTES) {
  const m = STAMP.exec(String(stamp ?? "").trim().replace(/\//g, "-"));
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  const check = new Date(Date.UTC(y, mo - 1, d, h, mi));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d || h > 23 || mi > 59) return null;
  const b = Math.floor(mi / minutes) * minutes;
  return `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${String(b).padStart(2, "0")}`;
}

function splitLine(line, sep) {
  return line.split(sep).map((c) => c.trim().replace(/^"(.*)"$/, "$1").trim());
}

/**
 * Parses the file text. Returns { ok: true, rows: [{ local, c, rh }], read, skipped, first, last, fahrenheit } with one
 * averaged row per 5-minute bucket, oldest first, or { ok: false, error } when the columns cannot be found.
 */
export function parseThermometerCsv(text) {
  const lines = String(text ?? "").replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { ok: false, error: "The file has no readings." };
  const sep = (lines[0].match(/;/g)?.length ?? 0) > (lines[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  const head = splitLine(lines[0], sep).map((h) => h.toLowerCase());
  const time = head.findIndex((h) => /time|date/.test(h));
  const temp = head.findIndex((h) => /temp/.test(h));
  const hum = head.findIndex((h) => /humid|\brh\b/.test(h));
  if (time < 0 || temp < 0) return { ok: false, error: "Could not find the time and temperature columns." };
  // Where the file came from, kept with each reading (source "CSV_GOVEE"), so shared data stays traceable later.
  const device = /sample frequency/.test(head[time] ?? "") ? "GOVEE" : "OTHER"; // Govee's header: "Timestamp for sample frequency every 1 min"
  const fahrenheit = /fahrenheit|°f|\(f\)|_f\b/.test(head[temp]);
  const buckets = new Map();
  let read = 0, skipped = 0;
  for (const line of lines.slice(1)) {
    const cells = splitLine(line, sep);
    const local = bucketOf(cells[time]);
    let c = Number(cells[temp]);
    const rh = hum >= 0 && cells[hum] !== "" ? Number(cells[hum]) : null;
    if (fahrenheit) c = (c - 32) * 5 / 9;
    if (!local || cells[temp] === "" || !Number.isFinite(c) || c < TEMP_RANGE_C[0] || c > TEMP_RANGE_C[1]
      || (rh != null && (!Number.isFinite(rh) || rh < 0 || rh > 100))) { skipped += 1; continue; }
    read += 1;
    const b = buckets.get(local) ?? { c: 0, n: 0, rh: 0, nh: 0 };
    b.c += c; b.n += 1;
    if (rh != null) { b.rh += rh; b.nh += 1; }
    buckets.set(local, b);
  }
  if (!buckets.size) return { ok: false, error: "No readable rows in the file." };
  const rows = [...buckets].sort(([a], [b]) => (a < b ? -1 : 1)).map(([local, b]) => ({
    local, c: Math.round((b.c / b.n) * 100) / 100, rh: b.nh ? Math.round((b.rh / b.nh) * 10) / 10 : null,
  }));
  return { ok: true, rows, read, skipped, first: rows[0].local, last: rows.at(-1).local, fahrenheit, device };
}

/** A sensor name from the file name: "Smart Thermometer 1_export_202608111704 (1).csv" -> "Smart Thermometer 1". */
export function sensorFromFileName(name) {
  const base = String(name ?? "").replace(/\.[^.]+$/, "").replace(/\s*\(\d+\)$/, "").replace(/_export.*$/i, "").replace(/[_]+/g, " ").trim();
  return base.slice(0, 60) || "Thermometer";
}

/**
 * The real moment of a farm-clock time in a time zone (works for any zone, daylight saving included): guesses UTC,
 * reads what that moment's clock says there, and corrects by the difference, twice.
 */
export function farmLocalToUtc(local, timeZone) {
  const m = STAMP.exec(local);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  const want = Date.UTC(y, mo - 1, d, h, mi);
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  const clock = (ms) => {
    const p = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
    return Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute));
  };
  let guess = want;
  for (let i = 0; i < 2; i++) guess += want - clock(guess);
  return new Date(guess);
}
