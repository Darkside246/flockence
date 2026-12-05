// A flock's age when its birds did not arrive as day-old chicks (owner, 4 Dec 2026: "people sometimes buy 13-week-old
// pullets or point-of-lay hens instead of raising them from day-old chicks"). The farmer gives the date bought and the
// age then; the hatch date is worked out from them and marked as an estimate. A real hatch date always wins.
// No schema change: the estimated date is stored as the hatch date with lifecycleDateSource "PURCHASE_AGE_ESTIMATE".

const DAY = 86_400_000;
export const MAX_AGE_AT_PURCHASE_WEEKS = 150;

/**
 * @param {{ hatchDate: Date | null, purchaseDate: Date | null, ageAtPurchaseWeeks?: unknown }} input
 * @returns {{ hatchDate: Date | null, source: "HATCH_DATE" | "PURCHASE_AGE_ESTIMATE" | "PURCHASE_DATE_ESTIMATE" | "START_DATE", error?: string }}
 */
export function resolveFlockAge({ hatchDate, purchaseDate, ageAtPurchaseWeeks }) {
  if (hatchDate) return { hatchDate, source: "HATCH_DATE" };
  const given = ageAtPurchaseWeeks !== undefined && ageAtPurchaseWeeks !== null && ageAtPurchaseWeeks !== "";
  if (given) {
    const weeks = Number(ageAtPurchaseWeeks);
    if (!Number.isInteger(weeks) || weeks < 0 || weeks > MAX_AGE_AT_PURCHASE_WEEKS) return { hatchDate: null, source: "START_DATE", error: `Age when bought must be a whole number of weeks from 0 to ${MAX_AGE_AT_PURCHASE_WEEKS}.` };
    if (!purchaseDate) return { hatchDate: null, source: "START_DATE", error: "Enter the date the birds were bought as well as their age then." };
    return { hatchDate: new Date(purchaseDate.getTime() - weeks * 7 * DAY), source: "PURCHASE_AGE_ESTIMATE" };
  }
  if (purchaseDate) return { hatchDate: null, source: "PURCHASE_DATE_ESTIMATE" };
  return { hatchDate: null, source: "START_DATE" };
}

/** The age in whole weeks when bought, for showing an estimated flock back to the farmer. */
export function ageAtPurchaseWeeks(hatchDate, purchaseDate) {
  if (!hatchDate || !purchaseDate) return null;
  const weeks = Math.round((new Date(purchaseDate).getTime() - new Date(hatchDate).getTime()) / (7 * DAY));
  return weeks >= 0 ? weeks : null;
}
