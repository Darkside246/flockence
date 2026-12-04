/**
 * Layer period indicators (Flockence 2.0 Phase 3b, KI-05, directive §16, §21). Moved out of
 * app/api/layers/performance/route.ts unchanged in meaning, so they can be tested and registered one by one.
 * Every function returns null, never 0, when it cannot be worked out.
 */
const pos = (v) => typeof v === "number" && Number.isFinite(v) && v > 0;

/**
 * Cumulative hen-housed output as the layer performance page has always shown it: recorded eggs to date ÷ hens first
 * placed × 100 (eggs per 100 hens housed). Kept as-is for comparability; see KI-14 before relabelling or changing it.
 * @param {number} eggsToDate
 * @param {number} hensHoused
 */
export function henHousedPer100(eggsToDate, hensHoused) {
  if (!pos(hensHoused) || typeof eggsToDate !== "number" || !Number.isFinite(eggsToDate) || eggsToDate < 0) return null;
  return (eggsToDate / hensHoused) * 100;
}

/**
 * Eggs per hen housed (owner decision D-19, KI-14): recorded eggs to date ÷ hens first placed. The figure farmers and
 * breed guides quote (for example "about 300 eggs per hen housed"). Uses the farm's own placement, so it is specific to
 * each flock. Unknown (no hens placed) is null, never 0.
 * @param {number} eggsToDate
 * @param {number} hensHoused
 */
export function eggsPerHenHoused(eggsToDate, hensHoused) {
  if (!pos(hensHoused) || typeof eggsToDate !== "number" || !Number.isFinite(eggsToDate) || eggsToDate < 0) return null;
  return eggsToDate / hensHoused;
}

/**
 * Egg mass per hen-day (g) = Σ(eggs × average egg weight g) ÷ Σ hen-days. Blank unless every day has a weight sample
 * and there is at least one hen-day.
 * @param {{ totalEggs: number, averageEggWeightG: number | null | undefined, liveHens: number }[]} days
 */
export function eggMassPerHenDay(days) {
  if (!Array.isArray(days) || days.length === 0) return null;
  if (days.some((d) => !pos(Number(d.averageEggWeightG)))) return null;
  const henDays = days.reduce((s, d) => s + d.liveHens, 0);
  if (!pos(henDays)) return null;
  return days.reduce((s, d) => s + d.totalEggs * Number(d.averageEggWeightG), 0) / henDays;
}

/**
 * Feed (or feed cost) per dozen saleable eggs = amount ÷ (saleable eggs ÷ 12). Works for kg and for minor currency units.
 * @param {number} amount
 * @param {number} saleableEggs
 */
export function perDozenSaleable(amount, saleableEggs) {
  if (!pos(saleableEggs) || typeof amount !== "number" || !Number.isFinite(amount) || amount < 0) return null;
  return amount / (saleableEggs / 12);
}
