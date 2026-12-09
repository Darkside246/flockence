// The last 10 snaps of each camera (owner, 9 Dec 2026): in the hot hours a camera takes a short video every 20
// minutes; the bird counter's boxes from each check are kept, the oldest dropped as a new one comes in. Comparing them
// finds what one picture cannot: a bird lying in exactly the same place for an hour or more while the others move
// (dead or down), and a drop in the birds in view (crowding out of sight at fans or water, or birds missing).
// Only the boxes are kept here, never pictures (those follow the farm's own keep-pictures setting). Pure, so tested.

import { confident, iou, whereInPicture } from "./detector-rules.mjs";

export const SNAPS_KEPT = 10;
/** Boxes kept per snap (the most certain ones), so ten snaps stay small. */
export const BOXES_PER_SNAP = 400;
/** A snap older than this is dropped: a bird "still" across a gap of half a day says nothing. */
export const MAX_AGE_HOURS = 12;

const round3 = (v) => Math.round(v * 1000) / 1000;

/** History with one more snap { at: ISO time, boxes: [[x1, y1, x2, y2, score]], count }, oldest first, at most 10. */
export function addSnap(history, snap) {
  const at = new Date(snap?.at);
  if (Number.isNaN(at.getTime())) return Array.isArray(history) ? history : [];
  const boxes = confident(snap.boxes).sort((a, b) => b[4] - a[4]).slice(0, BOXES_PER_SNAP).map((b) => b.slice(0, 5).map(round3));
  const entry = { at: at.toISOString(), boxes, count: Number.isFinite(snap.count) ? snap.count : boxes.length };
  const since = at.getTime() - MAX_AGE_HOURS * 3_600_000;
  const kept = (Array.isArray(history) ? history : []).filter((s) => {
    const t = new Date(s?.at).getTime();
    return Number.isFinite(t) && t >= since && t < at.getTime() && Array.isArray(s.boxes);
  });
  return [...kept, entry].sort((a, b) => a.at.localeCompare(b.at)).slice(-SNAPS_KEPT);
}

/**
 * Birds in the newest snap that have lain in exactly the same place (box overlap at least sameIou) in every snap for
 * at least minSnaps snaps and minMinutes, while other birds moved. Returns [{ where, box, snaps, minutes }].
 * If almost nothing moved over that time (all resting, or the same picture again), it returns nothing.
 */
export function stillAcrossSnaps(history, { minSnaps = 3, minMinutes = 60, sameIou = 0.85, minMovedShare = 0.2 } = {}) {
  if (!Array.isArray(history) || history.length < minSnaps) return [];
  const latest = history[history.length - 1];
  const now = new Date(latest.at).getTime();
  const boxes = confident(latest.boxes);
  if (!boxes.length) return [];
  const out = [];
  let reach = history.length - 1;
  for (const box of boxes) {
    let i = history.length - 2;
    while (i >= 0 && confident(history[i].boxes).some((b) => iou(box, b) >= sameIou)) i -= 1;
    const first = i + 1;
    const snaps = history.length - first;
    const minutes = Math.round((now - new Date(history[first].at).getTime()) / 60_000);
    if (snaps >= minSnaps && minutes >= minMinutes) {
      out.push({ where: whereInPicture(box), box: box.slice(0, 4), snaps, minutes });
      reach = Math.min(reach, first);
    }
  }
  if (!out.length) return [];
  const older = confident(history[reach].boxes);
  const moved = boxes.filter((box) => !older.some((b) => iou(box, b) >= sameIou)).length;
  if (moved < Math.max(1, Math.round(boxes.length * minMovedShare))) return [];
  return out;
}

/**
 * Fewer birds in view than earlier: the newest count against the median of the earlier snaps (at least 3). Returns
 * { now, before } when it fell by at least `share` and at least `min` birds, otherwise null.
 */
export function countDrop(history, { share = 0.2, min = 5 } = {}) {
  if (!Array.isArray(history) || history.length < 4) return null;
  const counts = history.slice(0, -1).map((s) => s.count).filter(Number.isFinite).sort((a, b) => a - b);
  if (counts.length < 3) return null;
  const before = counts[Math.floor(counts.length / 2)];
  const now = history[history.length - 1].count;
  return Number.isFinite(now) && before - now >= Math.max(min, before * share) ? { now, before } : null;
}

/** What the vision check is told about the snaps, or "" when there is nothing to say. */
export function snapNote(history) {
  const still = stillAcrossSnaps(history);
  const drop = countDrop(history);
  const parts = [];
  if (still.length) parts.push(`Across this camera's last ${history.length} pictures, ${still.length} bird${still.length === 1 ? " has" : "s have"} stayed in exactly the same place while others moved: ${still.map((s) => `${s.where} (${s.snaps} pictures, ${s.minutes} minutes)`).join("; ")}. Look closely at ${still.length === 1 ? "it" : "them"} and list any that look dead or down in stillBirds.`);
  if (drop) parts.push(`Fewer birds are in view than earlier (${drop.now} now, about ${drop.before} in the earlier pictures): say whether birds are crowding out of sight (fans, water, walls) or are missing.`);
  return parts.join(" ");
}
