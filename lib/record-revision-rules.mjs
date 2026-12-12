/**
 * Inventory fix 1: a second save for the same day never silently replaces what was recorded. Pure rules, so they can
 * be tested without a database; lib/record-revisions.ts writes the history and the routes apply these.
 *
 * Modes for a save when the day already has a record:
 *  - none: fields that were empty are filled and additive amounts are added. If a typed value differs from a recorded
 *    one, nothing is saved and the differences are returned, so the person chooses.
 *  - ADD: as above, and where a value differs the recorded one is kept (what was typed is kept in the history).
 *    Two weighings become one sample: the bird numbers added, the average weighted by them.
 *  - EDIT: the typed values replace the recorded ones. A blank still means "leave as it is"; `clear` empties a field.
 */
import { snapshotOf } from "./record-integrity-rules.mjs";

export const SAVE_MODES = Object.freeze(["ADD", "EDIT"]);

/** Fields that are never compared: bookkeeping, not observations. */
const IGNORED = new Set(["updatedAt", "createdAt"]);

/** { field: [before, after] } for every field whose value changed; null when nothing did. */
export function changedFields(before, after) {
  const b = snapshotOf(before ?? {}), a = snapshotOf(after ?? {});
  const out = {};
  for (const key of new Set([...Object.keys(b), ...Object.keys(a)])) {
    if (IGNORED.has(key)) continue;
    if (JSON.stringify(b[key] ?? null) !== JSON.stringify(a[key] ?? null)) out[key] = [b[key] ?? null, a[key] ?? null];
  }
  return Object.keys(out).length ? out : null;
}

const num = (v) => (v === null || v === undefined || v === "" ? null : Number(v));
const same = (a, b) => (typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 1e-9 : a === b);

/** Two weighings of the same flock on the same day as one sample: birds added, average weighted by them (to the gram). */
export function combineWeights(a, b) {
  const qa = Number(a.quantity), qb = Number(b.quantity);
  const grams = Math.round((qa * Number(a.avgWeightKg) * 1000 + qb * Number(b.avgWeightKg) * 1000) / (qa + qb));
  return { quantity: qa + qb, avgWeightKg: grams / 1000 };
}

/** What happens to a weight when the day already has one. */
export function mergeWeight(existing, entered, mode) {
  if (!existing) return { value: entered, conflict: false, action: "CREATE" };
  // The same weighing again (a resend, or the weights page and the daily check agreeing) is no conflict and no change.
  if (!mode && same(Number(existing.quantity), Number(entered.quantity)) && same(Number(existing.avgWeightKg), Number(entered.avgWeightKg))) {
    return { value: existing, conflict: false, action: null };
  }
  if (mode === "EDIT") return { value: entered, conflict: false, action: "EDIT" };
  if (mode === "ADD") return { value: combineWeights(existing, entered), conflict: false, action: "ADD" };
  return { value: null, conflict: true, action: null };
}

/** Single readings on the daily check: a second, different value is a choice, never a silent replacement. */
export const CHECK_READINGS = Object.freeze({
  temperatureC: "Temperature", humidityPercent: "Humidity", ammoniaPpm: "Ammonia", litterCondition: "Litter condition", waterLiters: "Water used",
});

/**
 * The daily check's own figures after a save, from the stored row and what was typed.
 * @param {Record<string, unknown> | null} existing the stored DailyFlockCheck, or null
 * @param {{ temperatureC?: number|null, humidityPercent?: number|null, ammoniaPpm?: number|null, litterCondition?: string|null,
 *   waterLiters?: number|null, waterFromMeter?: boolean, feedKg?: number|null, avgWeightKg?: number|null, weightSampleQuantity?: number|null,
 *   pantingObserved?: boolean, wingSpreadingObserved?: boolean, notes?: string|null }} entered
 * @param {"ADD"|"EDIT"|null} mode
 * @param {{ clear?: string[] }} [options]
 * @returns {{ values: Record<string, unknown>, conflicts: { field: string, label: string, recorded: unknown, entered: unknown }[], keptOut: Record<string, unknown> }}
 */
export function mergeDailyCheck(existing, entered, mode, { clear = [] } = {}) {
  const e = existing ?? {};
  const values = {}, conflicts = [], keptOut = {};
  const edit = mode === "EDIT";
  for (const [field, label] of Object.entries(CHECK_READINGS)) {
    const was = field === "litterCondition" ? (e[field] || null) : num(e[field]);
    const now = field === "litterCondition" ? (entered[field] || null) : num(entered[field]);
    if (field === "waterLiters" && entered.waterFromMeter && now != null) {
      // Litres worked out from a meter or tank reading since the last one: more water used that day, added.
      values[field] = Math.round(((was ?? 0) + now) * 1000) / 1000;
      continue;
    }
    if (now == null) values[field] = edit && clear.includes(field) ? null : was;
    else if (was == null || same(was, now)) values[field] = now;
    else {
      conflicts.push({ field, label, recorded: was, entered: now });
      if (edit) values[field] = now;
      else { values[field] = was; keptOut[field] = now; }
    }
  }
  // Feed put out at the check: each save adds its own feed record (D-18), so the day's figure is their sum.
  const feedWas = num(e.feedKg), feedNow = num(entered.feedKg);
  values.feedKg = feedNow == null ? feedWas : Math.round(((feedWas ?? 0) + feedNow) * 1000) / 1000;
  // Weight: combined on Add, replaced on Edit, a choice otherwise.
  const wasW = num(e.avgWeightKg) != null && num(e.weightSampleQuantity) != null ? { quantity: num(e.weightSampleQuantity), avgWeightKg: num(e.avgWeightKg) } : null;
  const nowW = num(entered.avgWeightKg) != null && num(entered.weightSampleQuantity) != null ? { quantity: num(entered.weightSampleQuantity), avgWeightKg: num(entered.avgWeightKg) } : null;
  if (!nowW) {
    const cleared = edit && clear.includes("avgWeightKg");
    values.avgWeightKg = cleared ? null : wasW?.avgWeightKg ?? null;
    values.weightSampleQuantity = cleared ? null : wasW?.quantity ?? null;
  } else {
    const w = mergeWeight(wasW, nowW, mode);
    if (w.conflict) {
      conflicts.push({ field: "avgWeightKg", label: "Weight sample", recorded: wasW, entered: nowW });
      values.avgWeightKg = wasW.avgWeightKg; values.weightSampleQuantity = wasW.quantity;
    } else { values.avgWeightKg = w.value.avgWeightKg; values.weightSampleQuantity = w.value.quantity; }
  }
  // Signs seen stay seen: a later unticked box does not take them back (only an Edit that clears them does).
  for (const field of ["pantingObserved", "wingSpreadingObserved"]) values[field] = edit && clear.includes(field) ? false : Boolean(e[field]) || Boolean(entered[field]);
  // Notes are added to, never replaced, unless edited.
  const notesWas = e.notes ? String(e.notes) : "", notesNow = entered.notes ? String(entered.notes).trim() : "";
  values.notes = edit ? (notesNow || (clear.includes("notes") ? null : notesWas || null))
    : notesNow && notesWas && notesNow !== notesWas ? `${notesWas}\n${notesNow}`.slice(0, 2000) : (notesNow || notesWas || null);
  return { values, conflicts, keptOut };
}
