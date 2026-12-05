// Record activity (Flockence 2.0 Phase 7a, directive §38): the activity list points at real pages and tabs, hides
// what a role cannot record (matching the route's own check), covers the §38 activities, and previews only from
// known numbers.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { ACTIVITIES, GROUPS, activitiesFor, feedPreview, lossPreview } from "../lib/record-activity.mjs";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");

test("ids are unique and every activity sits in a known group", () => {
  assert.equal(new Set(ACTIVITIES.map((a) => a.id)).size, ACTIVITIES.length);
  const groups = new Set(GROUPS.map(([id]) => id));
  for (const a of ACTIVITIES) assert.ok(groups.has(a.group), a.id);
});

test("every page activity opens a real page, and its #part exists there", () => {
  for (const a of ACTIVITIES.filter((x) => x.mode === "page")) {
    const [path, hash] = a.href.split("#");
    const file = `app${path === "/" ? "" : path}/page.tsx`;
    assert.ok(existsSync(new URL(file, root)), `${a.id}: ${file} exists`);
    if (hash) {
      // Either a section with that id (the browser scrolls to it) or a tab the page opens from the hash.
      const src = read(file);
      const anchor = src.includes(`id="${hash}"`);
      const tab = /location\.hash/.test(src) && src.includes(`"${hash}"`);
      assert.ok(anchor || tab, `${a.id}: ${file} has a section or tab "${hash}"`);
    }
  }
});

test("record-here activities save through the existing routes (one transaction path)", () => {
  const src = read("components/quick-log.tsx");
  const routes = { MORTALITY: "/api/mortality", FEED: "/api/feed-usage", WEIGHT: "/api/weights", EXPENSE: "/api/expenses", EGGS: "/api/egg-collections" };
  for (const a of ACTIVITIES.filter((x) => x.mode === "here")) {
    assert.ok(routes[a.entry], a.id);
    assert.ok(src.includes(`"${routes[a.entry]}"`), `${a.id} posts to ${routes[a.entry]}`);
    assert.ok(existsSync(new URL(`app${routes[a.entry]}/route.ts`, root)));
  }
});

test("roles match each route's own check", () => {
  const managersOnly = (route) => /export async function POST[\s\S]{0,200}currentUserOrRoleResponse\(request, \["OWNER", "MANAGER"\]\)/.test(read(`app/api/${route}/route.ts`));
  const byId = Object.fromEntries(ACTIVITIES.map((a) => [a.id, a]));
  for (const [id, route] of [["expense", "expenses"], ["sale", "sales"], ["harvest", "slaughter"], ["processing", "processing"], ["treatment", "health/treatments"], ["mortality", "mortality"], ["weight", "weights"], ["feed-use", "feed-usage"], ["eggs", "egg-collections"]]) {
    assert.equal(!byId[id].roles.includes("WORKER"), managersOnly(route), `${id} vs /api/${route}`);
  }
});

test("a worker does not see manager-only activities; read-only sees none", () => {
  const ids = (s, farm) => activitiesFor(s, farm).flatMap((g) => g.items.map((a) => a.id));
  const worker = ids({ role: "WORKER" });
  for (const id of ["expense", "sale", "treatment", "harvest", "feed-count"]) assert.ok(!worker.includes(id), id);
  assert.ok(worker.includes("mortality"));
  assert.ok(ids({ role: "OWNER" }).includes("expense"));
  assert.deepEqual(activitiesFor({ role: "READ_ONLY" }), []);
  assert.deepEqual(activitiesFor(null), []);
});

test("egg work is hidden on a broiler-only farm and harvest work on a layer-only farm; nothing hidden before flocks exist", () => {
  const ids = (types) => activitiesFor({ role: "OWNER" }, { productionTypes: types }).flatMap((g) => g.items.map((a) => a.id));
  assert.ok(!ids(["BROILER"]).includes("eggs"));
  assert.ok(ids(["BROILER"]).includes("harvest"));
  assert.ok(!ids(["LAYER"]).includes("harvest"));
  assert.ok(ids(["LAYER", "BROILER"]).includes("eggs") && ids(["LAYER", "BROILER"]).includes("harvest"));
  assert.equal(ids([]).length, ACTIVITIES.length);
});

test("§38 activities are all reachable", () => {
  const labels = ACTIVITIES.map((a) => a.label.toLowerCase()).join(" | ");
  for (const word of ["died", "feed bought", "feed put out", "eggs collected", "grade", "pack", "weigh", "water", "health", "treatment", "moved", "slaughter", "processing", "sale", "expense"]) {
    assert.ok(labels.includes(word), word);
  }
});

test("loss preview uses the ledger's live birds and refuses more losses than birds", () => {
  assert.deepEqual(lossPreview(1000, 1), { ok: true, liveBirds: 1000, after: 999, message: "1000 birds now, 999 after this is saved." });
  assert.equal(lossPreview(5, 6).ok, false);
  assert.equal(lossPreview(null, 3), null, "unknown live birds: no guess");
  assert.equal(lossPreview(100, ""), null);
  assert.equal(lossPreview(100, 1.5), null);
});

test("feed preview converts with the feed's own bag weight and never assumes 50 kg", () => {
  assert.equal(feedPreview(200, 2, "BAG", 50).after, 100, "four 50 kg bags bought, two put out → 100 kg");
  assert.equal(feedPreview(200, 2, "BAG", 25).after, 150);
  assert.equal(feedPreview(200, 2, "BAG", null), null, "bag weight unknown: no guess");
  assert.equal(feedPreview(10, 500, "G", null).after, 9.5);
  assert.equal(feedPreview(5, 10, "KG", null).short, true);
  assert.equal(feedPreview(null, 10, "KG", null), null);
  assert.equal(feedPreview(10, 1, "MEASURE", null), null);
});
