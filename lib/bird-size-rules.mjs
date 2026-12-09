// Bird size from the camera, phase 1: collect (owner, 9 Dec 2026). The bird counter's boxes are a rough measure of how
// big the birds are. On an angled, wide-lens camera a bird near the camera looks much bigger than one at the back, so
// sizes are kept per part of the picture (a 3 x 3 grid) and only compared within the same part. Phase 2 will pick, per
// camera, the part where birds are seen most steadily and fit it to the farm's own scale weighings (WeightRecord);
// only then is anything shown. Phase 1 only keeps daily numbers: no pictures, nothing shown, nothing sent.
// Pure, so tested.

import { iou } from "./detector-rules.mjs";

/** Days kept per camera: longer than a broiler flock. */
export const DAYS_KEPT = 120;
/** Only boxes the counter is this sure of are measured (the count itself uses a lower cut-off). */
export const SIZE_MIN_SCORE = 0.5;
/** A part of the picture needs at least this many clean birds in one check for that check to count there. */
export const MIN_BIRDS_PER_CELL = 3;
/** Daytime only (farm time): more birds stand, fewer lie flat and look small. */
export const DAY_HOURS = [7, 17];

const EDGE = 0.01;

/**
 * Boxes clean enough to measure: sure enough, not cut off by the picture's edge, and not overlapping another bird
 * (half-hidden birds look small). Box: [x1, y1, x2, y2, score], fractions of the picture.
 */
export function cleanBoxes(boxes, minScore = SIZE_MIN_SCORE) {
  const all = (boxes ?? []).filter((b) => Array.isArray(b) && b.length >= 5 && b.slice(0, 5).every(Number.isFinite) && b[2] > b[0] && b[3] > b[1]);
  return all.filter((b) => b[4] >= minScore && b[0] > EDGE && b[1] > EDGE && b[2] < 1 - EDGE && b[3] < 1 - EDGE
    && !all.some((o) => o !== b && iou(b, o) > 0.05));
}

/** Which part of a 3 x 3 grid the box's centre is in: 0 (upper left) to 8 (lower right). */
export function cellOf(box) {
  const col = Math.min(2, Math.floor(((box[0] + box[2]) / 2) * 3));
  const row = Math.min(2, Math.floor(((box[1] + box[3]) / 2) * 3));
  return row * 3 + col;
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** One check: per grid part with enough clean birds, the number measured and the median log box area. */
export function checkSizes(boxes) {
  const byCell = Array.from({ length: 9 }, () => []);
  for (const b of cleanBoxes(boxes)) byCell[cellOf(b)].push(Math.log((b[2] - b[0]) * (b[3] - b[1])));
  return byCell.map((logs) => (logs.length >= MIN_BIRDS_PER_CELL ? { n: logs.length, logArea: median(logs) } : null));
}

const r5 = (v) => Math.round(v * 1e5) / 1e5;

/**
 * History with one more daytime check. History: { days: { "YYYY-MM-DD": cells } }, where cells[i] is
 * [checks, birds, sum of median log areas, sum of their squares] or null. `day` and `hour` are farm time. Checks
 * outside the day hours, or with no part measured, leave it unchanged. Days older than DAYS_KEPT are dropped.
 */
export function addCheck(history, { day, hour, boxes }) {
  const days = { ...(history && typeof history.days === "object" && history.days ? history.days : {}) };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day ?? "") || !(hour >= DAY_HOURS[0] && hour <= DAY_HOURS[1])) return { days };
  const sizes = checkSizes(boxes);
  if (!sizes.some(Boolean)) return { days };
  const cells = Array.isArray(days[day]) && days[day].length === 9 ? days[day].map((c) => (Array.isArray(c) ? [...c] : null)) : Array(9).fill(null);
  sizes.forEach((s, i) => {
    if (!s) return;
    const [checks, birds, sum, sum2] = cells[i] ?? [0, 0, 0, 0];
    cells[i] = [checks + 1, birds + s.n, r5(sum + s.logArea), r5(sum2 + s.logArea * s.logArea)];
  });
  days[day] = cells;
  const cutoff = new Date(Date.parse(`${day}T00:00:00Z`) - DAYS_KEPT * 86_400_000).toISOString().slice(0, 10);
  for (const d of Object.keys(days)) if (d < cutoff) delete days[d];
  return { days };
}

/** A day's typical box area in one grid part (fraction of the picture), with the number of checks, or null. */
export function daySize(cells, cell) {
  const c = Array.isArray(cells) ? cells[cell] : null;
  if (!Array.isArray(c) || !(c[0] > 0)) return null;
  return { area: Math.exp(c[2] / c[0]), checks: c[0], birds: c[1] };
}
