// Phase 12 / directive §31: the data-quality checks, as pure rules. Each finds a kind of problem in the farm's own
// records, says why it was raised, which records triggered it, which figures it affects, and where to put it right.
// Nothing here changes a record: corrections go through the existing workflows, which keep the original (a cancelled
// record keeps its snapshot, reason, time and who cancelled it). The limits below are Flockence's checks for "worth a
// look", not veterinary or regulatory thresholds.

export const DQ_VERSION = "data-quality-2";

/** Limits used by the checks, in one place so the page can show them. */
export const DQ_LIMITS = Object.freeze({
  duplicateWindowMinutes: 10,   // the same entry saved twice within this long is a likely double entry
  duplicateLookbackDays: 60,
  maxBroilerLiveKg: 6,          // an average live weight above this is more likely grams or a typing slip
  weightDropShare: 0.2,         // a later average weight this much lower than the one before
  weightDropWithinDays: 14,
  weighingGapDays: 10,          // a broiler flock past its first week with no weighing for this long
  eggGapLookbackDays: 14,
  sensorStaleHours: 24,         // a thermometer that sent readings in the last 30 days but none for this long
  transferOpenDays: 3,          // a transfer sent but not received after this long
});

/** What each kind of problem throws off, so the farmer knows why it matters. */
export const DQ_IMPACT = Object.freeze({
  FLOCK: "Live birds everywhere: feed and water per bird, mortality %, FCR, stocking density and sales.",
  DAILY_CHECK: "Unusual-day alerts, water and feed per bird, and the farm's daily record for inspections.",
  FEED: "Feed on hand, Feed buying's reorder suggestion and feed costs.",
  DUPLICATE: "Every total that includes it is counted twice: losses, feed used, costs, FCR.",
  WEIGHT: "Weight forecast, harvest planning, FCR and dressing yield.",
  EGGS: "Laying rate (hen-day %), eggs per hen housed and egg stock.",
  SENSOR: "House temperature alerts and heat-stress guidance.",
  MOVEMENT: "Birds or feed on both farms until the receiving farm records what arrived.",
});

const DAY = 86_400_000;
const dayKey = (d) => new Date(d).toISOString().slice(0, 10);
const time = (d) => new Date(d).getTime();

/**
 * Entries saved twice: the same flock, day, kind and amount, saved within a few minutes of each other.
 * @template {{ id: string, batchId: string, date: Date | string, createdAt: Date | string }} Row
 * @param {Row[]} rows
 * @param {(row: Row) => string} what the fields that must match, besides flock and day
 * @returns {Row[][]} groups of two or more
 */
export function duplicateGroups(rows, what, windowMinutes = DQ_LIMITS.duplicateWindowMinutes) {
  const byKey = new Map();
  for (const r of rows) {
    const key = `${r.batchId}|${dayKey(r.date)}|${what(r)}`;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(r);
  }
  const groups = [];
  for (const list of byKey.values()) {
    if (list.length < 2) continue;
    list.sort((a, b) => time(a.createdAt) - time(b.createdAt));
    let group = [list[0]];
    for (const r of list.slice(1)) {
      if (time(r.createdAt) - time(group.at(-1).createdAt) <= windowMinutes * 60_000) group.push(r);
      else { if (group.length > 1) groups.push(group); group = [r]; }
    }
    if (group.length > 1) groups.push(group);
  }
  return groups;
}

/**
 * Live weighings that look wrong for a broiler flock: an average above the limit (often grams typed as kg), or a later
 * average well below the one before it.
 * @param {{ id: string, date: Date | string, avgWeightKg: number }[]} weights
 */
export function implausibleWeights(weights) {
  const sorted = [...weights].sort((a, b) => time(a.date) - time(b.date));
  const found = [];
  sorted.forEach((w, i) => {
    if (w.avgWeightKg > DQ_LIMITS.maxBroilerLiveKg) found.push({ id: w.id, date: dayKey(w.date), kind: "TOO_HEAVY", detail: `${w.avgWeightKg} kg average on ${dayKey(w.date)} is above ${DQ_LIMITS.maxBroilerLiveKg} kg${w.avgWeightKg >= 100 ? "; it may be grams" : ""}.` });
    const prev = sorted[i - 1];
    if (prev && time(w.date) - time(prev.date) <= DQ_LIMITS.weightDropWithinDays * DAY && w.avgWeightKg < prev.avgWeightKg * (1 - DQ_LIMITS.weightDropShare))
      found.push({ id: w.id, date: dayKey(w.date), kind: "DROP", detail: `${w.avgWeightKg} kg on ${dayKey(w.date)} is more than ${Math.round(DQ_LIMITS.weightDropShare * 100)}% below ${prev.avgWeightKg} kg on ${dayKey(prev.date)}.` });
  });
  return found;
}

/** Days since a broiler flock was last weighed, when that is too long; null when it is fine or too young to weigh. */
export function weighingGap({ ageDays, lastWeighed, now }) {
  if (ageDays == null || ageDays < 7) return null;
  if (!lastWeighed) return { days: null, detail: `Day ${ageDays} and never weighed.` };
  const days = Math.floor((time(now) - time(lastWeighed)) / DAY);
  return days > DQ_LIMITS.weighingGapDays ? { days, detail: `Last weighed ${days} days ago (${dayKey(lastWeighed)}).` } : null;
}

/** Days in the window with no egg collection for a laying flock, oldest first. */
export function missingDays({ recorded, from, to }) {
  const have = new Set(recorded.map(dayKey));
  const out = [];
  for (let d = time(dayKey(from) + "T00:00:00Z"); d <= time(to); d += DAY) if (!have.has(dayKey(d))) out.push(dayKey(d));
  return out;
}

/** Thermometers that reported in the last 30 days but have gone quiet. */
export function staleSensors(latest, now) {
  return latest
    .map((s) => ({ sensor: s.sensor, lastAt: s.lastAt, hours: Math.floor((time(now) - time(s.lastAt)) / 3_600_000) }))
    .filter((s) => s.hours > DQ_LIMITS.sensorStaleHours && s.hours <= 30 * 24);
}

/** Transfers this farm sent that the other side has not received after a few days. */
export function openTransfers(transfers, now) {
  return transfers.filter((t) => t.role === "SENDER" && t.status === "PENDING" && time(now) - time(t.date) > DQ_LIMITS.transferOpenDays * DAY);
}

const AREA_ORDER = ["FLOCK", "FEED", "DUPLICATE", "MOVEMENT", "WEIGHT", "EGGS", "DAILY_CHECK", "SENSOR"];

/** Fix before check; within a severity, in the order the areas matter for the farm's numbers. */
export function sortIssues(issues) {
  const sev = (i) => (i.severity === "FIX" ? 0 : 1);
  const area = (i) => { const n = AREA_ORDER.indexOf(i.area); return n < 0 ? AREA_ORDER.length : n; };
  return [...issues].sort((a, b) => sev(a) - sev(b) || area(a) - area(b));
}

/** Adds what the problem affects, from its area. */
export function withImpact(issue) {
  return { ...issue, impact: issue.impact ?? DQ_IMPACT[issue.area] ?? null };
}
