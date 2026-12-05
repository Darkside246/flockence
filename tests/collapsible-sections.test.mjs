// Owner, 4 Dec 2026: overview sections open and close. Rules: what needs attention never collapses; supporting groups
// start closed and say what is inside; each person's choice is remembered; a closed section renders nothing.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OVERVIEW_TIERS, overviewBlocks } from "../lib/overview-layout.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("Needs attention and the key figures can never be collapsed", () => {
  const tier = (id) => OVERVIEW_TIERS.find((t) => t.id === id);
  assert.equal(tier("attention").collapse, "never");
  assert.equal(tier("top").collapse, undefined, "hero and key figures are not collapsible");
  for (const s of ["alerts", "actions", "kpis"]) {
    const home = OVERVIEW_TIERS.find((t) => t.sections.includes(s));
    assert.ok(!home.collapse || home.collapse === "never", s + " must stay visible");
  }
});

test("supporting groups start closed and each says what is inside; every section is still placed once", () => {
  const groups = OVERVIEW_TIERS.flatMap((t) => t.groups ?? []);
  assert.ok(groups.length >= 4);
  for (const g of groups) {
    assert.ok(g.hint && g.hint.length > 8, g.id + " has a hint");
    assert.equal(g.collapse, g.id === "conditions" ? "open" : "closed", g.id);
  }
  // Owner, 4 Dec 2026: cameras follow the house temperature in one group, open to start.
  const conditions = groups.find((g) => g.id === "conditions");
  assert.deepEqual(conditions.sections, ["environment", "cameras", "money:weather"]);
  const blocks = overviewBlocks();
  assert.equal(new Set(blocks).size, blocks.length, "no block placed twice");
});

test("the collapsible section is an accessible disclosure, remembers the choice and renders nothing when closed", () => {
  const c = read("components/collapsible-section.tsx");
  assert.match(c, /<button type="button" aria-expanded=\{open\} aria-controls=\{id \+ "-body"\} onClick=\{toggle\}>/);
  assert.match(c, /hidden=\{!open\}>\{open \? children : null\}<\/div>/);
  assert.match(c, /window\.localStorage\.setItem\(key, open \? "1" : "0"\)/);
  assert.match(c, /try \{/, "storage failures (private mode) do not break the page");
  const page = read("app/page.tsx");
  assert.match(page, /`flockence\.overview\.open\.\$\{session\?\.id \?\? "me"\}\.\$\{id\}`/, "remembered per person");
  assert.match(page, /<CollapseAllControls \/>/);
});
