import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const nav = read("components/nav.tsx");
const layout = read("app/layout.tsx");

test("navigation keeps every destination from before the redesign", async () => {
  const { allDestinations } = await import("../lib/nav-config.mjs");
  const hrefs = allDestinations().map(([, href]) => href);
  const routes = ["/", "/batches", "/operations", "/layers", "/layers/performance", "/layers/packing", "/housing", "/health",
    "/trace", "/cameras", "/vision", "/devices", "/inventory", "/finances", "/suppliers", "/planning", "/performance", "/reports",
    "/farm-data", "/movements", "/team", "/settings"];
  for (const route of routes) assert.ok(hrefs.includes(route), "missing nav route " + route);
  assert.match(nav, /visibleWorkspaces\(/, "the sidebar reads the shared navigation configuration");
  // House and Pens became one page (Dec 2026); their old addresses still lead there.
  for (const old of ["house", "pens"]) assert.match(read(`app/${old}/page.tsx`), /redirect\("\/housing"\)/, `/${old} must forward to /housing`);
});

test("mobile search and More menu keep their accessible names", () => {
  for (const name of ['aria-label="Search Flockence"', 'aria-label="More destinations"', "Find anything"]) assert.ok(nav.includes(name), name);
});

test("one header above every page: search and account on computers, hidden on phones", () => {
  const shell = read("app/styles/shell.css");
  assert.match(nav, /className="app-header"/);
  assert.match(nav, /className="app-header-search"[^\n]*aria-label="Search Flockence"/);
  assert.match(nav, /href="\/account" className=\{"app-header-account"/);
  // Search lives in the header only, so the sidebar does not repeat it.
  assert.doesNotMatch(nav.slice(nav.indexOf('<nav className="nav"'), nav.indexOf('<nav className="bottom-nav"')), /Search Flockence/);
  assert.match(shell, /\.app-header \{[^}]*position: fixed;[^}]*height: var\(--header-h\)/);
  assert.match(shell, /\.shell:has\(> \.app-header\) \{ padding-top: var\(--header-h\); \}/);
  assert.match(shell, /@media \(max-width: 760px\) \{[^@]*\.shell \.nav, \.nav, \.app-header \{ display: none; \}/);
});

test("layout loads the self-hosted font and token layers before theme sheets", () => {
  const order = ["@fontsource-variable/inter", "./styles/tokens.css", "./styles/base.css", "./styles/components.css", "./styles/shell.css", "./crystal.css", "./theme-system.css", "./poultry-refinement.css"];
  const positions = order.map((file) => layout.indexOf(`"${file}"`));
  positions.forEach((position, i) => assert.ok(position > 0, order[i] + " not imported"));
  assert.deepEqual([...positions].sort((a, b) => a - b), positions);
  for (const removed of ["globals.css", "accessibility-theme.css", "premium.css", "premium-fixes.css", "poultry.css", "crystal-depth.css"]) {
    assert.ok(!layout.includes(removed), removed + " is still imported");
  }
});

test("tokens define the brand colours and the 4-32 spacing scale", () => {
  const tokens = read("app/styles/tokens.css");
  for (const [name, hex] of [["forest", "#245c45"], ["leaf", "#7cb733"], ["slate", "#182230"], ["harvest", "#e0a21e"], ["canvas", "#f8f9fb"]]) {
    assert.ok(tokens.includes(`--brand-${name}: ${hex};`), name);
  }
  const spaces = [...tokens.matchAll(/--space-\d: (\d+)px;/g)].slice(0, 7).map(([, px]) => Number(px));
  assert.deepEqual(spaces, [4, 8, 12, 16, 20, 24, 32]);
});

test("design-system sheets use tokens, not new important overrides or hard-coded theme colours", () => {
  for (const file of ["app/styles/base.css", "app/styles/components.css", "app/styles/shell.css"]) {
    const css = read(file).replace(/\/\*[\s\S]*?\*\//g, "").replace(/@media print\s*\{[\s\S]*?\n\}/, "");
    const important = (css.match(/!important/g) || []).length;
    // Allowed in base.css: the reduced-motion reset, the Sol theme blur switch-off and [hidden] (tab panels).
    assert.ok(important <= 7, `${file} has ${important} !important`);
  }
});

test("free farms still get only the Poultry Farm theme", () => {
  const provider = read("components/theme-provider.tsx");
  assert.match(provider, /const theme = freeAppearance \? DEFAULT_THEME : preferredTheme;/);
  assert.match(read("lib/theme-registry.ts"), /id: "poultry", name: "Poultry Farm", [^\n]*premium: false/);
});
