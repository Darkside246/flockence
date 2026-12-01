// AgriData publishing rules (milestone 1c). Pure, so every rule is tested without a database. No figure that leaves a
// farm's own view is built any other way. Participant totals are never national figures.

/** Bump when a rule or a definition changes; every figure carries it. */
export const METHODOLOGY_VERSION = "2026.12-1";

export const DEFAULT_RULES = Object.freeze({ minFarms: 5, dominanceShare: 0.6, publicationDelayDays: 90 });

/** Dataset categories a farm may choose to share, and what each holds. Sales prices are the most sensitive. */
export const DATASETS = Object.freeze({
  FLOCK_POPULATION: "Birds placed, live birds and flock age, by month",
  MORTALITY: "Birds that died, were culled or went missing, by month",
  FEED: "Feed bought, put out and counted in store, by month",
  SLAUGHTER: "Birds slaughtered, condemned, dead on arrival, live and dressed weight, by month",
  SALES_PRICES: "Sale prices and quantities, by month and product (aggregated and delayed only)",
  FARM_PROFILE: "Parish, housing capacity and type of operation (never the exact location)",
});
export const DATASET_KEYS = Object.keys(DATASETS);

const round = (n, places = 3) => Math.round(n * 10 ** places) / 10 ** places;

/**
 * One published figure from many farms' contributions, or a suppressed one with the reason.
 * contributions: [{ farmId, value }] (one row per farm; values of the same farm are added).
 * Suppressed when fewer than minFarms contributed, or when one farm makes up more than dominanceShare of the total
 * (otherwise a large producer's figure could be read back from the total).
 */
export function aggregateFigure({ metric, unit, periodStart, periodEnd, contributions = [], rules = DEFAULT_RULES, now = new Date() }) {
  const r = { ...DEFAULT_RULES, ...rules };
  const byFarm = new Map();
  let missing = 0;
  for (const c of contributions) {
    const v = typeof c?.value === "number" ? c.value : c?.value == null ? null : Number(c.value);
    if (v === null || !Number.isFinite(v)) { missing += 1; continue; } // missing is never zero
    byFarm.set(c.farmId, (byFarm.get(c.farmId) ?? 0) + v);
  }
  const farms = byFarm.size;
  const total = [...byFarm.values()].reduce((s, v) => s + v, 0);
  const largest = farms ? Math.max(...[...byFarm.values()].map(Math.abs)) : 0;
  const base = {
    metric, unit, periodStart, periodEnd, label: "PARTICIPANTS", methodologyVersion: METHODOLOGY_VERSION,
    rules: { minFarms: r.minFarms, dominanceShare: r.dominanceShare, publicationDelayDays: r.publicationDelayDays },
    contributingFarms: farms, farmsWithoutData: missing,
  };
  const delayed = publicationAllowed(periodEnd, now, r.publicationDelayDays);
  if (!delayed.allowed) return { ...base, published: false, value: null, reason: "DELAY", detail: `Can be published from ${delayed.from}.` };
  if (farms < r.minFarms) return { ...base, published: false, value: null, reason: "TOO_FEW_FARMS", detail: `${farms} farm(s) contributed; at least ${r.minFarms} are needed.` };
  if (Math.abs(total) > 0 && largest / Math.abs(total) > r.dominanceShare) return { ...base, published: false, value: null, reason: "DOMINANT_FARM", detail: `One farm makes up more than ${Math.round(r.dominanceShare * 100)}% of the total.` };
  return { ...base, published: true, value: round(total), reason: null, detail: null };
}

/** A period may be published only once its end is older than the publication delay. */
export function publicationAllowed(periodEnd, now = new Date(), delayDays = DEFAULT_RULES.publicationDelayDays) {
  const end = new Date(periodEnd);
  if (!Number.isFinite(end.getTime())) return { allowed: false, from: null };
  const from = new Date(end.getTime() + delayDays * 86_400_000);
  return { allowed: new Date(now).getTime() >= from.getTime(), from: from.toISOString().slice(0, 10) };
}

/** Rules a programme may set: never weaker than the defaults' floor (3 farms, 80% dominance, 30 days delay). */
export function programmeRules(input = {}) {
  const minFarms = Number.isSafeInteger(input.minFarms) ? Math.max(3, input.minFarms) : DEFAULT_RULES.minFarms;
  const dominanceShare = typeof input.dominanceShare === "number" && input.dominanceShare > 0 ? Math.min(0.8, input.dominanceShare) : DEFAULT_RULES.dominanceShare;
  const publicationDelayDays = Number.isSafeInteger(input.publicationDelayDays) ? Math.max(30, input.publicationDelayDays) : DEFAULT_RULES.publicationDelayDays;
  return { minFarms, dominanceShare, publicationDelayDays };
}

/** Datasets a farm may grant: known ones only, no duplicates. */
export function cleanDatasets(list) {
  return Array.isArray(list) ? [...new Set(list.filter((d) => DATASET_KEYS.includes(d)))] : [];
}

/** Whether a consent row lets a programme receive a dataset at a moment. */
export function consentCovers(consent, dataset, at = new Date()) {
  if (!consent || consent.withdrawnAt) return false;
  const t = new Date(at).getTime();
  if (consent.expiresAt && new Date(consent.expiresAt).getTime() <= t) return false;
  if (new Date(consent.grantedAt).getTime() > t) return false;
  return Array.isArray(consent.datasets) && consent.datasets.includes(dataset);
}
