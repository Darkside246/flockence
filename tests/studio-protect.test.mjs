// Protected programme tables: the differencing attacks from the audit (docs/product-experience-audit/30 §2) must fail,
// and a brute-force attacker that collects every answer a partner can ask for must not be able to solve any hidden
// figure. Synthetic farms only.
import test from "node:test";
import assert from "node:assert/strict";
import { answerQuery, comparisonMonths, farmMonthRows, freezeMonth, lastFreezableMonth, monthEndDay, monthRange, wholeMonths } from "../lib/studio-protect.mjs";
import { checkQuery, runQuery, DIMENSIONS } from "../lib/studio-rules.mjs";
import { DEFAULT_RULES } from "../lib/publishing-rules.mjs";

const NOW = new Date("2024-12-31T00:00:00Z");
const RULES = { ...DEFAULT_RULES };
const PARISHES = DIMENSIONS[0].values;
const TYPES = DIMENSIONS[1].values;

/** Day rows for farms: { id, parish, production, deaths(month, day) }. */
function dayRows(farms, months) {
  const rows = [];
  for (const f of farms) for (const m of months) {
    const days = Number(new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate());
    for (let d = 1; d <= days; d++) rows.push({ farmId: f.id, day: `${m}-${String(d).padStart(2, "0")}`, parish: f.parish, production: f.production ?? "Broiler", birdDays: 1000, deaths: f.deaths(m, d) });
  }
  return rows;
}
/** Freezes months in order and returns the Map the answers read. */
function freezeAll(rows, months) {
  const frozen = new Map(), byYear = new Map();
  const fm = farmMonthRows(rows);
  for (const m of months) {
    const earlier = byYear.get(m.slice(0, 4)) ?? [];
    const f = freezeMonth({ month: m, rows: fm.filter((r) => r.m === m), earlier, rules: RULES, now: NOW });
    frozen.set(m, f); byYear.set(m.slice(0, 4), [...earlier, f]);
  }
  return frozen;
}
const ask = (frozen, q) => answerQuery(frozen, checkQuery({ measure: "losses", grain: "month", groupBy: null, filters: {}, compare: null, ...q }).query, { rules: RULES });
const value = (r, group) => (group ? r.series.find((s) => s.group === group) : r.series[0]).points[0];

// ---------------------------------------------------------------------------------------------------------------
// A brute-force attacker: every published answer is an equation over the finest cells (month × parish × type).
// ---------------------------------------------------------------------------------------------------------------
function leafKey(m, p, t) { return `${m}|${p}|${t}`; }
function attacker(frozen, months, queries, answer = ask) {
  const leaves = new Map();
  for (const m of months) for (const p of PARISHES) for (const t of TYPES) leaves.set(leafKey(m, p, t), leaves.size);
  const rows = [];
  for (const q of queries) {
    const r = answer(frozen, q);
    const add = (points, parishes, types) => points.forEach((pt) => {
      if (!pt.published) return;
      const v = new Float64Array(leaves.size);
      for (const m of monthRange(pt.from.slice(0, 7), pt.to.slice(0, 7))) for (const p of parishes) for (const t of types) v[leaves.get(leafKey(m, p, t))] = 1;
      rows.push(v);
    });
    const sel = (dim, group) => group != null ? [group] : q.filters?.[dim]?.length ? q.filters[dim] : dim === "parish" ? PARISHES : TYPES;
    for (const s of r.series) add(s.points, sel("parish", q.groupBy === "parish" ? s.group : null), sel("production", q.groupBy === "production" ? s.group : null));
    if (r.totals) add(r.totals, sel("parish", null), sel("production", null));
  }
  // Row-reduce once; then any vector can be tested for "the attacker can compute this sum exactly".
  const basis = [];
  for (const row of rows) {
    const v = Float64Array.from(row);
    for (const b of basis) { const c = v[b.pivot]; if (Math.abs(c) > 1e-9) for (let j = 0; j < v.length; j++) v[j] -= c * b.v[j]; }
    let pivot = -1, best = 1e-9;
    for (let j = 0; j < v.length; j++) if (Math.abs(v[j]) > best) { best = Math.abs(v[j]); pivot = j; }
    if (pivot < 0) continue;
    const c = v[pivot];
    for (let j = 0; j < v.length; j++) v[j] /= c;
    for (const b of basis) { const k = b.v[pivot]; if (Math.abs(k) > 1e-12) for (let j = 0; j < v.length; j++) b.v[j] -= k * v[j]; }
    basis.push({ pivot, v });
  }
  return {
    answers: rows.length,
    /** Whether the sum of these finest cells can be computed exactly from the answers. */
    solves(cells) {
      const v = new Float64Array(leaves.size);
      for (const k of cells) v[leaves.get(k)] = 1;
      for (const b of basis) { const c = v[b.pivot]; if (Math.abs(c) > 1e-9) for (let j = 0; j < v.length; j++) v[j] -= c * b.v[j]; }
      return v.every((x) => Math.abs(x) < 1e-6);
    },
  };
}
/** Every question shape a partner could ask over these months. */
function allQueries(months, parishPairs) {
  const periods = [];
  for (let i = 0; i < months.length; i++) for (let j = i; j < months.length; j++) periods.push({ from: `${months[i]}-01`, to: monthEndDay(months[j]) });
  const filterSets = [{}, { production: ["Broiler"] }, { production: ["Layer"] }, ...parishPairs.map((pair) => ({ parish: pair }))];
  const out = [];
  for (const period of periods) for (const grain of ["month", "quarter", "none"]) for (const groupBy of [null, "parish", "production"]) for (const filters of filterSets) out.push({ period, grain, groupBy, filters });
  return out;
}
const cellsOf = (months, parishes, types) => months.flatMap((m) => parishes.flatMap((p) => types.map((t) => leafKey(m, p, t))));

// ---------------------------------------------------------------------------------------------------------------

test("D1, parish subset: (Philip + Lucy) − Philip no longer gives Lucy", () => {
  const farms = [
    ...Array.from({ length: 5 }, (_, i) => ({ id: `ph${i}`, parish: "Saint Philip", deaths: () => 2 })),
    { id: "lu0", parish: "Saint Lucy", deaths: () => 5 }, { id: "lu1", parish: "Saint Lucy", deaths: () => 4 },
  ];
  const months = ["2023-01", "2023-02", "2023-03"];
  const frozen = freezeAll(dayRows(farms, months), months);
  const jan = { from: "2023-01-01", to: "2023-01-31" };
  assert.equal(value(ask(frozen, { period: jan, filters: { parish: ["Saint Lucy"] } })).reason, "TOO_FEW_FARMS");
  const both = value(ask(frozen, { period: jan, filters: { parish: ["Saint Philip", "Saint Lucy"] } }));
  const philip = value(ask(frozen, { period: jan, filters: { parish: ["Saint Philip"] } }));
  assert.ok(!(both.published && philip.published), "both can't be shown, or their difference is Saint Lucy");
  const a = attacker(frozen, months, allQueries(months, [["Saint Philip", "Saint Lucy"], ["Saint Philip"], ["Saint Lucy"]]));
  for (const m of months) assert.equal(a.solves(cellsOf([m], ["Saint Lucy"], TYPES)), false, `Saint Lucy in ${m}`);
});

test("the attacker is real: it breaks the old live engine on the same farms", () => {
  const farms = [
    ...Array.from({ length: 5 }, (_, i) => ({ id: `ph${i}`, parish: "Saint Philip", deaths: () => 2 })),
    { id: "lu0", parish: "Saint Lucy", deaths: () => 5 }, { id: "lu1", parish: "Saint Lucy", deaths: () => 4 },
  ];
  const months = ["2023-01", "2023-02", "2023-03"];
  const rows = dayRows(farms, months);
  const live = (_, q) => runQuery(rows, checkQuery({ measure: "losses", grain: "month", groupBy: null, filters: {}, compare: null, ...q }).query, { rules: RULES, now: NOW });
  const a = attacker(null, months, allQueries(months, [["Saint Philip", "Saint Lucy"], ["Saint Philip"]]), live);
  assert.equal(a.solves(cellsOf(["2023-01"], ["Saint Lucy"], TYPES)), true, "the live engine leaks Saint Lucy");
});

test("D2 and D5, dates: day edges are gone and a quarter minus two months doesn't give the third", () => {
  const farms = Array.from({ length: 6 }, (_, i) => ({ id: `f${i}`, parish: "Saint Philip", deaths: (m, d) => (i === 0 && m === "2023-03" ? 50 : 1) + (d === 31 && i === 0 ? 0 : 0) }));
  const months = ["2023-01", "2023-02", "2023-03"];
  const frozen = freezeAll(dayRows(farms, months), months);
  // Day ranges are widened to whole months, so 1–31 March and 1–30 March are the same question.
  assert.deepEqual(wholeMonths({ from: "2023-03-01", to: "2023-03-30" }), { from: "2023-03-01", to: "2023-03-31" });
  const mar = value(ask(frozen, { period: { from: "2023-03-01", to: "2023-03-31" } }));
  assert.equal(mar.reason, "DOMINANT_FARM");
  const q1 = value(ask(frozen, { period: { from: "2023-01-01", to: "2023-03-31" }, grain: "quarter" }));
  const jan = value(ask(frozen, { period: { from: "2023-01-01", to: "2023-01-31" } }));
  const feb = value(ask(frozen, { period: { from: "2023-02-01", to: "2023-02-28" } }));
  assert.ok([q1, jan, feb].some((p) => !p.published), "Q1, January and February can't all be shown, or Q1 − Jan − Feb = March");
  const a = attacker(frozen, months, allQueries(months, [["Saint Philip"]]));
  assert.equal(a.solves(cellsOf(["2023-03"], PARISHES, TYPES)), false);
});

test("D3, two hidden parishes: their combined remainder (4 farms) is protected too", () => {
  const farms = [
    ...Array.from({ length: 5 }, (_, i) => ({ id: `ph${i}`, parish: "Saint Philip", deaths: () => 3 })),
    ...Array.from({ length: 5 }, (_, i) => ({ id: `mi${i}`, parish: "Saint Michael", deaths: () => 1 })),
    { id: "lu0", parish: "Saint Lucy", deaths: () => 2 }, { id: "lu1", parish: "Saint Lucy", deaths: () => 3 },
    { id: "pe0", parish: "Saint Peter", deaths: () => 1 }, { id: "pe1", parish: "Saint Peter", deaths: () => 2 },
  ];
  const months = ["2023-01", "2023-02", "2023-03"];
  const frozen = freezeAll(dayRows(farms, months), months);
  const a = attacker(frozen, months, allQueries(months, [["Saint Lucy", "Saint Peter"], ["Saint Philip", "Saint Michael"]]));
  for (const m of months) {
    assert.equal(a.solves(cellsOf([m], ["Saint Lucy", "Saint Peter"], TYPES)), false, `Lucy + Peter in ${m}`);
    assert.equal(a.solves(cellsOf([m], ["Saint Lucy"], TYPES)), false);
  }
});

test("random farms over a year: no hidden figure can be solved from every answer a partner can get", () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    let s = seed * 9301 + 49297;
    const rand = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    const farms = Array.from({ length: 22 }, (_, i) => ({
      id: `r${seed}-${i}`, parish: PARISHES[Math.floor(rand() * 5)], production: rand() < 0.7 ? "Broiler" : "Layer",
      deaths: ((k) => (m, d) => (d % 7 === 0 ? k : 0))(1 + Math.floor(rand() * (i === 0 ? 40 : 4))),
    }));
    const months = monthRange("2023-01", "2023-06");
    const frozen = freezeAll(dayRows(farms, months), months);
    const parishPairs = [[PARISHES[0], PARISHES[1]], [PARISHES[2], PARISHES[3]], [PARISHES[0]], [PARISHES[4]]];
    const a = attacker(frozen, months, allQueries(months, parishPairs));
    assert.ok(a.answers > 100);
    // Every cell the rules hid for its own sake (too few farms, one farm dominating) must stay unknown.
    let checked = 0;
    for (const [m, f] of frozen) for (const [key, c] of Object.entries(f.cells.deaths)) {
      if (c.r !== "TOO_FEW_FARMS" && c.r !== "DOMINANT_FARM") continue;
      const [t, p, r] = key.split("|");
      const ms = t.includes("Q") ? monthRange(`${t.slice(0, 4)}-${String((Number(t.slice(6)) - 1) * 3 + 1).padStart(2, "0")}`, m) : t.length === 7 ? [t] : monthRange(`${t}-01`, m);
      assert.equal(a.solves(cellsOf(ms, p === "*" ? PARISHES : [p], r === "*" ? TYPES : [r])), false, `seed ${seed}: ${key} (${c.r})`);
      checked += 1;
    }
    assert.ok(checked > 0, "the random data hides something");
  }
});

test("with nothing to hide, answers match the live engine exactly", () => {
  const farms = Array.from({ length: 8 }, (_, i) => ({ id: `e${i}`, parish: i < 4 ? "Saint Philip" : "Christ Church", deaths: (m, d) => (d + i) % 3 }));
  const months = ["2023-01", "2023-02", "2023-03"];
  const rows = dayRows(farms, months);
  const frozen = freezeAll(rows, months);
  for (const measure of ["losses", "live_birds", "mortality_rate"]) {
    const q = checkQuery({ measure, period: { from: "2023-01-01", to: "2023-03-31" }, grain: "month", groupBy: null, filters: {} }).query;
    const live = runQuery(rows, q, { rules: RULES, now: NOW });
    const prot = answerQuery(frozen, q, { rules: RULES });
    assert.deepEqual(prot.series[0].points.map((p) => p.value), live.series[0].points.map((p) => p.value), measure);
  }
});

test("months must be frozen in order, and only once they pass the delay", () => {
  assert.throws(() => freezeMonth({ month: "2023-03", rows: [], earlier: [], rules: RULES, now: NOW }), /in order/);
  assert.equal(lastFreezableMonth(new Date("2024-06-30T00:00:00Z"), 90), "2024-03");
  assert.equal(lastFreezableMonth(new Date("2024-06-28T00:00:00Z"), 90), "2024-02");
  const frozen = freezeAll(dayRows([{ id: "x", parish: "Saint Philip", deaths: () => 1 }], ["2023-01"]), ["2023-01"]);
  assert.equal(value(ask(frozen, { period: { from: "2023-02-01", to: "2023-02-28" } })).reason, "DELAY", "a month not yet frozen is never shown");
});

test("hidden values never leave an answer", () => {
  const farms = [{ id: "a", parish: "Saint Lucy", deaths: () => 777 }, ...Array.from({ length: 5 }, (_, i) => ({ id: `b${i}`, parish: "Saint Philip", deaths: () => 1 }))];
  const months = ["2023-01"];
  const frozen = freezeAll(dayRows(farms, months), months);
  const text = JSON.stringify(ask(frozen, { period: { from: "2023-01-01", to: "2023-01-31" }, groupBy: "parish" }));
  assert.equal(text.includes(String(777 * 31)), false);
  for (const f of farms) assert.equal(text.includes(`"${f.id}"`), false, "no farm id");
});

test("a parish or type outside the lists counts as Not recorded, so every farm is inside exactly one part", () => {
  const rows = farmMonthRows([{ farmId: "t", day: "2023-01-05", parish: "Port of Spain", production: "Duck", deaths: 3 }]);
  assert.equal(rows[0].parish, "Not recorded");
  assert.equal(rows[0].production, "Not recorded");
  const farms = [{ id: "away", parish: "Port of Spain", deaths: () => 9 }, ...Array.from({ length: 6 }, (_, i) => ({ id: `p${i}`, parish: "Saint Philip", deaths: () => 1 }))];
  const months = ["2023-01"];
  const frozen = freezeAll(dayRows(farms, months), months);
  const a = attacker(frozen, months, allQueries(months, [["Saint Philip"]]));
  assert.equal(a.solves(cellsOf(months, ["Not recorded"], TYPES)), false, "the farm outside the lists can't be singled out");
});

test("the loss rate is hidden where some farms share live birds but not losses", () => {
  const farms = Array.from({ length: 8 }, (_, i) => ({ id: `m${i}`, parish: "Saint Philip", deaths: () => 1 }));
  const months = ["2023-01"];
  const rows = dayRows(farms, months).map((r) => (r.farmId === "m0" ? { ...r, deaths: null } : r));
  const frozen = freezeAll(rows, months);
  const q = checkQuery({ measure: "mortality_rate", period: { from: "2023-01-01", to: "2023-01-31" }, grain: "month", groupBy: null, filters: {} }).query;
  assert.equal(answerQuery(frozen, q, { rules: RULES }).series[0].points[0].reason, "INCOMPLETE");
  const all = freezeAll(dayRows(farms, months), months);
  assert.equal(answerQuery(all, q, { rules: RULES }).series[0].points[0].published, true);
});

test("comparisons cover the same number of whole months", () => {
  assert.deepEqual(comparisonMonths({ from: "2023-03-01", to: "2023-03-30" }, "previous_period"), { from: "2023-02-01", to: "2023-02-28" });
  assert.deepEqual(comparisonMonths({ from: "2023-01-10", to: "2023-03-02" }, "previous_period"), { from: "2022-10-01", to: "2022-12-31" });
  assert.deepEqual(comparisonMonths({ from: "2024-02-01", to: "2024-02-29" }, "previous_year"), { from: "2023-02-01", to: "2023-02-28" });
});

