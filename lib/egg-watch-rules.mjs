/**
 * Egg watch (owner, 9 Dec 2026): cameras that can see where hens lay tell the farm when eggs are waiting to be picked
 * up. The egg model (scripts/train-bird-detector.py --label egg) counts eggs in each automatic check of a camera with
 * "Watch for eggs" on; these rules decide when that is worth a message. Pure, so they are tested without a database.
 *
 * - One check is never enough: eggs must reach the farm's number in two checks in a row (a shiny feeder, a light
 *   patch or a bird's head can look like an egg once).
 * - One message per lot of eggs, then one reminder if they are still there after the farm's reminder time (eggs
 *   spoil faster in the heat).
 * - When the count falls to a few, the eggs count as picked up and the next lot can send a message again.
 * - A long gap between checks (camera off, quiet hours) starts again, so an old sighting never joins a new one.
 */
export const EGG_DEFAULTS = Object.freeze({ minEggs: 6, remindHours: 2 });
export const EGG_REMIND_HOURS = Object.freeze([1, 2, 3, 4, 6, 8]);
export const EGG_MIN_SCORE = 0.4;
const GAP_HOURS = 6;
const HOUR = 3_600_000;

export function normaliseEggWatch(input) {
  if (input == null) return { ok: true, eggWatch: { ...EGG_DEFAULTS } };
  if (typeof input !== "object" || Array.isArray(input)) return { ok: false, error: "The egg watch settings are not valid." };
  const minEggs = Number(input.minEggs ?? EGG_DEFAULTS.minEggs);
  if (!Number.isInteger(minEggs) || minEggs < 1 || minEggs > 100) return { ok: false, error: "Eggs before a message must be a whole number from 1 to 100." };
  const remindHours = Number(input.remindHours ?? EGG_DEFAULTS.remindHours);
  if (!EGG_REMIND_HOURS.includes(remindHours)) return { ok: false, error: "Choose when to remind about eggs still waiting." };
  return { ok: true, eggWatch: { minEggs, remindHours } };
}

/** Eggs in view: the most confident egg boxes in any one frame (frames of one check show the same eggs). */
export function eggsSeen(eggFrames, minScore = EGG_MIN_SCORE) {
  if (!Array.isArray(eggFrames) || !eggFrames.length) return null;
  return Math.max(0, ...eggFrames.map((boxes) => (Array.isArray(boxes) ? boxes.filter((b) => Array.isArray(b) && Number(b[4]) >= minScore).length : 0)));
}

/** At or below this many eggs, the lot counts as picked up. */
export const pickedUpAt = (minEggs) => Math.max(1, Math.floor(minEggs / 3));

/**
 * Next state after one check. state: { streak, lastAt, alertedAt, remindedAt, count } or null; check: { count, at }
 * (at in ms). Returns { state, send: null | "EGGS" | "REMINDER", pickedUp: boolean }.
 */
export function nextEggWatch(state, check, settings = EGG_DEFAULTS) {
  const { minEggs, remindHours } = { ...EGG_DEFAULTS, ...settings };
  const count = Number(check?.count), at = Number(check?.at);
  const before = state && typeof state === "object" ? state : {};
  if (!Number.isFinite(count) || count < 0 || !Number.isFinite(at)) return { state: before, send: null, pickedUp: false };
  const gap = Number.isFinite(before.lastAt) && at - before.lastAt > GAP_HOURS * HOUR;
  const s = gap ? { streak: 0, alertedAt: before.alertedAt ?? null, remindedAt: before.remindedAt ?? null } : { ...before };
  let send = null, pickedUp = false;
  if (count >= minEggs) {
    s.streak = (s.streak ?? 0) + 1;
    if (!s.alertedAt && s.streak >= 2) { s.alertedAt = at; s.remindedAt = null; send = "EGGS"; }
    else if (s.alertedAt && !s.remindedAt && at - s.alertedAt >= remindHours * HOUR) { s.remindedAt = at; send = "REMINDER"; }
  } else {
    s.streak = 0;
    if (count <= pickedUpAt(minEggs)) {
      pickedUp = Boolean(s.alertedAt);
      s.alertedAt = null; s.remindedAt = null;
    }
  }
  return { state: { ...s, lastAt: at, count }, send, pickedUp };
}

/** The message for one camera. */
export function eggMessage(send, { count, penName, cameraName, sinceLabel = null, cracked = null }) {
  const place = penName ? `${penName}` : cameraName;
  // The cracked-egg model (owner, 9 Dec 2026): a hint to look, never a promise every crack is seen.
  const crack = Number.isInteger(cracked) && cracked > 0 ? ` ${Math.min(cracked, count)} may be cracked.` : "";
  if (send === "REMINDER") {
    return `Eggs still waiting in ${place}: about ${count} seen${sinceLabel ? ` (first seen ${sinceLabel})` : ""}. In hot weather, collect them soon so they stay fresh.${crack}`;
  }
  return `Eggs to pick up in ${place}: about ${count} seen by the ${cameraName} camera.${crack}`;
}
