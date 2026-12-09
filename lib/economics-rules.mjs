// AgriData 1e: flock economics, cycle results and early warnings. Pure, so every rule is tested without a database.
// Money is in minor units (cents) and integer arithmetic; a missing input gives null, never zero.

/**
 * Shares farm-wide costs between the flocks on the farm the day each cost was incurred.
 *   EQUAL_ACTIVE_BATCH: equally between the flocks with birds that day.
 *   anything else (FARM_WIDE, PER_BIRD, MANUAL): by live birds that day (bird-day share).
 * expenses: [{ day: "YYYY-MM-DD", amountMinor, method }]; liveByFlock: { flockId: Map(day → live birds) }.
 * Returns { flockId: minor units }, plus unallocatedMinor for days with no flock (never charged to anyone).
 */
export function allocateShared(expenses, liveByFlock) {
  const out = Object.fromEntries(Object.keys(liveByFlock).map((id) => [id, 0]));
  let unallocatedMinor = 0;
  for (const e of expenses) {
    const present = Object.entries(liveByFlock).map(([id, days]) => [id, days.get(e.day) ?? 0]).filter(([, n]) => n > 0);
    if (!present.length) { unallocatedMinor += e.amountMinor; continue; }
    const weights = e.method === "EQUAL_ACTIVE_BATCH" ? present.map(([id]) => [id, 1]) : present;
    const total = weights.reduce((s, [, w]) => s + w, 0);
    // Largest-remainder rounding: the shares add up to the cost exactly, cent for cent.
    const raw = weights.map(([id, w]) => [id, (e.amountMinor * w) / total]);
    const floors = raw.map(([id, v]) => [id, Math.floor(v), v - Math.floor(v)]);
    let left = e.amountMinor - floors.reduce((s, [, f]) => s + f, 0);
    floors.sort((a, b) => b[2] - a[2]);
    for (const [id, f] of floors) { out[id] += f + (left > 0 ? 1 : 0); left -= 1; }
  }
  return { byFlock: out, unallocatedMinor };
}

/**
 * Cost per kg. Cash cost: what was actually paid. Full economic cost: cash plus economic-only costs (for example the
 * economic value of transport done with the farm's own vehicle) and economic shares of farm overheads. Unpaid labour
 * is not recorded in Flockence, so it is listed as missing rather than counted as zero.
 * kg: dressed kg when slaughtered, otherwise live kg estimated from the latest weighing (marked as such).
 */
export function costPerKg({ cashMinor, fullMinor, dressedKg = null, liveKgEstimate = null }) {
  const basis = dressedKg && dressedKg > 0 ? "DRESSED" : liveKgEstimate && liveKgEstimate > 0 ? "LIVE_ESTIMATE" : null;
  const kg = basis === "DRESSED" ? dressedKg : basis === "LIVE_ESTIMATE" ? liveKgEstimate : null;
  if (!kg) return { basis: null, kg: null, cashPerKgMinor: null, fullPerKgMinor: null, missing: ["Dressed weight at slaughter, or a recent live weighing"] };
  return { basis, kg: round(kg, 3), cashPerKgMinor: cashMinor == null ? null : Math.round(cashMinor / kg), fullPerKgMinor: fullMinor == null ? null : Math.round(fullMinor / kg), missing: ["Unpaid labour (not recorded in Flockence)"] };
}
const round = (v, p = 2) => Math.round(v * 10 ** p) / 10 ** p;

/**
 * European Production Efficiency Factor, the broiler industry's single cycle score:
 *   EPEF = livability % × average live weight kg ÷ (age in days × FCR) × 100
 * Higher is better (good commercial flocks often score 300–400). Missing if any input is missing.
 */
export function epef({ livabilityPercent, liveWeightKg, ageDays, fcr }) {
  if ([livabilityPercent, liveWeightKg, ageDays, fcr].some((v) => typeof v !== "number" || !Number.isFinite(v) || v <= 0)) return null;
  return Math.round((livabilityPercent * liveWeightKg) / (ageDays * fcr) * 100);
}

/**
 * Early warnings from flock-day facts (oldest first). Each is a FACT about the farm's own records, never a diagnosis:
 *   WATER_DROP: water on the latest recorded day is 20%+ below the average of the 3 recorded days before it.
 *   DEATHS_RISING: deaths on the latest day are at least double the 7-day average before it, and at least 0.1% of birds.
 *   FEED_DROP: feed put out is 25%+ below the 3 days before it (on days feed was recorded).
 *   HOT_WITH_DEATHS: a hot day (32 °C+) with deaths above the 7-day average.
 *   DRINKING_UP: water per kg of feed on the latest day with both is 20%+ above the 3 such days before it. Water per
 *     kg of feed hardly changes with age, so a jump is an early heat sign (or a leak), before birds look stressed.
 */
export function earlyWarnings(days) {
  const out = [];
  if (!days.length) return out;
  // The latest day that has records: today is often not entered yet, and an empty today must not hide yesterday.
  let lastIndex = days.length - 1;
  while (lastIndex > 0 && days[lastIndex].deaths === 0 && days[lastIndex].waterL == null && days[lastIndex].feedIssuedKg == null) lastIndex -= 1;
  const last = days[lastIndex];
  const recent = (field, n, beforeIndex) => days.slice(0, beforeIndex).filter((d) => d[field] != null).slice(-n);
  const avg = (rows, field) => rows.length ? rows.reduce((s, d) => s + Number(d[field]), 0) / rows.length : null;

  const waterDays = days.map((d, i) => [d, i]).filter(([d]) => d.waterL != null);
  if (waterDays.length >= 4) {
    const [d, i] = waterDays.at(-1);
    const before = avg(recent("waterL", 3, i), "waterL");
    if (before && d.waterL < before * 0.8) out.push({ kind: "WATER_DROP", day: d.day, severity: d.waterL < before * 0.6 ? "URGENT" : "CHECK", text: `Water on ${d.day} was ${Math.round(d.waterL)} L, ${Math.round((1 - d.waterL / before) * 100)}% below the ${Math.round(before)} L average of the days before.`, why: "Birds often drink less a day or two before a feed, heat or health problem shows. Check drinkers, lines and the birds." });
  }
  const before7 = days.slice(Math.max(0, lastIndex - 7), lastIndex);
  const avgDeaths = before7.length >= 3 ? before7.reduce((s, d) => s + d.deaths, 0) / before7.length : null;
  if (avgDeaths !== null && last.liveBirds) {
    if (last.deaths >= Math.max(2 * avgDeaths, 1) && last.deaths >= 0.001 * last.liveBirds) out.push({ kind: "DEATHS_RISING", day: last.day, severity: last.deaths >= 4 * Math.max(avgDeaths, 0.5) ? "URGENT" : "CHECK", text: `${last.deaths} birds lost on ${last.day}, against an average of ${round(avgDeaths, 1)} a day over the week before.`, why: "A sudden rise is worth a look today. If birds keep dying, call your vet: this is not a diagnosis." });
    if (last.hotDay && last.deaths > avgDeaths && last.deaths > 0) out.push({ kind: "HOT_WITH_DEATHS", day: last.day, severity: "CHECK", text: `${last.day} reached 32 °C or more and losses were above the week's average.`, why: "Heat and losses happened together. Check ventilation, water and stocking density; it may or may not be the cause." });
  }
  const feedDays = days.map((d, i) => [d, i]).filter(([d]) => d.feedIssuedKg != null);
  if (feedDays.length >= 4) {
    const [d, i] = feedDays.at(-1);
    const before = avg(recent("feedIssuedKg", 3, i), "feedIssuedKg");
    if (before && d.feedIssuedKg < before * 0.75) out.push({ kind: "FEED_DROP", day: d.day, severity: "CHECK", text: `Feed put out on ${d.day} was ${round(d.feedIssuedKg, 1)} kg, ${Math.round((1 - d.feedIssuedKg / before) * 100)}% below the days before.`, why: "Less feed put out can mean less eaten, or simply a missed entry. Check the record first, then the birds." });
  }
  const ratioDays = days.filter((d) => d.waterL != null && Number(d.feedIssuedKg) > 0);
  if (ratioDays.length >= 4 && !out.some((w) => w.kind === "WATER_DROP")) {
    const ratio = (d) => Number(d.waterL) / Number(d.feedIssuedKg);
    const d = ratioDays.at(-1);
    const before = ratioDays.slice(-4, -1).reduce((s, x) => s + ratio(x), 0) / 3;
    const now = ratio(d);
    if (before > 0 && now >= before * 1.2) out.push({ kind: "DRINKING_UP", day: d.day, severity: "CHECK", text: `On ${d.day} the birds had ${round(now, 1)} L of water per kg of feed, ${Math.round((now / before - 1) * 100)}% more than the ${round(before, 1)} L/kg of the days before.`, why: "Birds drink more and eat less as it gets hotter: water needs rise about 6.5% for each 1 °C above 21 °C (Ross 2025 p. 56). Check the house temperature and air movement, and look for leaking drinkers, which also raise the reading." });
  }
  return out;
}

/** The current flock against the farm's own past cycles: each metric with the past average and how many cycles it uses. */
export function compareWithPast(current, past, fields) {
  return fields.map((f) => {
    const values = past.map((p) => p[f]).filter((v) => typeof v === "number" && Number.isFinite(v));
    const average = values.length ? round(values.reduce((s, v) => s + v, 0) / values.length, 2) : null;
    return { field: f, current: typeof current[f] === "number" ? current[f] : null, pastAverage: average, pastCycles: values.length };
  });
}

/**
 * Costs follow the birds when a flock is split or merged (cost-pool method; owner's decision, Dec 2026). At each leg,
 * the source's costs to that day move to the target in proportion to the birds moved:
 *   moved = (source's own costs to date + costs it received before − costs it gave away before) × birds ÷ live birds
 * A flock's own costs to a date are its chick cost (at placement) plus its other costs spread by its bird-days.
 * flocks: { id: { chickMinor, otherMinor, birdDays: Map(day → live) } }
 * legs: [{ day, from, to, birds, liveBefore }], in date order. Returns { id: change in minor units } (sums to zero).
 */
export function splitCostTransfers(flocks, legs) {
  const delta = Object.fromEntries(Object.keys(flocks).map((id) => [id, 0]));
  const ownTo = (id, day) => {
    const f = flocks[id];
    if (!f) return 0;
    const all = [...f.birdDays.values()].reduce((s, v) => s + v, 0);
    const before = [...f.birdDays.entries()].filter(([d]) => d < day).reduce((s, [, v]) => s + v, 0);
    return f.chickMinor + (all > 0 ? (f.otherMinor * before) / all : 0);
  };
  for (const leg of [...legs].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0))) {
    if (!(leg.from in delta) || !(leg.to in delta) || !(leg.liveBefore > 0) || !(leg.birds > 0)) continue;
    const pool = ownTo(leg.from, leg.day) + delta[leg.from];
    const moved = Math.round((pool * Math.min(leg.birds, leg.liveBefore)) / leg.liveBefore);
    delta[leg.from] -= moved;
    delta[leg.to] += moved;
  }
  return delta;
}
