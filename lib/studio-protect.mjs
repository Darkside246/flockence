// AgriData Studio: protected programme tables (pure, so every rule is tested without a database).
//
// Why: the live engine (studio-rules.mjs runQuery) decides what to hide one question at a time, so two allowed
// questions could be subtracted to recover a hidden figure (Saint Philip + Saint Lucy − Saint Philip; 1–31 March −
// 1–30 March; a quarter − two of its months). See docs/product-experience-audit/19 G1 and 30 §2.
//
// How: partners still ask whatever they like, whenever they like. But every answer for a sharing programme is now
// built only from one table per programme whose hidden cells were decided once for the whole table:
//   - the finest cells are month × parish × production type, with every total (all parishes, all types) and the
//     quarter and year cells over them;
//   - each month is "frozen" the first time it is needed after it has passed the publication delay: its farm-month
//     sums are kept, the rules are applied to its cells (and to the quarter and year it closes), and extra cells are
//     hidden until no hidden figure, and no hidden group along any total, can be worked out from what is shown;
//   - a frozen month never changes, so asking again later can't be compared with an earlier answer to reveal a
//     revision or a farm that joined;
//   - an answer is a sum of shown cells only (a hidden part hides the whole answer), so it can never reveal more than
//     the table already shows.
// Values of hidden cells are kept on the server for the totals above them, and never leave this module's answer.

import { aggregateFigure, METHODOLOGY_VERSION } from "./publishing-rules.mjs";
import { bucketsOf, DIMENSIONS, measureById } from "./studio-rules.mjs";

export const PROTECTION_VERSION = "frozen-months-1";

/** The sums every farm-month row may carry, and the datasets that allow each into a programme. */
export const FIELDS = Object.freeze(["birdDays", "deaths", "feedKg", "feedBirdDays", "slaughtered", "dressedKg"]);
// Bird-days are the denominator of the loss rate, so a farm sharing only mortality shares them too (as the live engine
// always did). One group of farms per sum, so figures from different groups can't be subtracted.
export const FIELD_DATASETS = Object.freeze({
  birdDays: ["FLOCK_POPULATION", "MORTALITY"], deaths: ["MORTALITY"], feedKg: ["FEED"], feedBirdDays: ["FEED"],
  slaughtered: ["SLAUGHTER"], dressedKg: ["SLAUGHTER"],
});
/** Which sums each measure is built from. */
const MEASURE_FIELDS = Object.freeze({
  live_birds: ["birdDays"], losses: ["deaths"], mortality_rate: ["deaths", "birdDays"], feed_kg: ["feedKg"],
  feed_per_bird: ["feedKg", "feedBirdDays"], slaughtered: ["slaughtered"], dressed_kg: ["dressedKg"],
});

const ALL = "*";
const PARISHES = DIMENSIONS.find((d) => d.id === "parish").values;
const TYPES = DIMENSIONS.find((d) => d.id === "production").values;
const P_KEYS = [...PARISHES, ALL];
const T_KEYS = [...TYPES, ALL];
const NOT_RECORDED = "Not recorded";

// ---------------------------------------------------------------------------------------------------------------
// Time: months "2026-03", quarters "2026-Q1", years "2026"
// ---------------------------------------------------------------------------------------------------------------
const DAY = 86_400_000;
const pad = (n) => String(n).padStart(2, "0");
export const monthOf = (day) => day.slice(0, 7);
const monthNo = (month) => Number(month.slice(5, 7));
const yearOf = (key) => key.slice(0, 4);
export const quarterOf = (month) => `${yearOf(month)}-Q${Math.ceil(monthNo(month) / 3)}`;
const monthsOfQuarter = (q) => { const y = yearOf(q), n = Number(q.slice(6)); return [1, 2, 3].map((i) => `${y}-${pad((n - 1) * 3 + i)}`); };
const quartersOfYear = (y) => [1, 2, 3, 4].map((n) => `${y}-Q${n}`);
const monthsOf = (t) => t.includes("Q") ? monthsOfQuarter(t) : t.length === 7 ? [t] : Array.from({ length: 12 }, (_, i) => `${t}-${pad(i + 1)}`);
export const monthStartDay = (month) => `${month}-01`;
export const monthEndDay = (month) => new Date(Date.UTC(Number(yearOf(month)), monthNo(month), 0)).toISOString().slice(0, 10);
export const nextMonth = (month) => { const y = Number(yearOf(month)), m = monthNo(month); return m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`; };
const daysIn = (t) => monthsOf(t).reduce((s, m) => s + Number(monthEndDay(m).slice(8)), 0);
const timeEnd = (t) => monthEndDay(monthsOf(t).at(-1));
const timeStart = (t) => monthStartDay(monthsOf(t)[0]);

/** The last month whose end has passed the publication delay (the newest month that may be frozen). */
export function lastFreezableMonth(now, delayDays) {
  const limit = new Date(new Date(now).getTime() - delayDays * DAY).toISOString().slice(0, 10);
  const m = monthOf(limit);
  return monthEndDay(m) <= limit ? m : monthOf(new Date(Date.parse(monthStartDay(m) + "T00:00:00Z") - DAY).toISOString());
}

/** Months from a to b inclusive ("2026-01" … "2026-03"). */
export function monthRange(a, b) {
  const out = [];
  for (let m = a; m <= b && out.length < 1200; m = nextMonth(m)) out.push(m);
  return out;
}

const cellKey = (t, p, r) => `${t}|${p}|${r}`;

// ---------------------------------------------------------------------------------------------------------------
// Farm-month rows → per-cell, per-farm contributions
// ---------------------------------------------------------------------------------------------------------------

/**
 * Day rows (as loadRows gives them) → farm-month rows: { m, farmId, parish, production, <field>: sum | absent }.
 * A field is kept only when the farm's consent allows it (allowed(farmId, field)); a sum with no record is absent,
 * never zero.
 */
export function farmMonthRows(dayRows, allowed = () => true) {
  const map = new Map();
  for (const r of dayRows) {
    // A value outside the lists (a parish typed for another country) would sit in the totals but in no part, so the
    // totals would give it away: it counts as "Not recorded", like a blank.
    const m = monthOf(r.day);
    const parish = PARISHES.includes(r.parish) ? r.parish : NOT_RECORDED, production = TYPES.includes(r.production) ? r.production : NOT_RECORDED;
    const key = `${m}|${r.farmId}|${parish}|${production}`;
    let row = map.get(key);
    if (!row) map.set(key, row = { m, farmId: r.farmId, parish, production });
    for (const f of FIELDS) {
      const v = r[f];
      if (v == null || !Number.isFinite(Number(v)) || !allowed(r.farmId, f)) continue;
      row[f] = (row[f] ?? 0) + Number(v);
    }
  }
  return [...map.values()];
}

/** Per-farm sums of one field for every cell (time × parish × type, totals included) the rows touch. */
function contributionIndex(rows, field, times) {
  const index = new Map();
  const timesOfMonth = new Map();
  for (const t of times) for (const m of monthsOf(t)) (timesOfMonth.get(m) ?? timesOfMonth.set(m, []).get(m)).push(t);
  for (const row of rows) {
    const v = row[field];
    if (v == null) continue;
    for (const t of timesOfMonth.get(row.m) ?? []) for (const p of [row.parish, ALL]) for (const r of [row.production, ALL]) {
      const k = cellKey(t, p, r);
      const farms = index.get(k) ?? index.set(k, new Map()).get(k);
      farms.set(row.farmId, (farms.get(row.farmId) ?? 0) + v);
    }
  }
  return index;
}

// ---------------------------------------------------------------------------------------------------------------
// Freezing a month
// ---------------------------------------------------------------------------------------------------------------

/** The totals that tie a year's cells together: each is { total, parts }, using only cells that exist. */
function relationsFor(times) {
  const have = new Set(times), out = [];
  for (const t of times) {
    for (const r of T_KEYS) out.push({ total: cellKey(t, ALL, r), parts: PARISHES.map((p) => cellKey(t, p, r)) });
    for (const p of PARISHES) out.push({ total: cellKey(t, p, ALL), parts: TYPES.map((r) => cellKey(t, p, r)) });
    const parts = t.includes("Q") ? monthsOfQuarter(t) : t.length === 4 ? quartersOfYear(t) : null;
    if (parts && parts.every((x) => have.has(x))) for (const p of P_KEYS) for (const r of T_KEYS) out.push({ total: cellKey(t, p, r), parts: parts.map((x) => cellKey(x, p, r)) });
  }
  return out;
}

const isHidden = (c) => c.r !== null && c.r !== "NO_DATA";

/**
 * Freezes one month. earlier: the frozen months of the same year before it, in order ({ month, rows, cells }).
 * rows: this month's farm-month rows. Returns { month, rows, cells } where cells[field][key] = { v, f, r }:
 * v the sum (kept server-side even when hidden), f contributing farms, r null when shown, otherwise the reason.
 * New cells are this month's, plus the quarter and the year this month closes. Earlier cells never change.
 */
export function freezeMonth({ month, rows, earlier = [], rules, now = new Date() }) {
  const year = yearOf(month);
  if (earlier.some((e) => yearOf(e.month) !== year || e.month >= month)) throw new Error("Earlier months must be from the same year and before the month.");
  const expected = monthRange(`${year}-01`, month).slice(0, -1);
  if (earlier.map((e) => e.month).join() !== expected.join()) throw new Error(`Freeze the months of ${year} in order: ${month} needs ${expected.join(", ") || "none"} first.`);
  const newTimes = [month];
  if (monthNo(month) % 3 === 0) newTimes.push(quarterOf(month));
  if (monthNo(month) === 12) newTimes.push(year);
  const times = [...earlier.flatMap((e) => timesClosedBy(e.month)), ...newTimes];
  const yearRows = [...earlier.flatMap((e) => e.rows), ...rows];
  const relations = relationsFor(times);
  const cells = {};
  for (const field of FIELDS) {
    const index = contributionIndex(yearRows, field, times);
    const state = new Map();
    for (const e of earlier) for (const [k, c] of Object.entries(e.cells[field] ?? {})) state.set(k, { ...c, fixed: true });
    for (const t of newTimes) for (const p of P_KEYS) for (const r of T_KEYS) {
      const k = cellKey(t, p, r), farms = index.get(k);
      const v = farms ? [...farms.values()].reduce((s, x) => s + x, 0) : 0;
      if (!farms?.size) { state.set(k, { v: 0, f: 0, r: "NO_DATA", fixed: false }); continue; }
      const fig = aggregateFigure({ metric: field, unit: "", periodStart: timeStart(t), periodEnd: timeEnd(t), contributions: [...farms].map(([farmId, value]) => ({ farmId, value })), rules, now });
      state.set(k, { v, f: farms.size, r: fig.published ? null : fig.reason, fixed: false });
    }
    protect(state, relations, index, rules, now);
    cells[field] = Object.fromEntries([...state].filter(([, c]) => !c.fixed).map(([k, { v, f, r }]) => [k, { v, f, r }]));
  }
  return { month, rows, cells };
}
const timesClosedBy = (month) => [month, ...(monthNo(month) % 3 === 0 ? [quarterOf(month)] : []), ...(monthNo(month) === 12 ? [yearOf(month)] : [])];

/** Whether a group of hidden cells, taken together, would itself pass the rules (so its sum may be known). */
function groupPasses(keys, index, rules, now) {
  const farms = new Map();
  for (const k of keys) for (const [farmId, v] of index.get(k) ?? []) farms.set(farmId, (farms.get(farmId) ?? 0) + v);
  if (!farms.size) return true;
  const fig = aggregateFigure({ metric: "group", unit: "", periodStart: "2000-01-01", periodEnd: "2000-01-31", contributions: [...farms].map(([farmId, value]) => ({ farmId, value })), rules, now });
  return fig.published;
}

/** Hides more new cells until nothing hidden can be worked out. Changes state in place. */
function protect(state, relations, index, rules, now) {
  const hide = (k) => { const c = state.get(k); c.r = "COMPLEMENTARY"; };
  const byCell = new Map();
  for (const rel of relations) for (const k of [rel.total, ...rel.parts]) (byCell.get(k) ?? byCell.set(k, []).get(k)).push(rel);
  const hiddenIn = (rel) => [rel.total, ...rel.parts].filter((k) => state.has(k) && isHidden(state.get(k))).length;
  // The best new shown cell (with farms behind it) to hide among the given keys, or null: first the one that leaves
  // fewest other totals with a single hidden cell (so hidden cells close up into rectangles instead of spreading),
  // then the smallest.
  const candidate = (keys, rel = null) => {
    let best = null, bestScore = null;
    for (const k of keys) {
      const c = state.get(k);
      if (!c || c.fixed || c.r !== null || c.f === 0) continue;
      const lone = (byCell.get(k) ?? []).filter((r) => r !== rel && hiddenIn(r) === 0).length;
      const score = [lone, Math.abs(c.v), k];
      if (!bestScore || score[0] < bestScore[0] || (score[0] === bestScore[0] && (score[1] < bestScore[1] || (score[1] === bestScore[1] && k < best)))) { best = k; bestScore = score; }
    }
    return best;
  };
  const neighbours = (keys) => [...new Set(keys.flatMap((k) => (byCell.get(k) ?? []).flatMap((rel) => [rel.total, ...rel.parts])))];
  const fallback = () => candidate([...state.keys()]);

  for (let guard = 0; guard < 10_000; guard++) {
    // 1. Along every shown total, what is hidden must, taken together, pass the rules (total − shown = hidden sum).
    let changed = false;
    // 1a. A total with exactly one hidden cell gives that cell away: hide a second one in it.
    for (const rel of relations) {
      const cellsOf = [rel.total, ...rel.parts].filter((k) => state.has(k));
      const hidden = cellsOf.filter((k) => isHidden(state.get(k)));
      if (hidden.length !== 1) continue;
      const k = candidate(rel.parts, rel) ?? candidate([rel.total], rel);
      if (!k) continue; // every other cell here is fixed: step 2 decides
      hide(k); changed = true;
    }
    if (changed) continue;
    for (const rel of relations) {
      const total = state.get(rel.total);
      if (!total || isHidden(total)) continue;
      const hidden = rel.parts.filter((k) => state.has(k) && isHidden(state.get(k)));
      if (!hidden.length || groupPasses(hidden, index, rules, now)) continue;
      const k = candidate(rel.parts) ?? (!total.fixed && total.f > 0 ? rel.total : null) ?? candidate(neighbours(hidden)) ?? fallback();
      if (!k) throw new Error("The table could not be protected.");
      hide(k); changed = true;
    }
    if (changed) continue;
    // 2. Across all totals together: no hidden cell, and no hidden group, may be worked out exactly.
    const exposed = audit(state, relations, index, rules, now);
    if (!exposed.length) return;
    for (const keys of exposed) {
      const k = candidate(neighbours(keys)) ?? fallback();
      if (!k) throw new Error("The table could not be protected.");
      hide(k);
    }
  }
  throw new Error("The table could not be protected.");
}

/**
 * Reduces the totals to equations in the hidden cells only (shown cells are known numbers) and returns what an
 * intruder could solve exactly: single hidden cells, and groups of hidden cells whose sum is fixed but fails the rules.
 */
export function audit(state, relations, index, rules, now) {
  const pivots = new Map(); // pivot cell → row (Map cell → coefficient), reduced: no pivot appears in another row
  const EPS = 1e-9;
  for (const rel of relations) {
    const row = new Map();
    const add = (k, c) => { const cell = state.get(k); if (cell && isHidden(cell)) row.set(k, (row.get(k) ?? 0) + c); };
    add(rel.total, 1);
    for (const k of rel.parts) add(k, -1);
    if (!row.size) continue;
    for (const k of [...row.keys()]) {
      const c = row.get(k), p = pivots.get(k);
      if (!p || !c) continue;
      for (const [j, a] of p) { const v = (row.get(j) ?? 0) - c * a; if (Math.abs(v) < EPS) row.delete(j); else row.set(j, v); }
    }
    for (const [j, v] of row) if (Math.abs(v) < EPS) row.delete(j);
    if (!row.size) continue;
    const [pivot, pc] = [...row].sort((a, b) => (a[0] < b[0] ? -1 : 1))[0];
    for (const [j, v] of row) row.set(j, v / pc);
    for (const other of pivots.values()) {
      const c = other.get(pivot);
      if (!c) continue;
      for (const [j, a] of row) { const v = (other.get(j) ?? 0) - c * a; if (Math.abs(v) < EPS) other.delete(j); else other.set(j, v); }
    }
    pivots.set(pivot, row);
  }
  const exposed = [];
  for (const row of pivots.values()) {
    const keys = [...row.keys()];
    if (keys.length === 1) { exposed.push(keys); continue; }
    if ([...row.values()].every((c) => Math.abs(c - 1) < 1e-6) && !groupPasses(keys, index, rules, now)) exposed.push(keys);
  }
  return exposed;
}

// ---------------------------------------------------------------------------------------------------------------
// Answering a question from frozen months
// ---------------------------------------------------------------------------------------------------------------

/** The whole months a period covers (a period is widened to whole months; partner answers are never by the day). */
export function wholeMonths(period) {
  return { from: monthStartDay(monthOf(period.from)), to: monthEndDay(monthOf(period.to)) };
}

/**
 * The whole-month period to compare with: the same number of months just before, or the same months a year earlier.
 * (Shifting by days, as the live engine does, would mix two months against one.)
 */
export function comparisonMonths(period, mode) {
  const w = wholeMonths(period);
  const months = monthRange(monthOf(w.from), monthOf(w.to));
  const shift = (month, n) => { const i = Number(yearOf(month)) * 12 + monthNo(month) - 1 + n; return `${Math.floor(i / 12)}-${pad((i % 12) + 1)}`; };
  const n = mode === "previous_year" ? -12 : -months.length;
  return { from: monthStartDay(shift(months[0], n)), to: monthEndDay(shift(months.at(-1), n)) };
}

/** A span of whole months as the fewest frozen time cells: whole years, then whole quarters, then months. */
function timeCells(from, to) {
  const out = [];
  let m = monthOf(from);
  const last = monthOf(to);
  while (m <= last) {
    const y = yearOf(m);
    if (monthNo(m) === 1 && `${y}-12` <= last) { out.push(y); m = `${Number(y) + 1}-01`; continue; }
    if (monthNo(m) % 3 === 1 && monthRange(m, last).length >= 3) { out.push(quarterOf(m)); m = nextMonth(nextMonth(nextMonth(m))); continue; }
    out.push(m); m = nextMonth(m);
  }
  return out;
}

/** The frozen month that holds a time cell (the month that closed it). */
const holderOf = (t) => (t.includes("Q") ? monthsOfQuarter(t)[2] : t.length === 7 ? t : `${t}-12`);

/**
 * Answers a checked query (studio-rules checkQuery) from frozen months only.
 * frozen: Map month → { month, rows, cells }. Result has the same shape as runQuery's, so every chart, table and
 * export works unchanged. Parts that are hidden hide the figure they belong to ("PARTLY_HIDDEN").
 */
export function answerQuery(frozen, query, { rules, available = true }) {
  const measure = measureById(query.measure);
  const period = wholeMonths(query.period);
  const buckets = bucketsOf(period, query.grain);
  const fields = MEASURE_FIELDS[measure.id];
  const selection = (dim, group) => group != null ? [group] : query.filters?.[dim]?.length ? query.filters[dim] : [ALL];

  const sumOf = (field, times, parishes, types) => {
    let v = 0, reason = null, single = null, parts = 0;
    for (const t of times) for (const p of parishes) for (const r of types) {
      parts += 1;
      const holder = frozen.get(holderOf(t));
      const c = holder?.cells?.[field]?.[cellKey(t, p, r)];
      if (!holder || !c) { reason ??= "DELAY"; continue; }
      single = c;
      if (isHidden(c)) { reason = reason && reason !== c.r ? "PARTLY_HIDDEN" : c.r; continue; }
      v += c.v;
    }
    if (reason && parts > 1 && reason !== "DELAY") reason = "PARTLY_HIDDEN";
    return { v, reason, single, parts };
  };
  const farmsOf = (fieldList, months, parishes, types) => {
    const set = new Set(), mset = new Set(months);
    for (const m of months) for (const row of frozen.get(m)?.rows ?? []) {
      if (!mset.has(row.m)) continue;
      if (!parishes.includes(ALL) && !parishes.includes(row.parish)) continue;
      if (!types.includes(ALL) && !types.includes(row.production)) continue;
      if (fieldList.every((f) => row[f] != null)) set.add(row.farmId);
    }
    return set.size;
  };

  const point = (b, parishes, types) => {
    const base = { bucket: b.key, label: b.label, from: b.from, to: b.to };
    if (!available) return { ...base, published: false, value: null, reason: "NO_DATA", detail: "No participating farm recorded this.", contributingFarms: 0 };
    const times = timeCells(b.from, b.to);
    const months = monthRange(monthOf(b.from), monthOf(b.to));
    const sums = fields.map((f) => sumOf(f, times, parishes, types));
    const blocked = sums.find((s) => s.reason);
    if (blocked) {
      const detail = blocked.reason === "DELAY" ? "Not yet publishable." : blocked.reason === "PARTLY_HIDDEN" ? "Part of this figure is hidden, so the whole figure is hidden." : null;
      return { ...base, published: false, value: null, reason: blocked.reason, detail, contributingFarms: blocked.parts === 1 && blocked.single ? blocked.single.f : 0 };
    }
    const farms = farmsOf(fields, months, parishes, types);
    // The loss rate needs losses from every farm whose birds are counted: a farm that shares live birds but not losses
    // would make the rate too low.
    if (measure.id === "mortality_rate" && farms !== farmsOf(["birdDays"], months, parishes, types)) {
      return { ...base, published: false, value: null, reason: "INCOMPLETE", detail: null, contributingFarms: farms };
    }
    if (!farms) return { ...base, published: false, value: null, reason: "NO_DATA", detail: "No participating farm recorded this.", contributingFarms: 0 };
    const days = months.reduce((s, m) => s + daysIn(m), 0);
    let value;
    if (measure.id === "live_birds") value = sums[0].v / days;
    else if (measure.id === "mortality_rate") value = sums[1].v ? (sums[0].v / (sums[1].v / days)) * 100 : null;
    else if (measure.id === "feed_per_bird") value = sums[1].v ? (sums[0].v / sums[1].v) * 1000 : null;
    else value = sums[0].v;
    if (value == null) return { ...base, published: false, value: null, reason: "NO_DATA", detail: "Nothing to divide by.", contributingFarms: farms };
    const places = measure.kind === "RATIO" ? 2 : 3;
    return { ...base, published: true, value: Math.round(value * 10 ** places) / 10 ** places, reason: null, detail: null, contributingFarms: farms };
  };

  const groupDim = query.groupBy;
  const groupValues = groupDim ? (query.filters?.[groupDim]?.length ? DIMENSIONS.find((d) => d.id === groupDim).values.filter((v) => query.filters[groupDim].includes(v)) : DIMENSIONS.find((d) => d.id === groupDim).values) : ["All"];
  const seriesAll = groupValues.map((group) => ({
    group,
    points: buckets.map((b) => point(b, selection("parish", groupDim === "parish" ? group : null), selection("production", groupDim === "production" ? group : null))),
  }));
  // Like the live engine: list a group only if a participating farm has any record in it.
  const series = groupDim ? seriesAll.filter((s) => s.points.some((p) => p.reason !== "NO_DATA")) : seriesAll;
  const totals = groupDim ? buckets.map((b) => point(b, selection("parish", null), selection("production", null))) : null;
  const all = series.flatMap((s) => s.points).concat(totals ?? []);
  const months = monthRange(monthOf(period.from), monthOf(period.to));
  return {
    measure: { id: measure.id, name: measure.name, short: measure.short, unit: measure.unit, kind: measure.kind, level: measure.level, definition: measure.definition, caveat: measure.caveat, format: measure.format },
    period, grain: query.grain, groupBy: query.groupBy, filters: query.filters,
    buckets: buckets.map(({ key, label, from, to }) => ({ key, label, from, to })),
    series, totals,
    coverage: { farms: available ? farmsOf(fields.slice(0, 1), months, [ALL], [ALL]) : 0, published: all.filter((p) => p.published).length, suppressed: all.filter((p) => !p.published && p.reason !== "NO_DATA").length },
    label: "PARTICIPANTS", methodologyVersion: METHODOLOGY_VERSION, protection: PROTECTION_VERSION, rules: { ...rules },
  };
}
