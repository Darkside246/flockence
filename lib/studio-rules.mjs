// AgriData Intelligence Studio: the governed query engine (pure, so every rule is tested without a database).
// Every figure the Studio shows is built here, from farm-level rows, through the 1c publishing rules. Nothing reaches a
// chart that has not passed aggregateFigure, and a suppressed value can't be worked back out from totals
// (complementary suppression). Participant figures are never national figures.

import { aggregateFigure, DEFAULT_RULES, METHODOLOGY_VERSION } from "./publishing-rules.mjs";

export { METHODOLOGY_VERSION };

/**
 * Approved measures. kind SUM: farm contributions are added; AVERAGE_LEVEL: bird-days ÷ days in the period (a level,
 * never summed over time); RATIO: built only from a published numerator and a published denominator.
 * consent: the 1c dataset a farm must have granted for its rows to count in a programme.
 */
export const MEASURES = Object.freeze([
  { id: "live_birds", name: "Live birds", short: "Live birds", unit: "birds", kind: "AVERAGE_LEVEL", level: "FACT", consent: "FLOCK_POPULATION", source: "FLOCK_DAY", format: "integer",
    definition: "Average number of live birds on participating farms over the period: bird-days ÷ calendar days.", caveat: "A level, not a flow: it is never added across months." },
  { id: "losses", name: "Bird losses", short: "Losses", unit: "birds", kind: "SUM", level: "FACT", consent: "MORTALITY", source: "FLOCK_DAY", format: "integer",
    definition: "Birds that died, were culled or went missing, as recorded by participating farms.", caveat: "Only as complete as daily records." },
  { id: "mortality_rate", name: "Loss rate", short: "Loss rate", unit: "% of live birds", kind: "RATIO", level: "CALCULATED", consent: "MORTALITY", source: "FLOCK_DAY", format: "percent",
    numerator: "losses", denominator: "live_birds", factor: 100,
    definition: "Losses in the period as a share of the average live birds in the period.", caveat: "Shown only when both losses and live birds are publishable." },
  { id: "feed_kg", name: "Feed put out", short: "Feed", unit: "kg", kind: "SUM", level: "FACT", consent: "FEED", source: "FLOCK_DAY", format: "integer",
    definition: "Feed issued to flocks by participating farms.", caveat: "Feed issued is not feed eaten." },
  { id: "feed_per_bird", name: "Feed per bird per day", short: "Feed / bird / day", unit: "g", kind: "RATIO", level: "CALCULATED", consent: "FEED", source: "FLOCK_DAY", format: "decimal1",
    numerator: "feed_kg_recorded", denominator: "bird_days_recorded", factor: 1000,
    definition: "Feed issued ÷ bird-days, on flock-days where feed was recorded (bird-weighted, never an average of farm averages).", caveat: "Days without a feed record are left out of both sides." },
  { id: "slaughtered", name: "Birds slaughtered", short: "Slaughtered", unit: "birds", kind: "SUM", level: "FACT", consent: "SLAUGHTER", source: "SLAUGHTER", format: "integer",
    definition: "Birds slaughtered (not condemned, dead on arrival or rejected) by participating farms.", caveat: "The processor's own record is not yet linked." },
  { id: "dressed_kg", name: "Dressed weight", short: "Dressed kg", unit: "kg", kind: "SUM", level: "FACT", consent: "SLAUGHTER", source: "SLAUGHTER", format: "integer",
    definition: "Dressed (carcass) weight from slaughter records of participating farms.", caveat: "Recorded only when the farm weighed the carcasses." },
]);
export const MEASURE_IDS = MEASURES.map((m) => m.id);
export const measureById = (id) => MEASURES.find((m) => m.id === id) ?? null;

/** Base sums every row carries; measures are built from these. */
const BASE = { live_birds: "birdDays", losses: "deaths", feed_kg: "feedKg", feed_kg_recorded: "feedKg", bird_days_recorded: "feedBirdDays", slaughtered: "slaughtered", dressed_kg: "dressedKg" };

export const DIMENSIONS = Object.freeze([
  { id: "parish", name: "Parish", values: ["Christ Church", "Saint Andrew", "Saint George", "Saint James", "Saint John", "Saint Joseph", "Saint Lucy", "Saint Michael", "Saint Peter", "Saint Philip", "Saint Thomas", "Not recorded"] },
  { id: "production", name: "Production type", values: ["Broiler", "Layer", "Not recorded"] },
]);
export const DIMENSION_IDS = DIMENSIONS.map((d) => d.id);
export const GRAINS = Object.freeze(["month", "quarter", "year", "none"]);
export const CHARTS = Object.freeze(["line", "area", "bar", "barh", "stacked", "donut", "heatmap", "map", "table", "kpi"]);

// ---------------------------------------------------------------------------------------------------------------
// Dates (calendar days as YYYY-MM-DD, UTC arithmetic)
// ---------------------------------------------------------------------------------------------------------------
const DAY = 86_400_000;
export const toDay = (d) => new Date(d).toISOString().slice(0, 10);
const ms = (day) => Date.parse(day + "T00:00:00Z");
const addDays = (day, n) => toDay(ms(day) + n * DAY);
const daysBetween = (a, b) => Math.round((ms(b) - ms(a)) / DAY) + 1; // inclusive
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The last day that may be published today (the publication delay). */
export function lastPublishableDay(now = new Date(), delayDays = DEFAULT_RULES.publicationDelayDays) {
  return toDay(new Date(now).getTime() - delayDays * DAY);
}

/** First day of the month n months after the month of day (n may be negative). */
function monthStart(day, n = 0) {
  const y = Number(day.slice(0, 4)), m = Number(day.slice(5, 7)) - 1 + n;
  return toDay(Date.UTC(y, m, 1));
}
const monthEnd = (day) => addDays(monthStart(day, 1), -1);

/**
 * Named periods. "published_12m" ends with the last whole month that is past the publication delay, so a default view
 * is never empty only because of the delay.
 */
export function periodPreset(name, now = new Date()) {
  const today = toDay(now);
  const y = Number(today.slice(0, 4));
  const lastPub = lastPublishableDay(now);
  const lastWholeMonthEnd = monthEnd(lastPub) === lastPub ? lastPub : addDays(monthStart(lastPub), -1);
  switch (name) {
    case "last_90d": return { from: addDays(today, -89), to: today };
    case "last_12m": return { from: monthStart(today, -11), to: today };
    case "ytd": return { from: `${y}-01-01`, to: today };
    case "previous_year": return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` };
    case "published_24m": return { from: monthStart(lastWholeMonthEnd, -23), to: lastWholeMonthEnd };
    default: return { from: monthStart(lastWholeMonthEnd, -11), to: lastWholeMonthEnd };
  }
}

/** The period to compare with: the equivalent period just before, or the same dates a year earlier. */
export function comparisonPeriod(period, mode) {
  if (mode === "previous_year") return { from: shiftYear(period.from, -1), to: shiftYear(period.to, -1) };
  const len = daysBetween(period.from, period.to);
  return { from: addDays(period.from, -len), to: addDays(period.from, -1) };
}
function shiftYear(day, n) {
  const [y, m, d] = day.split("-").map(Number);
  const target = new Date(Date.UTC(y + n, m - 1, Math.min(d, new Date(Date.UTC(y + n, m, 0)).getUTCDate())));
  return toDay(target);
}

/** The bucket a day falls in, with its label and its own start and end. */
export function bucketOf(day, grain) {
  const y = day.slice(0, 4), m = Number(day.slice(5, 7));
  if (grain === "none") return { key: "all", label: "Whole period", from: null, to: null };
  if (grain === "year") return { key: y, label: y, from: `${y}-01-01`, to: `${y}-12-31` };
  if (grain === "quarter") {
    const q = Math.ceil(m / 3), startM = (q - 1) * 3 + 1;
    const from = `${y}-${String(startM).padStart(2, "0")}-01`;
    return { key: `${y}-Q${q}`, label: `Q${q} ${y}`, from, to: addDays(toDay(Date.UTC(Number(y), startM + 2, 1)), -1) };
  }
  const from = `${y}-${String(m).padStart(2, "0")}-01`;
  return { key: day.slice(0, 7), label: `${MONTHS[m - 1]} ${y}`, from, to: addDays(toDay(Date.UTC(Number(y), m, 1)), -1) };
}

/** Every bucket of a period in order, clipped to the period. */
export function bucketsOf(period, grain) {
  if (grain === "none") return [{ key: "all", label: "Whole period", from: period.from, to: period.to }];
  const out = [];
  let day = period.from;
  while (day <= period.to && out.length < 400) {
    const b = bucketOf(day, grain);
    out.push({ ...b, from: b.from < period.from ? period.from : b.from, to: b.to > period.to ? period.to : b.to });
    day = addDays(b.to, 1);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Query checking
// ---------------------------------------------------------------------------------------------------------------
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** A clean query, or { error }. Only known measures, dimensions and values; at most 3 years; one measure per query. */
export function checkQuery(input) {
  const q = input ?? {};
  const measure = measureById(q.measure);
  if (!measure) return { error: "Choose an approved measure." };
  const period = q.period ?? {};
  if (!DAY_RE.test(period.from ?? "") || !DAY_RE.test(period.to ?? "") || period.from > period.to) return { error: "Choose a valid period." };
  if (daysBetween(period.from, period.to) > 1100) return { error: "Choose a period of at most three years." };
  const grain = GRAINS.includes(q.grain) ? q.grain : "month";
  const groupBy = q.groupBy == null || q.groupBy === "" ? null : DIMENSION_IDS.includes(q.groupBy) ? q.groupBy : undefined;
  if (groupBy === undefined) return { error: "Choose a known breakdown." };
  // Never silently widen a request when its dimension isn't supported yet.
  if (q.filters !== undefined && (!q.filters || Array.isArray(q.filters) ||
    typeof q.filters !== "object" || Object.keys(q.filters).some(key => !DIMENSION_IDS.includes(key)))) {
    return { error: "Choose known filter dimensions." };
  }
  const filters = {};
  for (const d of DIMENSIONS) {
    const chosen = q.filters?.[d.id];
    if (chosen === undefined) continue;
    if (Array.isArray(chosen) && chosen.length === 0) return { error: "Select at least one " + d.name.toLowerCase() + " or clear the filter." };
    if (!Array.isArray(chosen) || chosen.some((v) => !d.values.includes(v))) return { error: `Unknown ${d.name.toLowerCase()} in the filter.` };
    if (chosen.length) filters[d.id] = [...new Set(chosen)];
  }
  const compare = q.compare === "previous_period" || q.compare === "previous_year" ? q.compare : null;
  return { query: { measure: measure.id, period: { from: period.from, to: period.to }, grain, groupBy, filters, compare } };
}

// ---------------------------------------------------------------------------------------------------------------
// The engine: farm-level rows → published figures
// ---------------------------------------------------------------------------------------------------------------

/**
 * rows: [{ farmId, day, parish, production, birdDays, deaths, feedKg, feedBirdDays, slaughtered, dressedKg }]
 * (one row per farm, flock or event and day; missing fields count as not recorded).
 * Returns series of figures (published, or suppressed with the reason), totals per bucket, and coverage counts.
 */
export function runQuery(rows, query, { rules = DEFAULT_RULES, now = new Date() } = {}) {
  const measure = measureById(query.measure);
  const buckets = bucketsOf(query.period, query.grain);
  const bucketIndex = new Map(buckets.map((b, i) => [b.key, i]));
  const groupOf = (r) => (query.groupBy ? (r[query.groupBy] || "Not recorded") : "All");
  const keep = (r) => r.day >= query.period.from && r.day <= query.period.to
    && Object.entries(query.filters ?? {}).every(([dim, values]) => values.includes(r[dim] || "Not recorded"));

  // cells: group → bucket → base field → farm → sum
  const cells = new Map();
  const totals = new Map();
  const farmsSeen = new Set();
  const add = (map, group, bucket, field, farm, value) => {
    if (value == null || !Number.isFinite(Number(value))) return;
    const g = map.get(group) ?? new Map(); map.set(group, g);
    const b = g.get(bucket) ?? {}; g.set(bucket, b);
    const f = (b[field] ??= new Map());
    f.set(farm, (f.get(farm) ?? 0) + Number(value));
  };
  for (const r of rows) {
    if (!keep(r)) continue;
    const key = bucketOf(r.day, query.grain).key;
    if (!bucketIndex.has(key)) continue;
    farmsSeen.add(r.farmId);
    for (const field of new Set(Object.values(BASE))) {
      add(cells, groupOf(r), key, field, r.farmId, r[field]);
      if (query.groupBy) add(totals, "Total", key, field, r.farmId, r[field]);
    }
  }

  const figureFor = (cell, bucket) => buildFigure(measure, cell ?? {}, bucket, rules, now);
  const groups = query.groupBy ? [...cells.keys()].sort(sortGroups(query.groupBy)) : ["All"];
  const series = groups.map((group) => ({ group, points: buckets.map((b) => ({ bucket: b.key, label: b.label, from: b.from, to: b.to, ...figureFor(cells.get(group)?.get(b.key), b) })) }));
  const totalSeries = query.groupBy ? buckets.map((b) => ({ bucket: b.key, label: b.label, from: b.from, to: b.to, ...figureFor(totals.get("Total")?.get(b.key), b) })) : null;

  // Complementary suppression: in each bucket, if a total is shown and exactly one part is hidden, the hidden part is
  // total − the others. Hide the next smallest published part too.
  if (query.groupBy) {
    buckets.forEach((b, i) => {
      const parts = series.map((s) => s.points[i]);
      const hidden = parts.filter((p) => !p.published && p.contributingFarms > 0);
      const shown = parts.filter((p) => p.published).sort((a, c) => Math.abs(a.value) - Math.abs(c.value));
      if (totalSeries[i].published && hidden.length === 1 && shown.length && measure.kind !== "RATIO") {
        const p = shown[0];
        Object.assign(p, { published: false, value: null, reason: "COMPLEMENTARY", detail: "Hidden so a suppressed figure can't be worked out from the total." });
      }
    });
  }

  const all = series.flatMap((s) => s.points).concat(totalSeries ?? []);
  return {
    measure: { id: measure.id, name: measure.name, short: measure.short, unit: measure.unit, kind: measure.kind, level: measure.level, definition: measure.definition, caveat: measure.caveat, format: measure.format },
    period: query.period, grain: query.grain, groupBy: query.groupBy, filters: query.filters,
    buckets: buckets.map(({ key, label, from, to }) => ({ key, label, from, to })),
    series, totals: totalSeries,
    coverage: { farms: farmsSeen.size, published: all.filter((p) => p.published).length, suppressed: all.filter((p) => !p.published && p.reason !== "NO_DATA").length },
    label: "PARTICIPANTS", methodologyVersion: METHODOLOGY_VERSION, rules: { ...DEFAULT_RULES, ...rules },
  };
}

function buildFigure(measure, cell, bucket, rules, now) {
  const contributions = (field, perFarm = (v) => v) => [...(cell[field] ?? new Map()).entries()].map(([farmId, v]) => ({ farmId, value: perFarm(v) }));
  const days = daysBetween(bucket.from, bucket.to);
  const base = (id) => {
    const field = BASE[id];
    const per = id === "live_birds" ? (v) => v / days : (v) => v;
    return aggregateFigure({ metric: id, unit: measure.unit, periodStart: bucket.from, periodEnd: bucket.to, contributions: contributions(field, per), rules, now });
  };
  if (measure.kind !== "RATIO") return pick(base(measure.id));
  const num = base(measure.numerator), den = base(measure.denominator);
  const farms = Math.min(num.contributingFarms, den.contributingFarms);
  if (!num.published || !den.published) {
    const why = !num.published ? num : den;
    return { published: false, value: null, reason: farms === 0 ? "NO_DATA" : why.reason, detail: why.detail, contributingFarms: farms };
  }
  if (!den.value) return { published: false, value: null, reason: "NO_DATA", detail: "Nothing to divide by.", contributingFarms: farms };
  return { published: true, value: Math.round((num.value / den.value) * measure.factor * 100) / 100, reason: null, detail: null, contributingFarms: farms };
}
function pick(f) {
  if (f.contributingFarms === 0 && !f.published) return { published: false, value: null, reason: "NO_DATA", detail: "No participating farm recorded this.", contributingFarms: 0 };
  return { published: f.published, value: f.value, reason: f.reason, detail: f.detail, contributingFarms: f.contributingFarms };
}
const sortGroups = (dim) => (a, b) => {
  const order = DIMENSIONS.find((d) => d.id === dim)?.values ?? [];
  return order.indexOf(a) - order.indexOf(b);
};

/** A query plus its comparison, aligned bucket by bucket (same position in each period). */
export function runWithComparison(rowsNow, rowsBefore, query, opts) {
  const current = runQuery(rowsNow, query, opts);
  if (!query.compare) return { current, comparison: null };
  const comparison = runQuery(rowsBefore, { ...query, period: comparisonPeriod(query.period, query.compare) }, opts);
  return { current, comparison };
}

/** Plain-language reasons for a hidden figure. */
export const REASON_TEXT = Object.freeze({
  DELAY: "Not yet publishable: the 90-day delay protects current market information.",
  TOO_FEW_FARMS: "Hidden: too few farms contributed for the figure to be safe to show.",
  DOMINANT_FARM: "Hidden: one farm makes up most of the total.",
  COMPLEMENTARY: "Hidden so another suppressed figure can't be worked out.",
  NO_DATA: "No participating farm recorded this.",
  PARTLY_HIDDEN: "Hidden: part of this figure is hidden, so the whole figure is.",
  INCOMPLETE: "Hidden: some farms share live birds but not losses, so the rate would be wrong.",
});

// ---------------------------------------------------------------------------------------------------------------
// Charts: what fits a query
// ---------------------------------------------------------------------------------------------------------------

/** Valid chart types for a query, best first. Donut only for a few mutually exclusive parts of a whole. */
export function chartsFor(query, groupCount = 0) {
  const m = measureById(query.measure);
  const additive = m?.kind === "SUM" || m?.kind === "AVERAGE_LEVEL";
  const timed = query.grain !== "none";
  const out = [];
  if (timed && !query.groupBy) out.push("area", "line", "bar");
  if (timed && query.groupBy) out.push("line", "bar", ...(additive ? ["stacked"] : []), "heatmap");
  if (!timed && query.groupBy) out.push(query.groupBy === "parish" ? "barh" : "bar", ...(additive && groupCount > 1 && groupCount <= 6 ? ["donut"] : []), ...(query.groupBy === "parish" ? ["map"] : []));
  if (!timed && !query.groupBy) out.push("kpi");
  out.push("table");
  return [...new Set(out)];
}

// ---------------------------------------------------------------------------------------------------------------
// Asking in words, without AI: a fixed vocabulary, every match said back to the user
// ---------------------------------------------------------------------------------------------------------------
const WORDS = [
  [/\b(loss rate|mortality rate|death rate|% (died|lost))\b/i, "mortality_rate"],
  [/\b(feed per bird|grams? per bird|feed intake|g\/bird)\b/i, "feed_per_bird"],
  [/\b(dressed|carcass|meat weight|kg of meat)\b/i, "dressed_kg"],
  [/\b(slaughter(ed)?|processed|killed for meat)\b/i, "slaughtered"],
  [/\b(feed|feeding)\b/i, "feed_kg"],
  [/\b(losses|lost|deaths?|died|mortality|dead)\b/i, "losses"],
  [/\b(live birds?|population|flock size|birds on farms?|how many birds)\b/i, "live_birds"],
];

/** A question in plain words → a query, saying which words were understood. Never guesses a measure it didn't find. */
export function parseQuestion(text, now = new Date()) {
  const t = String(text ?? "").slice(0, 300);
  const understood = [];
  const measure = WORDS.find(([re]) => re.test(t))?.[1] ?? null;
  if (measure) understood.push(`Measure: ${measureById(measure).name}`);
  let groupBy = null;
  if (/\b(by|per|each|across|which) parish(es)?\b|\bparish(es)?\b/i.test(t)) { groupBy = "parish"; understood.push("Broken down by parish"); }
  else if (/\b(broilers? (vs|versus|and|or) layers?|layers? (vs|versus|and|or) broilers?|by (production|type))\b/i.test(t)) { groupBy = "production"; understood.push("Broken down by production type"); }
  const filters = {};
  const parish = DIMENSIONS[0].values.find((p) => p !== "Not recorded" && new RegExp(`\\b${p.replace("Saint ", "(saint|st\\.?) ")}\\b`, "i").test(t));
  if (parish && groupBy !== "parish") { filters.parish = [parish]; understood.push(`Parish: ${parish}`); }
  if (!groupBy && /\bbroilers?\b/i.test(t) && !/\blayers?\b/i.test(t)) { filters.production = ["Broiler"]; understood.push("Broilers only"); }
  if (!groupBy && /\blayers?\b/i.test(t) && !/\bbroilers?\b/i.test(t)) { filters.production = ["Layer"]; understood.push("Layers only"); }
  // The comparison is read first and taken out, so "compared with last year" never also sets the period to last year.
  let compare = null, rest = t;
  const vsYear = /\b(compared? (to|with) (the same (period|time) )?last year|vs\.? last year|year on year|same (period|time) last year)\b/i;
  const vsBefore = /\b(compared? (to|with)|vs\.?|versus|change from) (the )?(previous|prior|last) (period|months?)\b/i;
  if (vsYear.test(rest)) { compare = "previous_year"; rest = rest.replace(vsYear, " "); }
  else if (vsBefore.test(rest)) { compare = "previous_period"; rest = rest.replace(vsBefore, " "); }
  let period = periodPreset("published_12m", now), periodName = "Last 12 publishable months";
  if (/\b(last|previous) year\b/i.test(rest)) { period = periodPreset("previous_year", now); periodName = "Previous calendar year"; }
  else if (/\b(this year|year to date|ytd)\b/i.test(rest)) { period = periodPreset("ytd", now); periodName = "Year to date"; }
  else if (/\blast (3|three) months|last 90 days\b/i.test(rest)) { period = periodPreset("last_90d", now); periodName = "Last 90 days"; }
  else if (/\b(2|two) years\b/i.test(rest)) { period = periodPreset("published_24m", now); periodName = "Last 24 publishable months"; }
  understood.push(`Period: ${periodName}`);
  let grain = "month";
  if (/\b(quarter(ly)?|by quarter)\b/i.test(rest)) grain = "quarter";
  if (/\b(total|overall|altogether|in all)\b/i.test(rest) && !/\bmonth|quarter/i.test(rest)) grain = "none";
  if (grain !== "month") understood.push(grain === "none" ? "One total for the period" : "By quarter");
  if (compare) understood.push(compare === "previous_year" ? "Compared with the same period last year" : "Compared with the period before");
  if (!measure) return { ok: false, understood, message: "Name what to measure: live birds, losses, loss rate, feed, feed per bird, birds slaughtered or dressed weight." };
  return { ok: true, query: { measure, period, grain, groupBy, filters, compare }, understood };
}

// ---------------------------------------------------------------------------------------------------------------
// Dashboards: saved layouts hold queries and positions, never data
// ---------------------------------------------------------------------------------------------------------------
export const SPANS = Object.freeze([3, 4, 6, 8, 12]);
export const WIDGET_KINDS = Object.freeze(["chart", "kpi", "map", "table", "note", "quality"]);

/** A clean dashboard, or { error }. */
export function checkDashboard(input) {
  const d = input ?? {};
  const name = String(d.name ?? "").trim().slice(0, 80);
  if (!name) return { error: "Give the dashboard a name." };
  if (!Array.isArray(d.widgets) || d.widgets.length > 24) return { error: "A dashboard holds up to 24 widgets." };
  const widgets = [];
  for (const w of d.widgets) {
    if (!WIDGET_KINDS.includes(w?.kind)) return { error: "Unknown widget type." };
    const span = SPANS.includes(w.span) ? w.span : 4;
    const id = /^[a-z0-9-]{1,40}$/i.test(w.id ?? "") ? w.id : null;
    if (!id) return { error: "Each widget needs an id." };
    const title = String(w.title ?? "").trim().slice(0, 80);
    if (w.kind === "note") { widgets.push({ id, kind: "note", span, title, text: String(w.text ?? "").slice(0, 2000) }); continue; }
    if (w.kind === "quality") { widgets.push({ id, kind: "quality", span, title }); continue; }
    const checked = checkQuery(w.query);
    if (checked.error) return { error: `${title || "A widget"}: ${checked.error}` };
    const chart = CHARTS.includes(w.chart) ? w.chart : chartsFor(checked.query)[0];
    widgets.push({ id, kind: w.kind, span, title, query: checked.query, chart });
  }
  return { dashboard: { id: /^[a-z0-9-]{1,40}$/i.test(d.id ?? "") ? d.id : null, name, widgets } };
}

// ---------------------------------------------------------------------------------------------------------------
// DEMO data: invented, always labelled, never mixed with real rows
// ---------------------------------------------------------------------------------------------------------------
function seeded(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Invented farm-day rows for 66 farms across the parishes, for the given period. The result is marked demo. */
export function demoRows(period) {
  const rand = seeded(20261201);
  const parishes = DIMENSIONS[0].values.filter((p) => p !== "Not recorded");
  // Weighted towards the larger poultry parishes, so some parish figures pass the rules and others are suppressed.
  const weights = { "Saint Philip": 11, "Saint Michael": 8, "Christ Church": 8, "Saint George": 7, "Saint John": 6, "Saint Thomas": 6, "Saint Lucy": 5, "Saint Andrew": 4, "Saint Peter": 4, "Saint James": 4, "Saint Joseph": 3 };
  const farms = parishes.flatMap((parish) => Array.from({ length: weights[parish] ?? 3 }, () => parish)).map((parish, i) => ({
    farmId: `demo-${i + 1}`, parish, production: i % 4 === 3 ? "Layer" : "Broiler", size: Math.round(600 + rand() * 3400),
  }));
  const rows = [];
  for (let day = period.from; day <= period.to; day = addDays(day, 1)) {
    const doy = (ms(day) - ms(day.slice(0, 4) + "-01-01")) / DAY;
    const season = 1 + 0.12 * Math.sin((doy / 365) * 2 * Math.PI);
    const heat = 1 + 0.5 * Math.max(0, Math.sin(((doy - 120) / 365) * 2 * Math.PI));
    // A gentle growth trend (about 4% a year), so comparisons with earlier periods show a change.
    const trend = 1 + 0.04 * ((ms(day) - ms("2024-01-01")) / (365 * DAY));
    for (const f of farms) {
      // Every value depends only on the farm and the date, so the same day is identical in every query.
      const r = (k) => dayNoise(f.farmId, day, k);
      const live = Math.round(f.size * season * trend * (0.92 + r(1) * 0.08));
      const deaths = r(2) < 0.55 ? Math.round(live * 0.0007 * heat * (0.5 + r(3))) : 0;
      const fed = r(4) < 0.86;
      const gpb = f.production === "Layer" ? 112 : 128;
      rows.push({ farmId: f.farmId, day, parish: f.parish, production: f.production, birdDays: live, deaths,
        feedKg: fed ? Math.round(live * gpb * (0.9 + r(5) * 0.2)) / 1000 : null, feedBirdDays: fed ? live : null,
        slaughtered: null, dressedKg: null });
      if (f.production === "Broiler" && r(6) < 1 / 42) {
        const birds = Math.round(live * 0.9);
        rows.push({ farmId: f.farmId, day, parish: f.parish, production: f.production, birdDays: null, deaths: null, feedKg: null, feedBirdDays: null, slaughtered: birds, dressedKg: Math.round(birds * (1.55 + r(7) * 0.25)) });
      }
    }
  }
  return rows;
}

/** A repeatable number in [0, 1) for a farm, a day and a stream (FNV-1a hash). */
function dayNoise(farmId, day, k) {
  let h = 2166136261;
  const text = `${farmId}|${day}|${k}`;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** Number formatting with the measure's unit, for tables, tooltips and screen readers. */
export function formatValue(value, format) {
  if (value == null) return "—";
  if (format === "percent") return `${value.toFixed(2)}%`;
  if (format === "decimal1") return value.toLocaleString("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return Math.round(value).toLocaleString("en-GB");
}
