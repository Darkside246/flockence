// Owner decision D-17 (KI-15, directive §13): the live hens on an egg collection are the flock ledger's live birds on
// the collection date, never a typed number. A different count is recorded as a bird count or loss, which then changes
// this figure everywhere. Unknown is never 0: when the flock's records do not add up, the collection is not saved.

/**
 * ledger: the result of loadFlockLedger(tx, batchId, date) (null when the flock is not found).
 * Returns { ok: true, live } or { ok: false, error } with a sentence a farmer can act on.
 */
export function ledgerHensOnDate(ledger, dateText) {
  const on = dateText ? ` on ${String(dateText).slice(0, 10)}` : "";
  if (!ledger) return { ok: false, error: "Flock not found." };
  const live = ledger.balance?.live;
  if (!ledger.balance?.ok || !Number.isSafeInteger(live)) {
    return { ok: false, error: `The flock's bird numbers do not add up${on}, so its live hens are not known. Correct the flock's records (Flocks page, Flock numbers) before recording eggs.${ledger.balance?.error ? " " + ledger.balance.error : ""}` };
  }
  if (live < 1) return { ok: false, error: `The flock's records show no live hens${on}. Check the flock's losses and sales before recording eggs.` };
  return { ok: true, live };
}
