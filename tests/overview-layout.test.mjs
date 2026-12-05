import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OVERVIEW_TIERS, overviewBlocks, overviewKpis, placedSections, sectionOf } from "../lib/overview-layout.mjs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("§40 order: heading and figures, needs attention, production, active flocks, then grouped details", () => {
  assert.deepEqual(OVERVIEW_TIERS.map((t) => t.id), ["top", "attention", "production", "flocks", "details"]);
  assert.deepEqual(OVERVIEW_TIERS[0].sections, ["hero", "kpis"]);
  assert.ok(OVERVIEW_TIERS.find((t) => t.id === "details").groups.length >= 3, "supporting information is grouped");
});

test("every dashboard section the owner can choose is still on the page, and each card is placed once", () => {
  const ids = [...read("lib/dashboard-sections.ts").matchAll(/\{ id: "(\w+)"/g)].map((m) => m[1]);
  assert.ok(ids.length >= 16);
  const placed = placedSections();
  for (const id of ids) assert.ok(placed.has(id), `section ${id} is placed`);
  for (const id of placed) assert.ok(ids.includes(id), `placed ${id} is a known section`);
  const blocks = overviewBlocks();
  assert.equal(new Set(blocks).size, blocks.length, "no card twice");
  assert.equal(sectionOf("money:weather"), "money");
});

const base = { liveBirds: 1200, liveBroilerBirds: 1000, liveLayerBirds: 200, activeBroilerFlocks: 2, activeLayerFlocks: 1, mortalityCount: 30, mortalityRate: 0.025, economicProfit: 123456, feedInStoreKg: 850.4, eggsToday: { total: 180, saleable: 171, collections: 1 }, liveBirdsUnavailable: [] };
const ids = (cards) => cards.map((c) => c.id);

test("four to six key figures, chosen by what the farm keeps", () => {
  assert.deepEqual(overviewKpis(null), []);
  assert.deepEqual(ids(overviewKpis(base)), ["broilers", "layers", "eggs", "feed", "mortality", "profit"]);
  assert.deepEqual(ids(overviewKpis({ ...base, activeLayerFlocks: 0 })), ["broilers", "feed", "mortality", "profit"]);
  assert.deepEqual(ids(overviewKpis({ ...base, activeBroilerFlocks: 0 })), ["layers", "eggs", "feed", "mortality", "profit"]);
  assert.deepEqual(ids(overviewKpis({ ...base, activeBroilerFlocks: 0, activeLayerFlocks: 0 })), ["live", "feed", "mortality", "profit"]);
  for (const d of [base, { ...base, activeLayerFlocks: 0 }, { ...base, activeBroilerFlocks: 0, activeLayerFlocks: 0 }]) {
    const n = overviewKpis(d).length;
    assert.ok(n >= 4 && n <= 6, `${n} cards`);
  }
});

test("a figure that is not known shows a dash, never 0", () => {
  const cards = overviewKpis({ ...base, feedInStoreKg: null, eggsToday: null, mortalityRate: null, economicProfit: undefined, liveBroilerBirds: undefined });
  const v = Object.fromEntries(cards.map((c) => [c.id, c]));
  for (const id of ["feed", "eggs", "mortality", "profit", "broilers"]) assert.equal(v[id].value, "—", id);
  assert.match(v.eggs.foot, /No collection recorded today/);
  assert.match(v.feed.foot, /unavailable/);
});

test("real values are shown with their units, and the notes are honest", () => {
  const v = Object.fromEntries(overviewKpis(base).map((c) => [c.id, c]));
  assert.equal(v.broilers.value, "1,000");
  assert.equal(v.eggs.value, "180");
  assert.match(v.eggs.foot, /171 saleable · 1 collection$/);
  assert.equal(v.feed.value, "850 kg");
  assert.equal(v.mortality.value, "2.5%");
  assert.match(v.profit.value, /1,234\.56/);
  const gap = Object.fromEntries(overviewKpis({ ...base, liveBirdsUnavailable: ["Flock A"] }).map((c) => [c.id, c]));
  assert.match(gap.broilers.foot, /1 flock not counted: records do not add up/);
  const neg = Object.fromEntries(overviewKpis({ ...base, feedInStoreKg: -20 }).map((c) => [c.id, c]));
  assert.match(neg.feed.foot, /check feed purchases/);
});

test("the overview page renders the tiers and keeps the safety warnings", () => {
  const page = read("app/page.tsx");
  assert.match(page, /OVERVIEW_TIERS/);
  assert.match(page, /overviewKpis\(data\)/);
  assert.match(page, /<h2 id=\{"tier-" \+ tier\.id\}>/);
  assert.match(page, /Withdrawal hold:/, "withdrawal warning kept");
  assert.match(page, /Welfare signs recorded/, "welfare warning kept");
  assert.match(page, /\["Operations score", data\.farmScore/, "the operations score is kept, in the detailed figures");
  assert.doesNotMatch(page, /metric-label">Operations score/, "the composite score is no longer a headline figure");
});

test("feed in store comes from the feed ledger and eggs today from the egg collections", () => {
  const ops = read("lib/operations.ts");
  assert.match(ops, /feedStore\(prisma as unknown as Parameters<typeof feedStore>\[0\], farmId\)\.catch\(\(\) => null\)/);
  assert.match(ops, /feedInStoreKg: store \? store\.inStoreKg : null/);
  assert.match(ops, /eggCollection\.aggregate\(\{ where: \{ farmId, date: today \}/);
});
