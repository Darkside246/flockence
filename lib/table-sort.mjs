// Directive §53: sorting where supported. Pure rules shared by every sortable farm table.
// A value that is not known (null, empty, not a number, an invalid date) always sorts last, whichever way the column
// is sorted: a missing figure is never treated as 0 and never jumps to the top. Ties keep the server's order.

/** @param {unknown} v */
export function isUnknown(v) {
  return v == null || v === "" || (typeof v === "number" && !Number.isFinite(v)) || (v instanceof Date && Number.isNaN(v.getTime()));
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** Compare two known values: dates by time, numbers numerically, words alphabetically ("Pen 2" before "Pen 10"). */
export function compareKnown(a, b) {
  const x = a instanceof Date ? a.getTime() : a;
  const y = b instanceof Date ? b.getTime() : b;
  if (typeof x === "number" && typeof y === "number") return x - y;
  return collator.compare(String(x), String(y));
}

/**
 * @template Row
 * @param {Row[]} rows
 * @param {(row: Row) => unknown} value
 * @param {"asc" | "desc"} direction
 * @returns {Row[]} a new array; the input is not changed
 */
export function sortRows(rows, value, direction) {
  const known = [], unknown = [];
  rows.forEach((row, i) => { const v = value(row); (isUnknown(v) ? unknown : known).push({ row, v, i }); });
  const sign = direction === "desc" ? -1 : 1;
  known.sort((a, b) => sign * compareKnown(a.v, b.v) || a.i - b.i);
  return [...known.map((k) => k.row), ...unknown.map((u) => u.row)];
}

/**
 * The sort after a header is pressed: a new column starts in its natural direction (words A to Z, figures and dates
 * largest or newest first); pressing the same column again reverses it.
 * @param {{ key: string, direction: "asc" | "desc" } | null} current
 * @param {string} key
 * @param {"asc" | "desc"} first
 */
export function nextSort(current, key, first) {
  if (!current || current.key !== key) return { key, direction: first };
  return { key, direction: current.direction === "asc" ? "desc" : "asc" };
}

/** aria-sort for a header: only the sorted column carries it. */
export function ariaSort(current, key) {
  if (!current || current.key !== key) return undefined;
  return current.direction === "asc" ? "ascending" : "descending";
}
