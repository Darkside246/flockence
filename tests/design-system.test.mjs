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

test("shared pieces use the approved sizes: 50px table rows, sentence-case headings, underlined tabs, 20px cards", () => {
  const components = read("app/styles/components.css");
  const base = read("app/styles/base.css");
  const poultry = read("app/poultry-refinement.css");
  const rule = (css, selector) => css.split("\n").find(line => line.startsWith(selector + " {")) ?? "";
  const head = rule(components, ".ds-table thead th");
  assert.match(head, /height: 40px;/);
  assert.doesNotMatch(head, /text-transform: uppercase/);
  assert.match(rule(components, ".ds-table :is(td, tbody th)"), /height: 50px;/);
  assert.match(rule(components, ".ds-sort"), /min-height: 40px;/);
  const tab = rule(components, ".ds-tab, .tabs .tab");
  assert.match(tab, /min-height: 40px;/);
  assert.match(tab, /border-bottom: 2px solid transparent;/);
  assert.match(rule(components, ".ds-card-head"), /min-height: 52px;/);
  assert.match(rule(components, ".ds-card-body"), /padding: var\(--space-5\);/);
  assert.match(base, /\.card \{[^}]*padding: var\(--space-5\);/);
  assert.match(base, /@media \(max-width: 760px\) \{ \.card \{ padding: var\(--space-4\); \} \}/);
  // Labels are dark text so a field's name reads before its hint; row headings are not greyed out in Poultry.
  assert.match(rule(base, "label"), /color: var\(--ds-text\);/);
  assert.match(poultry, /html\[data-theme="poultry"\] thead th \{/);
  assert.doesNotMatch(poultry, /html\[data-theme="poultry"\] th \{/);
  assert.doesNotMatch(poultry, /\.tab\.active/);
});

test("Overview in the premium look: one key-figure strip with even rows, quiet section labels, every block kept", () => {
  const css = read("app/styles/dashboard.css");
  const page = read("app/page.tsx");
  const premium = css.slice(css.indexOf("Premium Overview"));
  assert.ok(premium.length > 100, "premium Overview block present");
  for (const line of premium.split("\n").filter(l => l.includes("{") && !l.trim().startsWith("@media") && !l.trim().startsWith("/*") && l.trim() !== "}")) {
    assert.match(line.trim(), /^html\[data-theme="poultry"\]/, "Poultry only: " + line.trim().slice(0, 80));
  }
  assert.match(premium, /\.cx-kpis \{ gap: 0; overflow: hidden;/);
  assert.match(premium, /cx-kpis:has\(> \.cx-kpi:nth-child\(4\):last-child\) \{ grid-template-columns: repeat\(2/);
  assert.match(premium, /\.hero-kicker \{[^}]*text-transform: none;/);
  // Phones keep 44px actions and a single hero column.
  const phone = premium.slice(premium.lastIndexOf("@media (max-width: 760px)"));
  assert.match(phone, /\.cx-action \{ min-height: var\(--control-h-touch\); \}/);
  assert.match(phone, /\.cx-hero \{ grid-template-columns: minmax\(0, 1fr\); \}/);
  // Restyle only: the integrations and records the Overview showed before are all still rendered.
  for (const block of ["\"cameras\":", "<CameraWall", "<SensorBoard", "\"money:weather\":", "\"procurement\":", "\"timeline\":", "\"actions\":", "\"round\":", "<FarmBriefing", "<TaskPanel"]) {
    assert.ok(page.includes(block), block);
  }
});

test("Flocks in the premium look: flush flock table, aligned form labels, full-width choices, phone cards not clipped", () => {
  const css = read("app/styles/components.css");
  assert.match(css, /\.flocks-mortality \{[^}]*align-items: start;/);
  assert.match(css, /\.flocks-list \.ds-table-wrap \{ margin: 0 calc\(-1 \* var\(--space-5\)\) calc\(-1 \* var\(--space-5\)\); border: 0;/);
  assert.match(css, /@container flocks-new \(max-width: 460px\) \{ \.flocks-new \.grid2 \{ grid-template-columns: minmax\(0, 1fr\); \} \}/);
  // On phones each flock is a stacked card; its cells must not take the 50px table row height.
  assert.match(css, /\.flocks-table :is\(th\[scope="row"\], td\) \{ height: auto; padding: 0; border: 0; \}/);
  // Restyle only: the page still offers the list tabs, mortality form and new-flock form.
  const page = read("app/batches/page.tsx");
  for (const part of ['aria-label="Flock lists"', 'id="record-mortality"', 'id="new-flock-title"', "Edit flock", "Delete flock", "Close flock"]) assert.ok(page.includes(part), part);
});

test("Houses & pens: the layout plan follows its card and the heat strip is not styled by Farm Vision", () => {
  const css = read("app/styles/components.css");
  const vision = read("app/vision/vision.css");
  assert.match(css, /:has\(> \.house-plan\) \{ container: house-plan \/ inline-size; \}/);
  assert.match(css, /@container house-plan \(max-width: 560px\) \{ \.house-plan \{ grid-template-columns: repeat\(3, minmax\(0, 1fr\)\); \} \}/);
  // Farm Vision's hour buttons share the .heat-hour name with House and Pens' forecast strip; Vision's rules stay in its strip.
  for (const line of vision.replace(/\/\*[\s\S]*?\*\//g, "").split("\n").filter(l => /(^|[\s,]|\{ )\.heat-hour[\s.:{]/.test(l))) {
    assert.match(line, /\.(heat-hours-strip|vision-heat-watch) \.heat-hour/, line.slice(0, 90));
  }
});

test("Poultry app-wide: grey sentence-case section labels, underlined sub-page links, figure rows as one even strip", () => {
  const poultry = read("app/poultry-refinement.css");
  assert.match(poultry, /\.shell :is\(\.hero-kicker,\.cx-hero-kicker\) \{[^}]*color: var\(--text-secondary\);[^}]*text-transform: none;/);
  assert.match(poultry, /:is\(\.layer-ops-nav,\.workspace-nav\) a\[aria-current="page"\] \{[^}]*border-bottom-color: var\(--accent-primary\);/);
  assert.match(poultry, /\.dashboard-grid:has\(> \.metric-card\) \{ gap: 0; overflow: hidden;/);
  assert.match(poultry, /\.dashboard-grid > \.metric-card \{ justify-content: flex-start;/);
  assert.match(poultry, /\.dashboard-grid:has\(> \.metric-card:nth-child\(3\):last-child, > \.metric-card:nth-child\(6\):last-child\) \{ grid-template-columns: repeat\(3/);
  // Every sub-navigation still renders its links (style only).
  for (const file of ["components/layer-ops-nav.tsx", "components/business-operations.tsx", "components/health/health-operations.tsx", "components/inventory-operations.tsx", "components/monitoring-operations.tsx", "components/intelligence-operations.tsx"]) {
    assert.match(read(file), /className="(layer-ops-nav|workspace-nav)[^"]*"/, file);
  }
});

test("Pack eggs: an egg shortfall is shown as a warning, with the directive's status fills in Poultry", () => {
  const packing = read("app/layers/packing/page.tsx");
  assert.match(packing, /<p className="notice notice-warning" role="status">You are short by/);
  const base = read("app/styles/base.css");
  assert.match(base, /\.notice-warning \{ background: var\(--ds-warning-soft\); color: var\(--ds-warning\);/);
  const poultry = read("app/poultry-refinement.css");
  for (const [name, hex] of [["success", "#ecfdf3"], ["warning", "#fffaeb"], ["danger", "#fef3f2"], ["info", "#eff8ff"]]) {
    assert.ok(poultry.includes(`--ds-${name}-soft: ${hex};`), name);
  }
});

test("headings follow one scale: 26px page title, 18px page sections, 16px notes (Planning had a section as big as the title)", () => {
  assert.match(read("app/styles/shell.css"), /\.shell \.topbar h1 \{ margin: 0; font-size: var\(--text-page\);[^}]*font-weight: var\(--weight-semibold\);/);
  const css = read("app/styles/components.css");
  assert.match(css, /\.ds-page-header h1 \{ font-size: var\(--text-page\); \}/);
  assert.match(css, /\.ds-page-header h2 \{ font-size: var\(--text-xl\); \}/);
  assert.match(css, /\.planning-intro h2 \{ margin: 0 0 4px; font-size: var\(--text-lg\);/);
});

test("fields line up: one height for every single-line field, and Trace's code button on the field's row", () => {
  const base = read("app/styles/base.css");
  assert.match(base, /input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\):not\(\[type="range"\]\):not\(\[type="color"\]\):not\(\[type="file"\]\), select \{ height: var\(--control-h\); padding-block: 0; \}/);
  const css = read("app/styles/components.css");
  assert.match(css, /\.trace-pick \.grid2 > form\.form \{ grid-template-columns: minmax\(0, 1fr\) auto; align-items: end;/);
  // Trace still offers both ways in: pick a batch, or paste a code.
  const trace = read("app/trace/page.tsx");
  assert.ok(trace.includes('<option value="">Select batch</option>') && trace.includes("Open trace code"));
});

test("Health: case-status filters look like the tabs they are, and the four figures are one strip (Poultry)", () => {
  const poultry = read("app/poultry-refinement.css");
  assert.match(poultry, /\.section-tabs :is\(a, button\):is\(\.active, \[aria-selected="true"\]\) \{[^}]*border-bottom-color: var\(--accent-primary\);/);
  assert.match(poultry, /:is\(\.health-metrics, \.finance-overview-grid, \.fd-tiles\) \{ gap: 0; overflow: hidden;/);
  // The filters keep their tab semantics and counts; the four figures stay.
  assert.match(read("components/health/case-board.tsx"), /className="section-tabs" role="tablist" aria-label="Case status"/);
  const health = read("app/health/page.tsx");
  for (const label of ["Open cases", "Urgent", "Under treatment", "Pending tests"]) assert.ok(health.includes(`<span>${label}</span>`), label);
});

test("Inventory: on wide screens the side forms no longer stack beside a short stock list (placement only)", () => {
  const css = read("app/styles/components.css");
  assert.match(css, /@media \(min-width: 1101px\) \{\s*\.resource-layout:has\(> \.stock-list\) > \.resource-side \{ display: contents; \}/);
  assert.match(css, /> \.resource-side > :first-child \{ grid-column: 2; grid-row: 1 \/ span 2; \}/);
  // All three forms and the temperature history are still on the page, in the same order.
  const page = read("app/inventory/page.tsx");
  let at = 0;
  for (const title of ["Add or receive stock", "Edit storage location", "Storage temperature check", "Recent temperature history"]) {
    const next = page.indexOf(title, at);
    assert.ok(next > at, title);
    at = next;
  }
});

test("Suppliers: a filter checkbox keeps its own size beside its label, and the add form pairs its fields", () => {
  const css = read("app/styles/components.css");
  assert.ok(!/\.ds-filters :is\(input, select\)/.test(css), "filter width rules must skip checkboxes");
  assert.match(css, /\.ds-filters :is\(input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\), select\) \{ width: auto; min-width: 160px;/);
  assert.match(css, /\.resource-form \{ position: sticky;[^}]*minmax\(min\(100%, 150px\), 1fr\)/);
  assert.match(css, /@media \(max-width: 760px\) \{ \.resource-form \{ grid-template-columns: minmax\(0, 1fr\); \} \}/);
  assert.match(read("app/suppliers/page.tsx"), /<label className="check-line"><input type="checkbox" checked=\{showInactive\}/);
});

test("Finances: money figures as one strip, four-figure previews in even rows, one empty-state style", () => {
  const poultry = read("app/poultry-refinement.css");
  assert.match(poultry, /:is\(\.health-metrics, \.finance-overview-grid, \.fd-tiles\) \{ gap: 0; overflow: hidden;/);
  assert.match(read("app/styles/base.css"), /\.stats:has\(> :nth-child\(4\):last-child\) \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \}/);
  const page = read("app/finances/page.tsx");
  assert.match(page, /<div className="ds-empty" role="status"><strong>No open orders\.<\/strong>/);
  for (const label of ["Sale preview", "Status", "Currency", "Inventory check"]) assert.ok(page.includes(`<span>${label}</span>`), label);
});

test("Reports: export buttons at the approved size and even on phones; note headings at one size", () => {
  const css = read("app/styles/components.css");
  assert.match(css, /\.report-exports \.ds-actions \.button \{ min-height: var\(--control-h\); \}/);
  assert.match(css, /@media \(max-width: 760px\) \{ \.report-exports \.ds-actions \{ display: grid; grid-template-columns: minmax\(0, 1fr\); \} \}/);
  assert.match(css, /\.ops-note h3 \{ margin: 0 0 4px; font-size: var\(--text-lg\);/);
  const page = read("app/reports/page.tsx");
  for (const label of ["Export batches CSV", "Export sales CSV", "Export inventory CSV", "Export temperatures CSV"]) assert.ok(page.includes(label), label);
});

test("Farm data: one strip of figures, a visible open arrow, full-size Open buttons, paired cards", () => {
  const css = read("app/farm-data/farm-data.css");
  assert.match(css, /\.fd-method summary::before \{ content: "";/);
  assert.match(css, /\.fd-method\[open\] summary::before \{ transform: rotate\(45deg\); \}/);
  assert.match(css, /\.fd-issue \.button \{ min-height: var\(--control-h\); \}/);
  assert.match(css, /\.fd-grid > \.fd-card \{ align-content: start; \}/);
  assert.match(css, /\.fd-issue\.is-fix \.fd-sev \{ background: var\(--ds-warning-soft\);/);
  assert.match(read("app/poultry-refinement.css"), /\.fd-tiles > \.card\.fd-tile \{ display: grid; grid-row: span 3; grid-template-rows: subgrid; \}/);
  const page = read("app/farm-data/page.tsx");
  for (const text of ["Flocks that add up", "Daily checks, last 14 days", "Feed stores counted", "Things to look at", "Stop sharing", "window.print()"]) assert.ok(page.includes(text), text);
});

test("chart scales never repeat or misstate a label, and stay even", async () => {
  const { niceTicks } = await import("../lib/chart-ticks.mjs");
  assert.deepEqual(niceTicks(0, 0, 1), [0, 1]);
  assert.deepEqual(niceTicks(0, 1, 1), [0, 1]);
  assert.deepEqual(niceTicks(0, 0, 100), [0, 100]); // money in cents: $0, $1
  assert.deepEqual(niceTicks(0, 10, 1), [0, 5, 10]); // not 2.5 labelled "3"
  assert.deepEqual(niceTicks(0, 100), [0, 25, 50, 75, 100]);
  const cases = [
    { unit: 1, scale: 1, label: (v) => String(Math.round(v)) },
    { unit: 100, scale: 1, label: (v) => "$" + Math.round(v / 100) },
    { unit: 0.1, scale: 0.01, label: (v) => v.toFixed(1) },
  ];
  for (const { unit, scale, label } of cases) for (const n of [0, 1, 2, 3, 7, 9, 10, 13, 48, 99, 101, 250, 999]) {
    const max = n * scale, ticks = niceTicks(0, max, unit), names = ticks.map(label);
    assert.equal(new Set(names).size, names.length, `${unit}/${max}: ${names}`);
    assert.ok(ticks.length >= 2 && ticks.length <= 7 && ticks.at(-1) >= max, `${unit}/${max}: ${ticks}`);
    for (const t of ticks) assert.ok(Math.abs(t / unit - Math.round(t / unit)) < 1e-6, `${unit}/${max}: ${t}`);
  }
});

test("Performance: eight figures in even rows; chart cards show an open arrow and no legend over an empty chart", () => {
  const poultry = read("app/poultry-refinement.css");
  assert.match(poultry, /@media \(min-width: 940px\) \{ html\[data-theme="poultry"\] \.dashboard-grid:has\(> \.metric-card:nth-child\(8\):last-child\) \{ grid-template-columns: repeat\(4,/);
  assert.match(read("app/styles/components.css"), /\.chart-table summary::before \{ content: "";/);
  assert.ok(read("components/charts.tsx").includes("{!empty && legend}"));
  // A marked point already says its value: never print the latest value over it.
  assert.ok(read("components/charts.tsx").includes("!markers.some((m) => m.x === p.x)"));
  assert.ok(read("components/performance-charts.tsx").includes("yFormat={compactMoney} yUnit={100}"));
});

test("Farm Vision: plain cards with coloured labels, aligned lists, whole words", async () => {
  const layout = read("app/styles/vision-layout.css"), page = read("app/vision/page.tsx"), cameras = read("app/camera-recordings.css");
  assert.ok(!/border-left(-color)?:/.test(cameras), "no thick coloured edges on report cards");
  assert.match(layout, /\.finding-list > \.finding \{ border: 1px solid/);
  assert.match(layout, /\.vision-recent-summary \{[^}]*-webkit-line-clamp: 2/);
  assert.ok(!page.includes(".slice(0, 140)"));
  assert.ok(page.includes("aria-pressed={category === value}"));
  // The same words for a check's status everywhere.
  assert.ok(page.includes("STATUS[status]") && !read("app/vision/reports/page.tsx").includes("const STATUS"));
  // "No checks" is only said once the checks have loaded.
  assert.ok(read("components/vision-accuracy.tsx").includes('{!r ? !error && <p role="status">Loading the checks…</p>'));
  const { penLabel } = await import("../lib/pen-label.mjs");
  assert.equal(penLabel("Pen 1"), "Pen 1");
  assert.equal(penLabel("Brooder pen"), "Brooder pen");
  assert.equal(penLabel("A1"), "Pen A1");
  const { findingsFromAnalysis } = await import("../lib/vision-findings-rules.mjs");
  assert.equal(findingsFromAnalysis({ stillBirds: [{ where: "Lower right of the pen" }] })[0].title, "Possible dead or down bird: lower right of the pen");
});

test("Cameras: recordings fill their rows a page at a time, and the picture before live view is marked not live", () => {
  const page = read("app/cameras/page.tsx"), css = read("app/camera-recordings.css");
  assert.ok(page.includes('.trim().replace(/\\s+/g, "-")'), "spaces, not the letter s, become dashes in a saved picture's name");
  assert.match(css, /\.clip-grid \{[^}]*repeat\(auto-fill, minmax\(176px, 1fr\)\)/);
  assert.ok(page.includes("clips.slice(0, shown)") && page.includes("Show more"));
  assert.ok(page.includes("Last saved picture, not live"));
  // The picture shown before live view must never ask the camera for a fresh one (that wakes it and uses its battery).
  const last = page.slice(page.indexOf("function LastPicture"), page.indexOf("function WakeOverlay"));
  assert.ok(last.includes("/snapshot`") && !last.includes("fresh"));
});

test("Devices: every menu link has its section, readings stack on a phone, states are words not capitals", () => {
  const page = read("app/devices/page.tsx"), env = read("components/monitoring-operations.tsx"), css = read("app/styles/components.css");
  // Sensors and Smart devices are in the monitoring menu, so they must not disappear when gateways are off.
  assert.ok(!page.includes("{registry?.enabled && <>"));
  for (const id of ["cameras", "gateways", "sensors", "smart-devices"]) assert.ok(page.includes(`id="${id}"`), id);
  assert.doesNotMatch(page, /"(REPORTING|STALE|WAITING)"/);
  for (const [name, text] of [["devices", page], ["environment", env]]) {
    const cells = text.match(/<td [^>]*>/g) || [];
    assert.ok(cells.length >= 3, name);
    for (const cell of cells) assert.match(cell, /role="cell" data-label="/, `${name}: ${cell}`);
  }
  assert.match(css, /\.readings-table td::before \{ content: attr\(data-label\)/);
});

test("Team: people are readable and labelled, results show where you acted, pens link to the right page", () => {
  const page = read("app/team/page.tsx"), pens = read("components/team-pen-access.tsx"), css = read("app/team/team.css");
  assert.ok(page.includes('"Signs in through Oriya"'), "never shows the placeholder address");
  assert.ok(!page.includes("toLocaleDateString") && page.includes("formatDate(member.createdAt)"));
  assert.ok(page.includes("{!fromInvite && result}") && page.includes("{fromInvite && result}"));
  assert.doesNotMatch(page + pens, /hero-kicker|style=\{\{/);
  assert.doesNotMatch(css, /text-overflow: ellipsis|text-transform: uppercase/);
  // A failed load must not read as "no pens".
  assert.ok(pens.includes("setFailed(true)") && pens.includes('href="/housing"'));
});

test("Settings: results show beside their form, units sit by the box, sensors stack on a phone", () => {
  const page = read("app/settings/page.tsx"), layout = read("components/sensor-layout.tsx"), feed = read("components/feed-settings.tsx");
  for (const at of ["weather_location_name", "default_feed_bag_price", "default_bag_kg"]) assert.ok(page.includes(`{result("${at}")}`), at);
  assert.ok(page.includes("nav.scrollLeft +="), "the open section's link is brought into view on a phone");
  assert.doesNotMatch(page, /user\.role\.toLowerCase|className="quick"/);
  assert.doesNotMatch(page + feed, /size kg<|holds kg|\(days\)</);
  // Nothing was lost in the move: houses and pens, the plan, exports and the offline page are still one press away.
  for (const href of ["/housing", "/settings/plan", "/reports", "/offline.html", "/farm-setup", "/design-system"]) assert.ok(page.includes(`href="${href}"`), href);
  for (const cell of layout.match(/<td [^>]*>/g)) assert.match(cell, /role="cell" data-label="/);
  assert.equal(layout.match(/<td [^>]*>/g).length, 5);
  for (const name of ["feed-settings", "dashboard-settings", "dashboard-camera-picker", "sensor-accounts", "sensor-layout", "thermometer-import"]) {
    const text = read(`components/${name}.tsx`);
    assert.doesNotMatch(text, /hero-kicker|toLocaleString\(\)\}<\/strong>/, name);
    assert.match(text, /<h2>/, `${name} has a section heading`);
  }
  assert.equal(read("app/settings/plan/page.tsx").includes("Back to settings"), false, "one way back, in the breadcrumb");
});

test("Guide & help: buttons name their page, and the words match the screens they describe", async () => {
  const { HELP_TOPICS, pageName } = await import("../lib/help-topics.mjs");
  const { SETUP_STEPS } = await import("../lib/setup-guide-rules.mjs");
  const { SETTINGS_SECTIONS } = await import("../lib/settings-workspace.mjs");
  const page = read("app/guide/page.tsx");
  assert.doesNotMatch(page, />Open<\/Link>/);
  const places = [...HELP_TOPICS, ...SETUP_STEPS].map((x) => x.where);
  for (const where of places) assert.notEqual(pageName(where), "page", `${where} is not in the menu`);
  for (const where of places.filter((w) => w.startsWith("/settings"))) assert.ok(SETTINGS_SECTIONS.some(([key]) => where === "/settings#" + key), where);
  const words = JSON.stringify([HELP_TOPICS, SETUP_STEPS]);
  // Names the app no longer uses (or never had).
  assert.doesNotMatch(words, /Worker role|Open Housing|Settings, Feed\b|Settings, Oriya/);
  // Labels the answers quote must still be on the screen.
  assert.ok(read("components/daily-flock-check-form.tsx").includes("Left in the feeders"));
  assert.ok(read("app/operations/page.tsx").includes('["records","Flock records"]') && read("components/recent-records.tsx").includes("Cancel record"));
  assert.ok(read("components/feed-settings.tsx").includes("Feed catalogue") && read("components/feed-settings.tsx").includes("Your feed measures"));
});

test("Daily round (slice 24): plain words, units beside boxes, results beside each form, and nothing assumed as checked", () => {
  const page = read("app/operations/page.tsx"), check = read("components/daily-flock-check-form.tsx");
  const all = ["app/operations/page.tsx", ...["daily-flock-check-form", "slaughter-form", "processing-pack", "manure-panel", "food-safety-checklist", "broiler-operations", "recent-records", "feed-used", "flock-numbers", "water-points"].map((f) => `components/${f}.tsx`)];
  assert.match(page, /<h1>Daily round<\/h1>/, "the page is called what the menu calls it");
  for (const f of all) {
    const src = read(f);
    assert.doesNotMatch(src, /<option>[A-Z_]{3,}<\/option>/, f + ": no stored codes shown");
    assert.doesNotMatch(src, /className="badge"/, f + ": no capital badges");
    assert.doesNotMatch(src, /<label>[^<{]*(?: kg| litres| °C| ppm| BBD| km| hours)(?: \([^<]*\))?<input/, f + ": the unit sits beside the box");
  }
  // The values sent to the server are the ones it has always accepted.
  for (const v of ["SAMPLE", "INDIVIDUAL", "BATCH_AVERAGE"]) assert.ok(page.includes(`value="${v}"`), v);
  for (const v of ["CHICK_DELIVERY", "LIVE_BIRD_TO_PROCESSOR", "LIVE_BIRD_MARKET", "PROCESSED_MEAT", "EGG_DELIVERY", "OTHER"]) assert.ok(page.includes(`["${v}",`), v);
  for (const v of ["DRY", "ACCEPTABLE", "WET", "VERY_WET"]) assert.ok(check.includes(`value="${v}"`), v);
  for (const v of ["STORED", "COMPOSTED", "SOLD", "FIELD_APPLIED", "DISPOSED"]) assert.ok(read("components/manure-panel.tsx").includes(`value="${v}"`), v);
  // A welfare or cleaning check is answered by the person, never filled in as done.
  for (const name of ["welfare", "sanitation"]) assert.match(page, new RegExp(`<select name="${name}" required defaultValue=""><option value="">Choose`));
  assert.match(page, /waterAvailable:f\.get\("waterAvailable"\)\?f\.get\("waterAvailable"\)==="yes":null/, "water not answered is saved as not recorded");
  // The result and the same-day choice show beside Save, not at the top of a long form.
  assert.ok(check.indexOf("{message}") > check.indexOf("<legend>Notes</legend>") && check.indexOf("{conflict &&") > check.indexOf("<legend>Notes</legend>"));
  assert.match(read("components/save-note.tsx"), /role=\{note\.error \? "alert" : "status"\}/);
  // Today is the farm's day, not the day in London (after 8 pm in Barbados they differ).
  assert.match(read("components/manure-panel.tsx"), /date:calendarDateInTimeZone\(new Date\(\)\)/);
  assert.match(read("components/slaughter-form.tsx"), /default_slaughter_cost/, "the cost set in Settings fills the slaughter form");
});
