// Flock mathematics that had no shared implementation before the Flockence 2.0 formula registry.
// Pure functions: no database, no clock. Registered in lib/formula-registry.mjs.
// A metric that cannot be worked out returns null (or { ok: false }), never zero.

const isWhole = (v) => Number.isSafeInteger(v) && v >= 0;
const finitePositive = (v) => typeof v === "number" && Number.isFinite(v) && v > 0;

/**
 * Livability % = (1 − losses ÷ birds that joined the flock) × 100, rounded to 2 decimals.
 * Losses are birds that died, were culled or are confirmed missing. Slaughter, live sales, household use
 * and transfers are not losses. Moved unchanged from lib/flock-cycle.ts (formula flock.livability v1).
 * @param {{ joined: number, losses: number | null }} p
 * @returns {number | null}
 */
export function livabilityPercent({ joined, losses }) {
  if (losses === null || losses === undefined || !isWhole(joined) || joined === 0 || !isWhole(losses)) return null;
  if (losses > joined) return null;
  return Math.round((1 - losses / joined) * 10000) / 100;
}

/**
 * Body-weight uniformity from one weighing session of individually weighed birds.
 * Mean, sample standard deviation (n − 1), coefficient of variation % = SD ÷ mean × 100, and the share of
 * birds within ±10 % of the mean. Needs at least 2 individual weights; a CV from fewer is not meaningful.
 * Uses the sample definition because a weighing is a sample of the flock, not the whole population.
 * @param {number[]} weightsKg individual bird weights in kilograms
 */
export function weightUniformity(weightsKg) {
  if (!Array.isArray(weightsKg)) return { ok: false, status: "MISSING", note: "Needs individual bird weights." };
  const xs = weightsKg.filter(finitePositive);
  if (xs.length !== weightsKg.length) return { ok: false, status: "UNVERIFIED", note: "Every weight must be a positive number of kilograms." };
  if (xs.length < 2) return { ok: false, status: "MISSING", note: "Needs at least 2 individually weighed birds." };
  const n = xs.length;
  const mean = xs.reduce((s, v) => s + v, 0) / n;
  const variance = xs.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1);
  const sd = Math.sqrt(variance);
  // The ±10 % band is tested in whole grams so a bird exactly on the edge is not lost to binary rounding.
  const grams = xs.map((v) => Math.round(v * 1000));
  const totalG = grams.reduce((s, g) => s + g, 0);
  const within = grams.filter((g) => 10 * Math.abs(g * n - totalG) <= totalG).length;
  return {
    ok: true,
    status: "CALCULATED",
    birds: n,
    meanKg: Math.round(mean * 1000) / 1000,
    sdKg: Math.round(sd * 1000) / 1000,
    cvPercent: Math.round((sd / mean) * 10000) / 100,
    uniformityPercent: Math.round((within / n) * 10000) / 100,
    basis: `${n} birds weighed: sample standard deviation ÷ mean × 100; uniformity is the share within ±10 % of the mean.`,
  };
}
