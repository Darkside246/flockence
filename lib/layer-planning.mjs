// Layer flock planning (owner, 4 Dec 2026: "layers stay around 2 years, broilers every 6 weeks"). A layer flock is
// planned over its laying life: age and stage, its weekly laying rate against its own best week, the planned end of lay
// and when to order the replacements. Pure, so every date and rate is tested without a database.
//
// Honesty rules: the age is "recorded" only from a hatch date; from the age typed at setup it is an estimate and says so;
// otherwise it is unknown, never guessed. Stage ages and end of lay are farm planning settings, not breed standards
// (no verified breed guide is held, KNOWN_ISSUES KI-17), and the rate is compared with the flock's own best week only.

import { henDayProduction } from "./farm-engine.mjs";

const DAY = 86_400_000;
const WEEK = 7 * DAY;

/** Farm planning settings, changed by the owner or a supervisor. Defaults: about two years (owner), lay at 18 weeks. */
export const LAYER_PLANNING_DEFAULTS = Object.freeze({ endOfLayWeeks: 100, pointOfLayWeeks: 18, orderLeadWeeks: 4 });
export const LAYER_PLANNING_LIMITS = Object.freeze({ endOfLayWeeks: [40, 160], pointOfLayWeeks: [14, 26], orderLeadWeeks: [0, 26] });

/** Valid settings from a stored or submitted value; anything missing or out of range falls back to the default. */
export function layerPlanningSettings(value) {
  const out = { ...LAYER_PLANNING_DEFAULTS };
  for (const [key, [min, max]] of Object.entries(LAYER_PLANNING_LIMITS)) {
    const n = Number(value?.[key]);
    if (Number.isInteger(n) && n >= min && n <= max) out[key] = n;
  }
  if (out.pointOfLayWeeks >= out.endOfLayWeeks) out.pointOfLayWeeks = LAYER_PLANNING_DEFAULTS.pointOfLayWeeks;
  return out;
}

/** Which submitted fields are invalid (for a clear message instead of a silent fallback when saving). */
export function invalidLayerPlanningFields(value) {
  const bad = Object.entries(LAYER_PLANNING_LIMITS).filter(([key, [min, max]]) => {
    const n = Number(value?.[key]);
    return !Number.isInteger(n) || n < min || n > max;
  }).map(([key]) => key);
  if (!bad.length && Number(value.pointOfLayWeeks) >= Number(value.endOfLayWeeks)) bad.push("pointOfLayWeeks");
  return bad;
}

const SETUP_AGE = /Approximate age at setup: (\d{1,3}) weeks/;

/**
 * When the flock hatched, and how that is known: "recorded" (hatch date), "estimated" (age typed at Farm setup, counted
 * from the start date), or null when it cannot be known.
 * @param {{ hatchDate?: Date | string | null, startDate?: Date | string | null, placementNotes?: string | null }} batch
 */
export function layerHatch(batch) {
  // A hatch date worked out from the age when bought (lib/flock-age.mjs) is an estimate, not a record.
  if (batch?.hatchDate) return { hatch: new Date(batch.hatchDate), basis: batch.lifecycleDateSource === "PURCHASE_AGE_ESTIMATE" ? "estimated" : "recorded" };
  // Farm setup writes "Approximate age at setup: N weeks" into the flock's placement notes (lib/farm-setup-flocks.ts).
  const weeks = SETUP_AGE.exec(String(batch?.placementNotes ?? ""))?.[1];
  if (weeks != null && batch?.startDate) return { hatch: new Date(new Date(batch.startDate).getTime() - Number(weeks) * WEEK), basis: "estimated" };
  return { hatch: null, basis: null };
}

/** The stage a flock of this age is usually in, by the farm's planning ages. */
export function expectedLayerStage(ageWeeks, settings = LAYER_PLANNING_DEFAULTS) {
  if (ageWeeks == null || !Number.isFinite(ageWeeks)) return null;
  const s = layerPlanningSettings(settings);
  if (ageWeeks < 6) return { key: "chick", label: "Chick (brooding)" };
  if (ageWeeks < s.pointOfLayWeeks - 2) return { key: "grower", label: "Growing pullet" };
  if (ageWeeks < s.pointOfLayWeeks + 2) return { key: "point-of-lay", label: "Coming into lay" };
  if (ageWeeks < s.pointOfLayWeeks + 12) return { key: "peak", label: "Peak lay" };
  if (ageWeeks < s.endOfLayWeeks) return { key: "laying", label: "Laying" };
  return { key: "end", label: "Past planned end of lay" };
}

/**
 * Weekly laying rate (hen-day %) for the last `weeks` whole weeks up to today, oldest first. A week with no collection
 * is "not recorded" (null), never 0. Uses the registered hen-day function. A day whose hen count is not known is left
 * out of both eggs and hen-days (never counted as zero hens, which would push the rate up); `daysLeftOut` says how many.
 * @param {{ date: Date | string, totalEggs: number, liveHens: number }[]} collections
 */
export function weeklyHenDay(collections, today, weeks = 12) {
  const end = new Date(today).getTime();
  const out = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const to = end - w * WEEK, from = to - WEEK;
    const inWeek = collections.filter((c) => { const t = new Date(c.date).getTime(); return t > from && t <= to; });
    const counted = inWeek.filter((c) => c.liveHens != null && c.liveHens !== "" && Number.isSafeInteger(Number(c.liveHens)) && Number(c.liveHens) > 0);
    const eggs = inWeek.reduce((a, c) => a + (Number(c.totalEggs) || 0), 0);
    const countedEggs = counted.reduce((a, c) => a + (Number(c.totalEggs) || 0), 0);
    const henDays = counted.reduce((a, c) => a + Number(c.liveHens), 0);
    const r = counted.length ? henDayProduction(countedEggs, henDays) : null;
    // Round once, for display (directive §25).
    out.push({ weekEnding: new Date(to).toISOString().slice(0, 10), days: inWeek.length, eggs, rate: r?.ok ? Math.round(r.exactPercent * 10) / 10 : null, daysLeftOut: inWeek.length - counted.length });
  }
  return out;
}

const DROP_POINTS = 10;

/**
 * The whole plan for one layer flock.
 * @param {{ batch: object, collections: object[], today: Date | string, settings?: object }} input
 */
export function layerPlan({ batch, collections = [], today, settings }) {
  const s = layerPlanningSettings(settings);
  const now = new Date(today).getTime();
  const { hatch, basis } = layerHatch(batch);
  const ageWeeks = hatch ? Math.floor((now - hatch.getTime()) / WEEK) : null;
  const weekly = weeklyHenDay(collections, today, 12);
  const known = weekly.filter((w) => w.rate != null);
  const best = known.length ? known.reduce((a, w) => (w.rate > a.rate ? w : a)) : null;
  const latest = known.length ? known[known.length - 1] : null;
  const dropFromBest = best && latest && latest !== best ? Math.round((best.rate - latest.rate) * 10) / 10 : 0;
  const lastCollection = collections.reduce((a, c) => Math.max(a, new Date(c.date).getTime()), 0);
  const daysSinceCollection = lastCollection ? Math.floor((now - lastCollection) / DAY) : null;

  const at = (weeks) => (hatch ? new Date(hatch.getTime() + weeks * WEEK).toISOString().slice(0, 10) : null);
  const endOfLay = at(s.endOfLayWeeks);
  const chicksBy = hatch ? new Date(hatch.getTime() + (s.endOfLayWeeks - s.pointOfLayWeeks - s.orderLeadWeeks) * WEEK).toISOString().slice(0, 10) : null;
  const pulletsBy = hatch ? new Date(hatch.getTime() + (s.endOfLayWeeks - s.orderLeadWeeks) * WEEK).toISOString().slice(0, 10) : null;
  const todayIso = new Date(now).toISOString().slice(0, 10);

  const flags = [];
  if (best && latest && dropFromBest >= DROP_POINTS) flags.push({ key: "drop", text: `Laying rate is ${dropFromBest} points below this flock's best week (${best.rate}%). Check feed, water, light, heat and health.` });
  if (ageWeeks != null && ageWeeks >= s.pointOfLayWeeks && (daysSinceCollection == null || daysSinceCollection > 2)) flags.push({ key: "records", text: daysSinceCollection == null ? "No egg collections recorded yet." : `No egg collection recorded for ${daysSinceCollection} days.` });
  if (endOfLay && todayIso >= endOfLay) flags.push({ key: "end", text: `Past the planned end of lay (${endOfLay}). Decide whether to keep the flock laying, molt it or sell it as spent hens.` });
  if (chicksBy && todayIso >= chicksBy && endOfLay && todayIso < endOfLay) flags.push({ key: "order", text: `Time to order replacements: chicks were due to be ordered by ${chicksBy}${pulletsBy && todayIso < pulletsBy ? `; ready-to-lay pullets can still be ordered by ${pulletsBy}` : ""}.` });

  return {
    id: batch.id, name: batch.name, recordedStage: batch.layerStage ?? null,
    ageWeeks, ageBasis: basis, expectedStage: expectedLayerStage(ageWeeks, s),
    weekly, bestRate: best?.rate ?? null, bestWeekEnding: best?.weekEnding ?? null, latestRate: latest?.rate ?? null, dropFromBest,
    daysSinceCollection, endOfLay, weeksToEndOfLay: ageWeeks == null ? null : s.endOfLayWeeks - ageWeeks,
    orderChicksBy: chicksBy, orderPulletsBy: pulletsBy, flags,
  };
}
