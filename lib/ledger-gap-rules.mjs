// AgriData 1b: rules for the poultry ledger gaps. Pure, so every rule is tested without a database.
import { randomBytes } from "node:crypto";

export const LIVE_DISPOSITIONS = ["LIVE_SALE", "HOUSEHOLD"];
export const REJECTION_REASONS = ["TOO_SMALL", "TOO_LARGE", "SICK_OR_INJURED", "WITHDRAWAL_PERIOD", "PAPERWORK", "CAPACITY", "OTHER"];
export const REJECTED_DISPOSITIONS = ["RETURNED_TO_FARM", "DESTROYED_AT_FACILITY", "SOLD_ELSEWHERE"];
export const DISCREPANCY_REASONS = ["DIED_IN_TRANSIT", "REJECTED_RETURNED", "MISCOUNT", "LOST_OR_STOLEN", "SPOILED", "OTHER"];
export const TRANSFER_STATUSES = ["PENDING", "RECEIVED", "PARTIAL", "REJECTED", "CANCELLED", "EXTERNAL"];

const whole = (n) => Number.isSafeInteger(n) && n >= 0;
const milli = (v) => Math.round(Number(v) * 1000);
const kg3 = (m) => Math.round(m) / 1000;

/** A transfer reference people can read out over the phone: TR-XXXX-XXXX (no 0/O or 1/I). */
export function newTransferReference(bytes = randomBytes(8)) {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const chars = [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
  return `TR-${chars.slice(0, 4)}-${chars.slice(4, 8)}`;
}
export const validTransferReference = (ref) => typeof ref === "string" && /^TR-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/.test(ref.trim().toUpperCase());

/**
 * Feed as entered → kilograms. unit: KG, LB, or BAG:<kg per bag> (every bag size is said, never assumed).
 * Returns { kg, enteredQuantity, enteredUnit } or null when the entry cannot be converted.
 */
export function feedToKg(quantity, unit) {
  const q = Number(quantity);
  if (!Number.isFinite(q) || q < 0 || q > 10_000_000) return null;
  const u = String(unit ?? "").trim().toUpperCase();
  if (u === "KG") return { kg: kg3(milli(q)), enteredQuantity: q, enteredUnit: "KG" };
  if (u === "LB") return { kg: kg3(Math.round(q * 453.59237)), enteredQuantity: q, enteredUnit: "LB" };
  const bag = u.match(/^BAG:(\d+(?:\.\d{1,3})?)$/);
  if (bag && Number(bag[1]) > 0 && Number(bag[1]) <= 1000) return { kg: kg3(Math.round(q * Number(bag[1]) * 1000)), enteredQuantity: q, enteredUnit: `BAG:${Number(bag[1])}` };
  return null;
}

/**
 * Slaughter outcome check, keeping Flockence's existing meaning: every bird sent is exactly one of slaughtered (passed),
 * condemned (failed inspection), dead on arrival, or rejected alive. So sent = slaughtered + condemned + dead on
 * arrival + rejected, and no bird is counted twice. Rejected birds returned to the farm go back into the flock.
 */
export function slaughterOutcome({ sent, slaughtered, condemned = 0, deadOnArrival = 0, rejected = 0, rejectionReason = null, rejectedDisposition = null }) {
  for (const [name, v] of Object.entries({ sent, slaughtered, condemned, deadOnArrival, rejected })) {
    if (!whole(v)) return { ok: false, error: `${name} must be a whole number of 0 or more.` };
  }
  if (sent < 1) return { ok: false, error: "At least one bird must be sent." };
  if (slaughtered + condemned + deadOnArrival + rejected !== sent) return { ok: false, error: "Every bird sent must be accounted for once: slaughtered + condemned + dead on arrival + rejected must equal the birds sent." };
  if (rejected > 0 && !REJECTION_REASONS.includes(rejectionReason)) return { ok: false, error: "Say why the birds were rejected." };
  if (rejected > 0 && !REJECTED_DISPOSITIONS.includes(rejectedDisposition)) return { ok: false, error: "Say what happened to the rejected birds." };
  if (rejected === 0 && (rejectionReason || rejectedDisposition)) return { ok: false, error: "A rejection reason needs a number of rejected birds." };
  return { ok: true, accepted: slaughtered, unaccounted: 0, returnedToFarm: rejectedDisposition === "RETURNED_TO_FARM" ? rejected : 0 };
}

/**
 * The receiver's answer to a transfer. received ≤ sent; anything short needs a reason. DIED_IN_TRANSIT is dead on
 * arrival (a transit loss); REJECTED_RETURNED goes back to the sender's flock; any other shortfall (miscount, lost)
 * stays visible on the transfer as unresolved, never silently erased.
 */
export function transferReceipt({ sent, received, reason = null, kind = "BIRDS" }) {
  const s = Number(sent), r = Number(received);
  if (kind === "BIRDS" && (!whole(s) || !whole(r))) return { ok: false, error: "Birds are counted in whole numbers." };
  if (!(r >= 0) || !(s > 0)) return { ok: false, error: "Enter how many were received (0 or more)." };
  if (r > s) return { ok: false, error: "More cannot be received than were sent. If more arrived, record the extra separately." };
  const short = kind === "BIRDS" ? s - r : kg3(milli(s) - milli(r));
  if (short > 0 && !DISCREPANCY_REASONS.includes(reason)) return { ok: false, error: "Fewer were received than sent: say why." };
  const status = r === 0 ? "REJECTED" : short > 0 ? "PARTIAL" : "RECEIVED";
  // Industry practice (owner's decision, Dec 2026): birds that die on the road are dead on arrival, a transit loss of
  // the sender's dispatch, kept out of either flock's on-farm mortality. Refused birds go back to the sender.
  const deadOnArrival = kind === "BIRDS" && reason === "DIED_IN_TRANSIT" ? short : 0;
  const returnedToSender = reason === "REJECTED_RETURNED" ? short : 0;
  return { ok: true, status, short, deadOnArrival, returnedToSender, unresolved: kind === "BIRDS" ? short - deadOnArrival - returnedToSender : (reason === "REJECTED_RETURNED" ? 0 : short) };
}

/**
 * Feed store reconciliation for one feed between two physical counts.
 *   book closing = opening count + purchases + transfers in − issued to pens + returned to store − transfers out
 *   variance = physical closing count − book closing
 * Spillage and leftovers happen in the feeders, after the feed left the store, so they never change store stock.
 * Without an opening count the period is NOT_RECONCILED: no book figure, no variance, never zero.
 * movements: [{ kind: "PURCHASE" | "TRANSFER_IN" | "ISSUED" | "RETURNED" | "TRANSFER_OUT", kg, at }]
 */
export function storeReconciliation({ opening, closing, movements = [] }) {
  if (!opening) return { status: "NOT_RECONCILED", reason: "No physical count at the start of the period.", bookKg: null, varianceKg: null };
  if (!closing) return { status: "NOT_RECONCILED", reason: "No physical count at the end of the period yet.", bookKg: null, varianceKg: null, openingKg: Number(opening.kg) };
  const from = new Date(opening.at).getTime(), to = new Date(closing.at).getTime();
  if (!(to > from)) return { status: "NOT_RECONCILED", reason: "The closing count must be after the opening count.", bookKg: null, varianceKg: null };
  const sign = { PURCHASE: +1, TRANSFER_IN: +1, RETURNED: +1, ISSUED: -1, TRANSFER_OUT: -1 };
  const totals = { PURCHASE: 0, TRANSFER_IN: 0, ISSUED: 0, RETURNED: 0, TRANSFER_OUT: 0 };
  let book = milli(opening.kg);
  for (const m of movements) {
    const at = new Date(m.at).getTime();
    if (!(m.kind in sign) || !(at > from && at <= to)) continue;
    book += sign[m.kind] * milli(m.kg);
    totals[m.kind] += milli(m.kg);
  }
  const variance = milli(closing.kg) - book;
  return {
    status: "RECONCILED",
    openingKg: kg3(milli(opening.kg)), closingKg: kg3(milli(closing.kg)), bookKg: kg3(book), varianceKg: kg3(variance),
    purchasedKg: kg3(totals.PURCHASE), transferredInKg: kg3(totals.TRANSFER_IN), issuedKg: kg3(totals.ISSUED),
    returnedKg: kg3(totals.RETURNED), transferredOutKg: kg3(totals.TRANSFER_OUT),
    basis: "Opening count + bought + received from other farms − put out to pens + taken back − sent to other farms, against the closing count.",
  };
}

/** A count that differs from the books by more than 0.5 kg (or 1%) needs a reason. */
export function countNeedsReason(bookKg, countedKg) {
  if (bookKg === null || bookKg === undefined) return false;
  const gap = Math.abs(Number(countedKg) - Number(bookKg));
  return gap > Math.max(0.5, Math.abs(Number(bookKg)) * 0.01);
}

/** Split or merge legs: whole numbers above 0, sources never the target, no flock twice. */
export function lineageCheck({ kind, sources, targets }) {
  if (kind !== "SPLIT" && kind !== "MERGE") return { ok: false, error: "Choose split or merge." };
  if (kind === "SPLIT" && sources.length !== 1) return { ok: false, error: "A split has one source flock." };
  if (kind === "SPLIT" && targets.length < 1) return { ok: false, error: "A split needs at least one new or existing flock to move birds into." };
  if (kind === "MERGE" && targets.length !== 1) return { ok: false, error: "A merge has one target flock." };
  if (kind === "MERGE" && sources.length < 2 && !targets[0]?.existingBatchId) return { ok: false, error: "A merge needs at least two flocks, or one flock moved into an existing flock." };
  const legs = kind === "SPLIT" ? targets : sources;
  if (!legs.every((l) => Number.isSafeInteger(l.quantity) && l.quantity > 0)) return { ok: false, error: "Each move must be a whole number of birds above 0." };
  const ids = [...sources.map((s) => s.batchId), ...targets.filter((t) => t.existingBatchId).map((t) => t.existingBatchId)];
  if (new Set(ids).size !== ids.length) return { ok: false, error: "A flock cannot be both a source and a target, or appear twice." };
  return { ok: true, total: legs.reduce((s, l) => s + l.quantity, 0) };
}
