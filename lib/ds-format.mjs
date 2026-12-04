// Shared display rules for the Flockence components (directive §51–§54). One place decides how a missing value, a
// number with a unit and a date look in tables, fields and cards, so every page reads the same way.

/** What a value that is not known shows. Never 0: "unavailable is never zero". */
export const NOT_KNOWN = "—";
export const NOT_KNOWN_LABEL = "Not known";

/**
 * A number for display: grouped digits, a fixed number of decimals when asked, and its unit after a thin space.
 * null, undefined, NaN or ±Infinity shows NOT_KNOWN.
 * @param {number | null | undefined} value
 * @param {{ unit?: string, digits?: number, locale?: string }} [options]
 */
export function formatNumber(value, { unit = "", digits, locale } = {}) {
  if (typeof value !== "number" || !Number.isFinite(value)) return NOT_KNOWN;
  const text = value.toLocaleString(locale, digits == null ? undefined : { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return unit ? `${text} ${unit}` : text;
}

/**
 * A calendar date as "3 Dec 2026" (the format the farm pages already use). Invalid or missing shows NOT_KNOWN.
 * @param {string | Date | null | undefined} value
 * @param {string} [locale]
 */
export function formatDate(value, locale) {
  if (!value) return NOT_KNOWN;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return NOT_KNOWN;
  return d.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/**
 * A moment as "3 Dec 2026, 14:05" in the farm's own time (the browser's): for readings, counts and journeys, which
 * happen at a time of day. Calendar dates (hatch date, use-by date) use formatDate. Invalid or missing shows NOT_KNOWN.
 * @param {string | Date | null | undefined} value
 * @param {string} [locale]
 */
export function formatDateTime(value, locale) {
  if (!value) return NOT_KNOWN;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return NOT_KNOWN;
  return d.toLocaleString(locale, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** True when a cell holds no known value, so the table can label it for screen readers. */
export function isNotKnown(value) {
  return value === null || value === undefined || (typeof value === "number" && !Number.isFinite(value)) || value === NOT_KNOWN;
}
