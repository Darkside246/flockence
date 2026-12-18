/* Flockence prototype. Synthetic data only, held in memory; nothing is sent anywhere and a reload resets it.
   Every control here does something: forms validate, change the synthetic records and offer Undo. */
"use strict";

/* ------------------------------------------------------------------ helpers */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n, d = 0) => Number(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const money = (n) => (n < 0 ? "−$" : "$") + fmt(Math.abs(n), 2);
const icon = (id, size = 16) => `<svg width="${size}" height="${size}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const TODAY = "2026-12-18";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dlabel = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${d} ${MONTHS[m - 1]}${y !== 2026 ? " " + y : ""}`; };
const addDays = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const daysBetween = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 864e5);

/* ------------------------------------------------------------------ synthetic data */
function seed() {
  return {
    farmId: "alchemy",
    density: "comfortable",
    read: [],
    farms: {
      alchemy: {
        name: "Alchemy Farms", parish: "Saint Philip", country: "Barbados", units: "Kilograms, litres",
        houses: [
          { id: "H1", name: "House 1", capacity: 2200, sensor: { temp: 29.4, rh: 74, age: 2 } },
          { id: "H2", name: "House 2", capacity: 1600, sensor: { temp: 31.8, rh: 81, age: 1 } },
          { id: "H3", name: "House 3", capacity: 1400, sensor: { temp: null, rh: null, age: 190 } },
          { id: "H4", name: "House 4", capacity: 2200, sensor: { temp: 28.6, rh: 70, age: 4 } },
        ],
        flocks: [
          { id: "BR-0024", type: "Broiler", house: "H1", breed: "Cobb 500", placed: "2026-11-15", cycle: 42, started: 2100, pop: 2064, supplier: "Caribbean Hatchery", chickPrice: 1.85,
            feedItem: "grower", usualBags: 14, usualDeaths: 1, deaths7: [1, 2, 0, 1, 1, 2, 1], feedCost: 4130, weighings: [[7, .19], [14, .51], [21, .98], [28, 1.58], [33, 2.06]] },
          { id: "BR-0025", type: "Broiler", house: "H2", breed: "Ross 308", placed: "2026-12-06", cycle: 42, started: 1534, pop: 1486, supplier: "Caribbean Hatchery", chickPrice: 1.85,
            feedItem: "starter", usualBags: 4, usualDeaths: 4, deaths7: [3, 4, 5, 6, 9, 11, 14], feedCost: 885, weighings: [[7, .17], [12, .38]] },
          { id: "LY-0003", type: "Layer", house: "H3", breed: "Hy-Line Brown", placed: "2026-09-18", weekPlaced: 18, started: 1300, pop: 1262, supplier: "Island Pullets", chickPrice: 14.5,
            feedItem: "layer", usualBags: 6, usualDeaths: 0, deaths7: [0, 1, 0, 0, 0, 1, 0], feedCost: 15288, eggsToday: 1148, eggsYesterday: 1162, layRate: [94, 94, 93, 93, 92, 92, 91, 91] },
        ],
        closed: [
          { id: "BR-0021", type: "Broiler", closed: "2026-09-29", birds: 2046, mortality: 2.4, fcr: 1.66, costKg: 4.12, days: 42 },
          { id: "BR-0022", type: "Broiler", closed: "2026-10-27", birds: 2058, mortality: 2.0, fcr: 1.61, costKg: 4.05, days: 41 },
          { id: "BR-0023", type: "Broiler", closed: "2026-11-24", birds: 2061, mortality: 1.9, fcr: 1.60, costKg: 4.01, days: 42 },
        ],
        items: [
          { id: "starter", group: "Feed", name: "Broiler starter", unit: "bag 25 kg", qty: 41, cost: 31.0, perDay: 4, supplier: "Pinnacle Feeds", lastQty: 20 },
          { id: "grower", group: "Feed", name: "Broiler grower", unit: "bag 25 kg", qty: 76, cost: 29.5, perDay: 14, supplier: "Pinnacle Feeds", lastQty: 120 },
          { id: "layer", group: "Feed", name: "Layer mash", unit: "bag 25 kg", qty: 64, cost: 28.0, perDay: 6, supplier: "Island Agri Supplies", lastQty: 60 },
          { id: "litter", group: "Supplies", name: "Wood shavings", unit: "bale", qty: 30, cost: 9.0, perDay: null, supplier: "Island Agri Supplies", lastQty: 40 },
          { id: "disinfectant", group: "Supplies", name: "Disinfectant", unit: "5 L can", qty: 4, cost: 42.0, perDay: null, supplier: "Island Agri Supplies", lastQty: 4 },
          { id: "eggs", group: "Produce", name: "Eggs, graded", unit: "tray of 30", qty: 214, cost: null, perDay: null },
        ],
        suppliers: ["Pinnacle Feeds", "Island Agri Supplies", "Caribbean Hatchery", "Island Pullets"],
        customers: [
          { name: "Bay Street Grill", product: "birds", price: 9.8 },
          { name: "Oistins Mini Mart", product: "eggs", price: 14.0 },
          { name: "Holetown Supermarket", product: "eggs", price: 13.5 },
          { name: "Walk-in sales", product: "eggs", price: 15.0 },
        ],
        lots: [],
        sales: [
          { id: "S-1041", date: "2026-12-17", customer: "Walk-in sales", product: "Eggs", qty: 12, unit: "trays", amount: 180, status: "Paid" },
          { id: "S-1040", date: "2026-12-15", customer: "Oistins Mini Mart", product: "Eggs", qty: 40, unit: "trays", amount: 560, status: "Due" },
          { id: "S-1037", date: "2026-12-09", customer: "Holetown Supermarket", product: "Eggs", qty: 60, unit: "trays", amount: 810, status: "Overdue" },
          { id: "S-1033", date: "2026-12-02", customer: "Bay Street Grill", product: "Whole birds", qty: 820, unit: "birds", amount: 19284, status: "Paid", flock: "BR-0023" },
        ],
        expenses: [
          { date: "2026-12-15", category: "Feed", text: "Broiler grower × 120, Pinnacle Feeds", amount: 3540, flock: null },
          { date: "2026-12-06", category: "Chicks", text: "1,534 day-old chicks, Caribbean Hatchery", amount: 2837.9, flock: "BR-0025" },
          { date: "2026-12-05", category: "Feed", text: "Broiler starter × 20, Pinnacle Feeds", amount: 620, flock: null },
          { date: "2026-12-03", category: "Electricity", text: "Light and Power, November", amount: 612, flock: null },
          { date: "2026-12-01", category: "Labour", text: "Wages, last week of November", amount: 1450, flock: null },
          { date: "2026-12-01", category: "Feed", text: "Layer mash × 30, Island Agri Supplies", amount: 840, flock: null },
        ],
        records: [
          { date: "2026-12-17", flock: "BR-0025", deaths: 14, bags: 4, water: 210, eggs: null },
          { date: "2026-12-17", flock: "BR-0024", deaths: 1, bags: 14, water: 590, eggs: null },
          { date: "2026-12-17", flock: "LY-0003", deaths: 0, bags: 6, water: 312, eggs: 1162 },
          { date: "2026-12-16", flock: "BR-0025", deaths: 11, bags: 4, water: 205, eggs: null },
          { date: "2026-12-16", flock: "BR-0024", deaths: 2, bags: 13, water: 584, eggs: null },
          { date: "2026-12-16", flock: "LY-0003", deaths: 1, bags: 6, water: 309, eggs: 1171 },
        ],
        moves: [
          { date: "2026-12-18", item: "grower", change: -14, note: "Used, BR-0024" },
          { date: "2026-12-17", item: "starter", change: -4, note: "Used, BR-0025" },
          { date: "2026-12-15", item: "grower", change: 120, note: "Bought, Pinnacle Feeds" },
        ],
        observations: [
          { date: "2026-12-17", flock: "BR-0025", count: 14, signs: ["Panting", "Wet litter"], notes: "Losses near the drinkers at the hot end." },
          { date: "2026-12-16", flock: "BR-0025", count: 11, signs: ["Panting"], notes: "" },
        ],
        tasks: [
          { id: "t1", time: "06:30", text: "Morning check", flock: "BR-0024", kind: "daily", done: true },
          { id: "t2", time: "07:00", text: "Collect eggs", flock: "LY-0003", kind: "daily", done: true },
          { id: "t3", time: "07:30", text: "Morning check", flock: "BR-0025", kind: "daily", done: false, sub: "Count deaths and note what you see" },
          { id: "t4", time: "08:00", text: "Record feed used", flock: "BR-0025", kind: "feed", done: false },
          { id: "t5", time: "14:00", text: "Grade and pack eggs", flock: "LY-0003", kind: null, done: false },
          { id: "t6", time: "Sun", text: "Vaccination due", flock: "BR-0025", kind: null, done: false, sub: "As scheduled by your vet" },
        ],
        activity: [
          { time: "07:30", text: "Feed used · BR-0024 · 14 bags grower", who: "Farm hand" },
          { time: "07:12", text: "Eggs collected · LY-0003 · 1,148 (14 cracked)", who: "Farm hand" },
          { time: "06:41", text: "Morning check · BR-0024 · 1 death", who: "Supervisor" },
          { time: "Yesterday", text: "Morning check · BR-0025 · 14 deaths", who: "Supervisor" },
          { time: "Yesterday", text: "Sale · Walk-in sales · 12 trays · $180.00", who: "Owner" },
        ],
        team: [
          { name: "K. Alleyne", email: "owner@alchemy.example", role: "Owner", houses: "All", status: "Active" },
          { name: "D. Greaves", email: "dgreaves@alchemy.example", role: "Supervisor", houses: "All", status: "Active" },
          { name: "R. Best", email: "rbest@alchemy.example", role: "Farm hand", houses: "House 1, 2", status: "Active" },
        ],
        integrations: [
          { id: "sensors", name: "House sensors", detail: "Temperature and humidity, 4 houses", on: true },
          { id: "weather", name: "Weather forecast", detail: "Parish forecast for heat alerts", on: true },
          { id: "cameras", name: "Cameras", detail: "Farm Vision photo checks", on: false },
          { id: "accounting", name: "Accounting export", detail: "Monthly CSV for your accountant", on: false },
        ],
      },
      hillside: {
        name: "Hillside Layers", parish: "Saint George", country: "Barbados", units: "Kilograms, litres",
        houses: [{ id: "HA", name: "House A", capacity: 800, sensor: { temp: 27.9, rh: 72, age: 3 } }, { id: "HB", name: "House B", capacity: 800, sensor: { temp: null, rh: null, age: 2000 } }],
        flocks: [
          { id: "LY-0011", type: "Layer", house: "HA", breed: "ISA Brown", placed: "2026-03-02", weekPlaced: 18, started: 660, pop: 641, supplier: "Island Pullets", chickPrice: 14.5,
            feedItem: "layer", usualBags: 3, usualDeaths: 0, deaths7: [0, 0, 1, 0, 0, 0, 0], feedCost: 9120, eggsToday: 552, eggsYesterday: 560, layRate: [89, 89, 88, 88, 87, 87, 86, 86] },
        ],
        closed: [],
        items: [
          { id: "layer", group: "Feed", name: "Layer mash", unit: "bag 25 kg", qty: 31, cost: 28.0, perDay: 3, supplier: "Island Agri Supplies", lastQty: 30 },
          { id: "eggs", group: "Produce", name: "Eggs, graded", unit: "tray of 30", qty: 96, cost: null, perDay: null },
        ],
        suppliers: ["Island Agri Supplies", "Island Pullets"],
        customers: [{ name: "St George Grocery", product: "eggs", price: 13.8 }],
        lots: [],
        sales: [{ id: "S-0210", date: "2026-12-14", customer: "St George Grocery", product: "Eggs", qty: 30, unit: "trays", amount: 414, status: "Paid" }],
        expenses: [{ date: "2026-12-04", category: "Feed", text: "Layer mash × 30, Island Agri Supplies", amount: 840, flock: null }],
        records: [{ date: "2026-12-17", flock: "LY-0011", deaths: 0, bags: 3, water: 160, eggs: 560 }],
        moves: [], observations: [],
        tasks: [{ id: "h1", time: "07:00", text: "Collect eggs", flock: "LY-0011", kind: "daily", done: false }],
        activity: [{ time: "Yesterday", text: "Eggs collected · LY-0011 · 560", who: "Owner" }],
        team: [{ name: "K. Alleyne", email: "owner@alchemy.example", role: "Owner", houses: "All", status: "Active" }],
        integrations: [{ id: "sensors", name: "House sensors", detail: "2 houses", on: true }],
      },
    },
  };
}
let state = seed();
const F = () => state.farms[state.farmId];
const flockById = (id) => F().flocks.find((f) => f.id === id);
const itemById = (id) => F().items.find((i) => i.id === id);
const houseName = (id) => F().houses.find((h) => h.id === id)?.name ?? id;

/* ------------------------------------------------------------------ derived values */
const age = (f) => daysBetween(f.placed, TODAY) + (f.type === "Layer" ? f.weekPlaced * 7 : 0);
const ageLabel = (f) => f.type === "Layer" ? `week ${Math.floor(age(f) / 7)}` : `day ${age(f)} of ${f.cycle}`;
const STAGES = { Broiler: ["Placement", "Brooding", "Growing", "Finishing", "Harvest"], Layer: ["Rearing", "Pre-lay", "Laying", "End of lay"] };
function stageIdx(f) {
  if (f.type === "Layer") { const w = age(f) / 7; return w < 16 ? 0 : w < 19 ? 1 : w < 80 ? 2 : 3; }
  const d = age(f); if (F().lots.some((l) => l.flock === f.id && l.status === "Planned")) return 4;
  return d < 1 ? 0 : d < 14 ? 1 : d < 28 ? 2 : 3;
}
const stage = (f) => STAGES[f.type][stageIdx(f)];
const mortality = (f) => (f.started - f.pop) / f.started * 100;
const lastDeaths = (f) => f.deaths7[f.deaths7.length - 1];
function status(f) {
  if (lastDeaths(f) >= Math.max(3, f.usualDeaths * 2.5)) return ["danger", "High mortality"];
  if (f.type === "Layer" && f.layRate.at(-1) < 85) return ["warning", "Laying below target"];
  return ["success", "Normal"];
}
const daysLeft = (item) => item.perDay ? Math.floor(item.qty / item.perDay) : null;
function alerts() {
  const out = [];
  for (const f of F().flocks) {
    if (status(f)[0] === "danger") out.push({ id: "mort-" + f.id, sev: "danger", title: `${f.id}: ${lastDeaths(f)} deaths yesterday`, detail: `About ${f.usualDeaths} a day is usual for this flock. Rising for 5 days.`, label: "Open flock", go: "#/animals/" + f.id });
  }
  for (const i of F().items) {
    const d = daysLeft(i);
    if (d !== null && d < 7) out.push({ id: "feed-" + i.id + "-" + i.qty, sev: "warning", title: `${i.name} lasts about ${d} day${d === 1 ? "" : "s"}`, detail: `${i.qty} bags left at ${i.perDay} a day.`, label: "Record purchase", open: ["purchase", { item: i.id }] });
  }
  for (const h of F().houses) if (h.sensor.age > 60) out.push({ id: "sensor-" + h.id, sev: "info", title: `${h.name} sensor has not reported`, detail: `Last reading ${Math.round(h.sensor.age / 60)} hours ago. Its values are hidden until it reports.`, label: "View houses", go: "#/operations" });
  return out;
}
const unread = () => alerts().filter((a) => !state.read.includes(a.id));
const monthSales = () => F().sales.filter((s) => s.date.startsWith("2026-12"));
const monthExpenses = () => F().expenses.filter((e) => e.date.startsWith("2026-12"));

/* ------------------------------------------------------------------ change with undo */
let undoSnap = null;
function commit(message, change) {
  const snap = JSON.stringify(state);
  change(F());
  undoSnap = snap;
  render();
  toast(message, true);
}
function toast(text, undo = false) {
  $("#toast-text").textContent = text;
  $("#toast-undo").hidden = !undo;
  $("#toast").classList.add("open");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => $("#toast").classList.remove("open"), 5000);
}
$("#toast-undo").addEventListener("click", () => {
  if (!undoSnap) return;
  state = JSON.parse(undoSnap); undoSnap = null;
  $("#toast").classList.remove("open"); render(); toast("Change undone.");
});

/* ------------------------------------------------------------------ navigation */
const NAV = [
  ["Workspace", [["today", "Today", "today"], ["animals", "My animals", "animals"], ["operations", "Operations", "ops"], ["health", "Health", "health"], ["inventory", "Inventory", "stock"], ["sales", "Sales", "sales"], ["finances", "Finances", "money"], ["insights", "Insights", "insights"]]],
  ["Management", [["facilities", "Facilities", "house"], ["team", "Team", "team"], ["integrations", "Integrations", "plug"], ["settings", "Settings", "settings"]]],
];
function route() { const [, page = "today", id] = location.hash.replace(/^#/, "").split("/"); return { page: page || "today", id }; }
function renderNav(active) {
  const count = unread().filter((a) => a.sev === "danger").length;
  $("#sidebar").innerHTML = NAV.map(([label, items]) => `<div class="nav-section-label">${label}</div>` + items.map(([id, text, ic]) =>
    `<a class="nav-item" href="#/${id}" ${active === id ? 'aria-current="page"' : ""}>${icon(ic, 18)}<span>${text}</span>${id === "today" && count ? `<span class="count" aria-label="${count} urgent">${count}</span>` : ""}</a>`).join("")).join("")
    + `<div class="sidebar-foot"><button type="button" class="nav-item" data-open="help">${icon("help", 18)}<span>Help and support</span></button></div>`;
  for (const el of $$(".bottom-nav [data-tab]")) {
    const on = el.dataset.tab === active || (el.dataset.tab === "more" && !["today", "animals"].includes(active));
    on ? el.setAttribute("aria-current", "page") : el.removeAttribute("aria-current");
  }
  $("#farm-name").textContent = F().name;
  $("#farm-switch").setAttribute("aria-label", `Farm: ${F().name}. Switch farm`);
  $("#alert-dot").hidden = unread().length === 0;
  document.documentElement.dataset.density = state.density;
}

/* ------------------------------------------------------------------ small builders */
const statusTag = ([kind, text]) => `<span class="status status-${kind}">${text}</span>`;
const rowMenu = (kind, id) => `<button class="button button-icon button-sm" type="button" data-row-menu="${kind}" data-id="${esc(id)}" aria-label="More actions for ${esc(id)}" aria-haspopup="menu">${icon("more", 16)}</button>`;
const panel = (title, body, { meta = "", action = "", flush = true } = {}) =>
  `<section class="panel"><div class="panel-header"><h2>${title}</h2>${meta || action ? `<div class="page-actions">${meta ? `<span class="meta">${meta}</span>` : ""}${action}</div>` : ""}</div>${flush ? body : `<div class="panel-body">${body}</div>`}</section>`;
const table = (head, rows, foot = "") => `<div class="table-wrapper"><table class="data-table"><thead><tr>${head.map((h) => {
  const [text, cls = ""] = Array.isArray(h) ? h : [h]; return `<th class="${cls}">${text}</th>`; }).join("")}</tr></thead><tbody>${rows.join("") || `<tr><td colspan="${head.length}"><div class="empty"><strong>Nothing here yet</strong></div></td></tr>`}</tbody>${foot}</table></div>`;
const pageHeader = (title, sub, actions = "", crumb = "") => `<div class="page-header"><div>${crumb ? `<div class="breadcrumb">${crumb}</div>` : ""}<h1>${title}</h1>${sub ? `<p class="sub">${sub}</p>` : ""}</div>${actions ? `<div class="page-actions">${actions}</div>` : ""}</div>`;
const btn = (label, attrs, kind = "secondary", ic = "") => `<button type="button" class="button button-${kind}" ${attrs}>${ic ? icon(ic) : ""}${label}</button>`;
const metric = (label, value, foot = "", cls = "") => `<div class="metric"><div class="metric-label">${label}</div><div class="metric-value">${value}</div>${foot ? `<div class="metric-foot ${cls}">${foot}</div>` : ""}</div>`;

/* ------------------------------------------------------------------ charts */
function lineChart({ series, xMax, yMax, yStep, yFmt = (v) => v, xTicks, label }) {
  const W = 640, H = 230, L = 44, R = 28, T = 12, B = 28;
  const x = (v) => L + (v / xMax) * (W - L - R), y = (v) => T + (1 - v / yMax) * (H - T - B);
  let g = "";
  for (let v = 0; v <= yMax + 1e-9; v += yStep) g += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="axis" x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${yFmt(v)}</text>`;
  for (const t of xTicks) g += `<text class="axis" x="${x(t[0])}" y="${H - 8}" text-anchor="middle">${t[1]}</text>`;
  const paths = series.map((s) => `<path d="${s.pts.map((p, i) => (i ? "L" : "M") + x(p[0]).toFixed(1) + " " + y(p[1]).toFixed(1)).join(" ")}" fill="none" stroke="${s.color}" stroke-width="${s.dash ? 1.5 : 2}" ${s.dash ? 'stroke-dasharray="4 4"' : ""}/>`
    + (s.dots ? s.pts.map((p) => `<circle cx="${x(p[0])}" cy="${y(p[1])}" r="3" fill="${s.color}"/>`).join("") : "")).join("");
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${g}${paths}</svg>`;
}
const GUIDE = [[0, .04], [7, .19], [14, .49], [21, .95], [28, 1.52], [35, 2.12], [42, 2.7]];

/* ------------------------------------------------------------------ pages */
const PAGES = {};

PAGES.today = () => {
  const fl = F().flocks, live = fl.reduce((n, f) => n + f.pop, 0);
  const feedBags = F().items.filter((i) => i.group === "Feed").reduce((n, i) => n + i.qty, 0);
  const shortest = F().items.filter((i) => i.group === "Feed" && i.perDay).sort((a, b) => daysLeft(a) - daysLeft(b))[0];
  const eggs = fl.filter((f) => f.type === "Layer").reduce((n, f) => n + f.eggsToday, 0);
  const deaths = fl.reduce((n, f) => n + f.deaths7.reduce((a, b) => a + b, 0), 0);
  const tasks = F().tasks, done = tasks.filter((t) => t.done).length, al = alerts();
  return `<div class="page">
    ${pageHeader("Today", "Friday, 18 December 2026 · " + esc(F().name))}
    <section class="panel"><div class="metrics">
      ${metric("Live birds", fmt(live), `${fl.length} active flock${fl.length === 1 ? "" : "s"}`)}
      ${metric("Deaths, last 7 days", fmt(deaths), deaths > 30 ? "Above usual" : "Within usual range", deaths > 30 ? "up" : "")}
      ${metric("Feed stock", fmt(feedBags) + "<small>bags</small>", shortest ? `${shortest.name} lasts ${daysLeft(shortest)} days` : "")}
      ${metric("Eggs today", eggs ? fmt(eggs) : "—", eggs ? "Collected this morning" : "No laying flocks")}
    </div></section>
    <div class="layout-2">
      ${panel("Today's work", `<ul class="list">${tasks.map((t) => `<li class="list-item ${t.done ? "done" : ""}">
          <time>${t.time}</time><label class="tick"><input type="checkbox" ${t.done ? "checked" : ""} data-task="${t.id}" aria-label="Done: ${esc(t.text)} ${t.flock}"></label>
          <div class="grow"><div class="title">${esc(t.text)} · ${t.flock}</div>${t.sub && !t.done ? `<div class="sub">${esc(t.sub)}</div>` : ""}</div>
          ${t.kind && !t.done ? btn(t.kind === "daily" ? "Record" : "Record feed", `data-open="${t.kind}" data-flock="${t.flock}" data-task-id="${t.id}"`, "secondary button-sm") : ""}</li>`).join("")}</ul>`, { meta: `${done} of ${tasks.length} done` })}
      ${panel("Needs attention", al.length ? `<ul class="list">${al.map(alertItem).join("")}</ul>` : `<div class="empty"><strong>Nothing needs attention</strong>Alerts appear here when something is unusual.</div>`, { meta: al.length ? String(al.length) : "" })}
    </div>
    ${panel("Active production cycles", flockTable(fl), { action: `<a class="button button-ghost button-sm" href="#/animals">All animals</a>` })}
    ${panel("Recent activity", `<ul class="list">${F().activity.slice(0, 6).map((a) => `<li class="list-item"><time>${a.time === "Yesterday" ? "Yest." : a.time}</time><div class="grow"><div class="title">${esc(a.text)}</div><div class="sub">${a.who}</div></div></li>`).join("")}</ul>`)}
  </div>`;
};
function alertItem(a) {
  return `<li class="list-item"><span class="sev ${a.sev}" aria-hidden="true"></span><div class="grow"><div class="title">${esc(a.title)}</div><div class="sub">${esc(a.detail)}</div></div>
    ${a.go ? `<a class="button button-secondary button-sm" href="${a.go}">${a.label}</a>` : btn(a.label, `data-open="${a.open[0]}" data-item="${a.open[1].item}"`, "secondary button-sm")}</li>`;
}
function flockTable(list) {
  return table(["Flock", "Type", ["House", "hide-sm"], ["Age", "hide-sm"], ["Population", "n"], ["Mortality", "n hide-sm"], "Stage", "Status", ["<span class='sr-only'>Actions</span>", "actions-cell"]],
    list.map((f) => `<tr><td><a class="row-link" href="#/animals/${f.id}">${f.id}</a></td><td>${f.type}</td><td class="hide-sm">${houseName(f.house)}</td><td class="hide-sm muted">${ageLabel(f)}</td>
      <td class="n">${fmt(f.pop)}</td><td class="n hide-sm">${fmt(mortality(f), 1)}%</td><td>${stage(f)}</td><td>${statusTag(status(f))}</td><td class="actions-cell">${rowMenu("flock", f.id)}</td></tr>`));
}

let animalsTab = "active";
PAGES.animals = (id) => {
  if (id) return flockPage(id);
  const closed = F().closed;
  return `<div class="page">
    ${pageHeader("My animals", `${F().flocks.length} active flocks · ${fmt(F().flocks.reduce((n, f) => n + f.pop, 0))} birds`, btn("Start new flock", 'data-open="newFlock"', "primary", "plus"))}
    <div class="tabs" role="tablist"><button role="tab" aria-selected="${animalsTab === "active"}" data-tab-set="animals:active">Active (${F().flocks.length})</button><button role="tab" aria-selected="${animalsTab === "closed"}" data-tab-set="animals:closed">Closed (${closed.length})</button></div>
    <section class="panel">${animalsTab === "active" ? flockTable(F().flocks) : table(["Flock", "Type", "Closed", ["Birds out", "n"], ["Mortality", "n"], ["Feed conversion", "n"], ["Cost per kg", "n"]],
      closed.map((c) => `<tr><td>${c.id}</td><td>${c.type}</td><td class="muted">${dlabel(c.closed)}</td><td class="n">${fmt(c.birds)}</td><td class="n">${fmt(c.mortality, 1)}%</td><td class="n">${c.fcr ? fmt(c.fcr, 2) : "—"}</td><td class="n">${c.costKg ? money(c.costKg) : "—"}</td></tr>`))}</section>
  </div>`;
};

let flockTab = "overview";
function flockPage(id) {
  const f = flockById(id);
  if (!f) return `<div class="page">${pageHeader("Flock not found", "", "", `<a href="#/animals">My animals</a>`)}<section class="panel"><div class="empty"><strong>${esc(id)} is not an active flock on ${esc(F().name)}</strong><a href="#/animals">Back to My animals</a></div></section></div>`;
  const layer = f.type === "Layer", si = stageIdx(f), lot = F().lots.find((l) => l.flock === f.id && l.status === "Planned");
  const lastW = f.weighings?.at(-1);
  const recs = F().records.filter((r) => r.flock === f.id), obs = F().observations.filter((o) => o.flock === f.id);
  const metrics = layer
    ? metric("Hens", fmt(f.pop), `${fmt(f.started - f.pop)} lost since placement`) + metric("Laying rate", f.layRate.at(-1) + "%", "this week") + metric("Eggs today", fmt(f.eggsToday), `yesterday ${fmt(f.eggsYesterday)}`) + metric("Feed per hen", fmt(f.usualBags * 25000 / f.pop, 0) + "<small>g/day</small>", "last 7 days")
    : metric("Birds", fmt(f.pop), `${fmt(f.started - f.pop)} lost · ${fmt(mortality(f), 1)}%`, mortality(f) > 3 ? "up" : "") + metric("Average weight", fmt(lastW[1], 2) + "<small>kg</small>", `weighed day ${lastW[0]}`) + metric("Feed cost so far", money(f.feedCost), "allocated from stock used") + metric("Harvest", lot ? dlabel(lot.date) : dlabel(addDays(f.placed, f.cycle)), lot ? `${fmt(lot.birds)} birds planned` : "estimate, from cycle length");
  const tabs = ["overview", "records", "health"].map((t) => `<button role="tab" aria-selected="${flockTab === t}" data-tab-set="flock:${t}">${{ overview: "Overview", records: "Daily records", health: "Health" }[t]}</button>`).join("");
  let body = "";
  if (flockTab === "overview") {
    const chart = layer
      ? lineChart({ label: "Laying rate over the last 8 weeks", series: [{ pts: f.layRate.map((v, i) => [i, v - 80]), color: "var(--chart-1)", dots: true }], xMax: 7, yMax: 20, yStep: 5, yFmt: (v) => v + 80 + "%", xTicks: f.layRate.map((_, i) => [i, "W" + (Math.floor(age(f) / 7) - 7 + i)]) })
      : lineChart({ label: "Average weight compared with the target curve", series: [{ pts: GUIDE, color: "var(--chart-2)", dash: true }, { pts: f.weighings, color: "var(--chart-1)", dots: true }], xMax: 42, yMax: 3, yStep: .5, yFmt: (v) => v.toFixed(1), xTicks: [0, 7, 14, 21, 28, 35, 42].map((d) => [d, "Day " + d]) });
    body = `<div class="layout-split">
      ${panel(layer ? "Laying rate" : "Weight against target", `<div class="panel-body">${chart}<div class="legend" style="margin-top:8px">${layer ? `<span><i style="background:var(--chart-1)"></i>Laying rate, measured</span>` : `<span><i style="background:var(--chart-1)"></i>Average weight, weighed</span><span><i style="background:var(--chart-2)"></i>Target curve (sample values)</span>`}</div></div>`)}
      ${panel("Details", `<div class="panel-body"><dl class="kv">
        <dt>House</dt><dd>${houseName(f.house)}</dd><dt>Breed</dt><dd>${f.breed}</dd><dt>Placed</dt><dd>${dlabel(f.placed)}${layer ? ` at week ${f.weekPlaced}` : ""}</dd>
        <dt>Started with</dt><dd>${fmt(f.started)} ${layer ? "pullets" : "chicks"}</dd><dt>Supplier</dt><dd>${f.supplier}</dd><dt>${layer ? "Pullet" : "Chick"} cost</dt><dd>${money(f.started * f.chickPrice)}</dd>
        <dt>Feed in use</dt><dd>${itemById(f.feedItem)?.name ?? "—"}</dd>${lot ? `<dt>Harvest lot</dt><dd>${lot.id} · ${fmt(lot.birds)} birds · ${dlabel(lot.date)}</dd>` : ""}</dl></div>`)}
    </div>`;
  } else if (flockTab === "records") {
    body = `<section class="panel">${table(["Date", ["Deaths", "n"], ["Feed (bags)", "n"], ["Water (L)", "n"], ...(layer ? [["Eggs", "n"]] : [])], recs.map((r) => `<tr><td>${dlabel(r.date)}</td><td class="n">${r.deaths}</td><td class="n">${r.bags}</td><td class="n">${r.water ?? "<span class='muted'>Not recorded</span>"}</td>${layer ? `<td class="n">${r.eggs !== null ? fmt(r.eggs) : "<span class='muted'>Not recorded</span>"}</td>` : ""}</tr>`))}</section>`;
  } else {
    body = `${panel("Health observations", table(["Date", ["Birds", "n"], "What was seen", "Notes"], obs.map((o) => `<tr><td>${dlabel(o.date)}</td><td class="n">${o.count}</td><td>${o.signs.join(", ") || "<span class='muted'>None noted</span>"}</td><td class="muted">${esc(o.notes) || "—"}</td></tr>`)), { action: btn("Record observation", `data-open="mortality" data-flock="${f.id}"`, "secondary button-sm") })}
      <p class="note">Flockence keeps what you saw. It does not diagnose illness or suggest treatment. Treatments are recorded only as your vet prescribes them.</p>`;
  }
  return `<div class="page">
    ${pageHeader(`${f.id} <span style="color:var(--text-secondary);font-weight:500">· ${f.type === "Layer" ? "Layers" : "Broilers"}</span>`, `${houseName(f.house)} · ${f.breed} · ${ageLabel(f)}`,
      `${layer ? "" : lot ? btn("Record sale", `data-open="sale" data-lot="${lot.id}"`, "secondary") : btn("Prepare harvest", `data-open="harvest" data-flock="${f.id}"`, "secondary", "scale")}${btn("Daily record", `data-open="daily" data-flock="${f.id}"`, "primary", "plus")}`,
      `<a href="#/animals">My animals</a> / ${f.id}`)}
    <div class="stages" aria-label="Stage: ${stage(f)}">${STAGES[f.type].map((s, i) => `<span class="${i < si ? "past" : i === si ? "now" : ""}" ${i === si ? 'aria-current="step"' : ""}>${s}</span>`).join("")}</div>
    <section class="panel"><div class="metrics">${metrics}</div></section>
    <div class="tabs" role="tablist">${tabs}</div>
    ${body}
  </div>`;
}

PAGES.operations = () => `<div class="page">
  ${pageHeader("Operations", "Daily work and house conditions")}
  ${panel("Work list", `<ul class="list">${F().tasks.map((t) => `<li class="list-item ${t.done ? "done" : ""}"><time>${t.time}</time><label class="tick"><input type="checkbox" ${t.done ? "checked" : ""} data-task="${t.id}" aria-label="Done: ${esc(t.text)}"></label><div class="grow"><div class="title">${esc(t.text)} · ${t.flock}</div>${t.sub ? `<div class="sub">${esc(t.sub)}</div>` : ""}</div></li>`).join("")}</ul>`, { meta: `${F().tasks.filter((t) => t.done).length} of ${F().tasks.length} done` })}
  ${panel("House conditions", table(["House", "Flock", ["Temperature", "n"], ["Humidity", "n"], "Reading", "Status"], F().houses.map((h) => {
    const f = F().flocks.find((x) => x.house === h.id), stale = h.sensor.age > 60;
    return `<tr><td>${h.name}</td><td>${f ? `<a href="#/animals/${f.id}">${f.id}</a>` : "<span class='muted'>Empty</span>"}</td><td class="n">${stale ? "—" : fmt(h.sensor.temp, 1) + " °C"}</td><td class="n">${stale ? "—" : h.sensor.rh + "%"}</td>
      <td class="muted">${stale ? `${Math.round(h.sensor.age / 60)} h ago` : `${h.sensor.age} min ago`}</td><td>${stale ? statusTag(["neutral", "No recent reading"]) : h.sensor.temp > 31 ? statusTag(["warning", "Hot"]) : statusTag(["success", "Normal"])}</td></tr>`; })), { meta: "Monitoring only" })}
</div>`;

PAGES.health = () => {
  const deaths = F().flocks.reduce((n, f) => n + f.deaths7.reduce((a, b) => a + b, 0), 0);
  return `<div class="page">
  ${pageHeader("Health", "Deaths, culls and what was seen", btn("Record observation", 'data-open="mortality"', "primary", "plus"))}
  <section class="panel"><div class="metrics">${metric("Deaths, last 7 days", deaths)}${F().flocks.slice(0, 3).map((f) => metric(f.id, fmt(mortality(f), 1) + "%", "mortality this cycle", mortality(f) > 3 ? "up" : "")).join("")}</div></section>
  ${panel("Observations", table(["Date", "Flock", ["Birds", "n"], "What was seen", "Notes"], F().observations.map((o) => `<tr><td>${dlabel(o.date)}</td><td><a href="#/animals/${o.flock}">${o.flock}</a></td><td class="n">${o.count}</td><td>${o.signs.join(", ") || "<span class='muted'>None noted</span>"}</td><td class="muted">${esc(o.notes) || "—"}</td></tr>`)))}
  <p class="note">Flockence records observations. It does not diagnose, and it never suggests medicines or doses. Vaccinations and treatments appear only as your vet schedules them.</p>
</div>`;
};

let invTab = "Feed";
PAGES.inventory = () => {
  const items = F().items.filter((i) => i.group === invTab);
  return `<div class="page">
  ${pageHeader("Inventory", "Feed, supplies and produce on hand", btn("Record purchase", 'data-open="purchase"', "primary", "plus"))}
  <div class="tabs" role="tablist">${["Feed", "Supplies", "Produce"].map((t) => `<button role="tab" aria-selected="${invTab === t}" data-tab-set="inv:${t}">${t}</button>`).join("")}</div>
  <section class="panel">${table(["Item", "Unit", ["On hand", "n"], ["Use per day", "n hide-sm"], ["Lasts", "n"], ["Unit cost", "n hide-sm"], ["Value", "n hide-sm"], ["<span class='sr-only'>Actions</span>", "actions-cell"]],
    items.map((i) => { const d = daysLeft(i); return `<tr><td class="row-link">${i.name}</td><td class="muted">${i.unit}</td><td class="n">${fmt(i.qty)}</td><td class="n hide-sm">${i.perDay ?? "—"}</td>
      <td class="n">${d === null ? "—" : d < 7 ? `<span class="status status-warning">${d} days</span>` : d + " days"}</td><td class="n hide-sm">${i.cost ? money(i.cost) : "—"}</td><td class="n hide-sm">${i.cost ? money(i.cost * i.qty) : "—"}</td><td class="actions-cell">${i.group === "Produce" ? "" : rowMenu("item", i.id)}</td></tr>`; }))}</section>
  ${invTab === "Feed" ? `<p class="note">"Lasts" is an estimate from usual daily use. Nothing is ordered for you.</p>` : ""}
  ${panel("Stock movements", table(["Date", "Item", ["Change", "n"], "Note"], F().moves.slice(0, 8).map((m) => `<tr><td>${dlabel(m.date)}</td><td>${itemById(m.item)?.name ?? m.item}</td><td class="n">${m.change > 0 ? "+" : "−"}${fmt(Math.abs(m.change))}</td><td class="muted">${esc(m.note)}</td></tr>`)))}
</div>`;
};

PAGES.sales = () => {
  const ms = monthSales(), owed = F().sales.filter((s) => s.status !== "Paid"), lots = F().lots.filter((l) => l.status === "Planned");
  return `<div class="page">
  ${pageHeader("Sales", "Orders, payments and harvest lots", btn("Record sale", 'data-open="sale"', "primary", "plus"))}
  <section class="panel"><div class="metrics">
    ${metric("Sales this month", money(ms.reduce((n, s) => n + s.amount, 0)), `${ms.length} sales`)}
    ${metric("Owed to you", money(owed.reduce((n, s) => n + s.amount, 0)), `${owed.length} unpaid`)}
    ${metric("Overdue", money(owed.filter((s) => s.status === "Overdue").reduce((n, s) => n + s.amount, 0)), `${owed.filter((s) => s.status === "Overdue").length} invoice`, owed.some((s) => s.status === "Overdue") ? "up" : "")}
    ${metric("Eggs in stock", fmt(itemById("eggs")?.qty ?? 0) + "<small>trays</small>", "graded")}
  </div></section>
  ${lots.length ? panel("Harvest lots ready to sell", table(["Lot", "Flock", "Date", ["Birds", "n"], ["Est. weight", "n"], ""], lots.map((l) => `<tr><td>${l.id}</td><td><a href="#/animals/${l.flock}">${l.flock}</a></td><td>${dlabel(l.date)}</td><td class="n">${fmt(l.birds)}</td><td class="n">${fmt(l.birds * l.avgKg)} kg</td><td class="actions-cell" style="width:auto">${btn("Record sale", `data-open="sale" data-lot="${l.id}"`, "secondary button-sm")}</td></tr>`))) : ""}
  ${panel("Sales", table(["Sale", "Date", "Customer", "Product", ["Quantity", "n hide-sm"], ["Amount", "n"], "Payment", ["<span class='sr-only'>Actions</span>", "actions-cell"]], F().sales.map((s) => `<tr><td class="muted">${s.id}</td><td>${dlabel(s.date)}</td><td class="row-link">${esc(s.customer)}</td><td>${s.product}</td><td class="n hide-sm">${fmt(s.qty)} ${s.unit}</td><td class="n">${money(s.amount)}</td>
    <td>${statusTag(s.status === "Paid" ? ["success", "Paid"] : s.status === "Overdue" ? ["danger", "Overdue"] : ["neutral", "Due"])}</td><td class="actions-cell">${s.status === "Paid" ? "" : rowMenu("sale", s.id)}</td></tr>`)))}
</div>`;
};

PAGES.finances = () => {
  const inc = monthSales().reduce((n, s) => n + s.amount, 0), exp = monthExpenses().reduce((n, e) => n + e.amount, 0);
  const cats = {}; for (const e of monthExpenses()) cats[e.category] = (cats[e.category] || 0) + e.amount;
  const catRows = Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<tr><td>${c}</td><td class="n">${money(v)}</td><td style="width:40%"><div style="height:6px;border-radius:3px;background:var(--surface-hover)"><div style="width:${(v / exp * 100).toFixed(1)}%;height:100%;border-radius:3px;background:var(--chart-1)"></div></div></td><td class="n muted">${fmt(v / exp * 100)}%</td></tr>`);
  const layers = F().flocks.filter((f) => f.type === "Layer"), eggSales = F().sales.filter((s) => s.product === "Eggs").reduce((n, s) => n + s.amount, 0);
  const flockRows = F().flocks.map((f) => { const chicks = f.started * f.chickPrice, rev = f.type === "Layer" ? (layers.length === 1 ? eggSales : 0) : F().sales.filter((s) => s.flock === f.id).reduce((n, s) => n + s.amount, 0);
    const cost = chicks + f.feedCost; return `<tr><td><a href="#/animals/${f.id}">${f.id}</a></td><td class="n">${money(chicks)}</td><td class="n">${money(f.feedCost)}</td><td class="n">${money(cost)}</td><td class="n">${rev ? money(rev) : "<span class='muted'>No sales yet</span>"}</td><td class="n">${f.type === "Broiler" ? money(cost / f.pop) : "—"}</td></tr>`; });
  return `<div class="page">
  ${pageHeader("Finances", "December 2026 · BBD · actual records only", btn("Record purchase", 'data-open="purchase"', "secondary", "plus"))}
  <section class="panel"><div class="metrics">
    ${metric("Money in", money(inc), `${monthSales().length} sales`)}${metric("Money out", money(exp), `${monthExpenses().length} expenses`)}
    ${metric("Sales less costs", money(inc - exp), "this month", inc - exp < 0 ? "up" : "good")}${metric("Owed to you", money(F().sales.filter((s) => s.status !== "Paid").reduce((n, s) => n + s.amount, 0)), "unpaid sales")}
  </div></section>
  <div class="layout-stack">
    ${panel("Costs by flock", table(["Flock", [F().flocks.some((f) => f.type === "Layer") ? "Chicks/pullets" : "Chicks", "n"], ["Feed", "n"], ["Total", "n"], ["Sales", "n"], ["Cost per bird", "n"]], flockRows), { meta: layers.length > 1 ? "Cycle to date · egg sales are not split between laying flocks" : "Cycle to date" })}
    ${panel("Spending by category", table(["Category", ["Amount", "n"], "<span class='sr-only'>Share</span>", ["Share", "n"]], catRows))}
  </div>
  ${panel("Transactions", table(["Date", "Description", "Category", ["Amount", "n"]], [...monthSales().map((s) => ({ date: s.date, text: `${s.customer} · ${s.product}`, cat: "Sale", amt: s.amount })), ...monthExpenses().map((e) => ({ date: e.date, text: e.text, cat: e.category, amt: -e.amount }))]
    .sort((a, b) => b.date.localeCompare(a.date)).map((t) => `<tr><td>${dlabel(t.date)}</td><td>${esc(t.text)}</td><td class="muted">${t.cat}</td><td class="n" style="color:${t.amt > 0 ? "var(--success)" : "inherit"}">${money(t.amt)}</td></tr>`)))}
</div>`;
};

PAGES.insights = () => {
  const rows = [...F().closed.filter((c) => c.type === "Broiler")];
  const maxC = Math.max(...rows.map((r) => r.costKg), 1);
  const bar = (v, max) => `<span style="display:inline-block;width:80px;height:6px;border-radius:3px;background:var(--surface-hover);vertical-align:middle;margin-right:8px"><span style="display:block;width:${(v / max * 100).toFixed(0)}%;height:100%;border-radius:3px;background:var(--chart-1)"></span></span>`;
  return `<div class="page">
  ${pageHeader("Insights", "Measured from your own records")}
  ${rows.length ? panel("Broiler batches compared", table(["Batch", "Closed", ["Days", "n"], ["Birds out", "n"], ["Mortality", "n"], ["Feed conversion", "n"], ["Cost per kg", "n"]], rows.map((r) => `<tr><td>${r.id}</td><td class="muted">${dlabel(r.closed)}</td><td class="n">${r.days}</td><td class="n">${fmt(r.birds)}</td><td class="n">${fmt(r.mortality, 1)}%</td><td class="n">${fmt(r.fcr, 2)}</td><td class="n">${bar(r.costKg, maxC)}${money(r.costKg)}</td></tr>`)), { meta: `${rows.length} closed batches` }) : `<section class="panel"><div class="empty"><strong>No closed batches yet</strong>Comparisons appear once a flock is closed.</div></section>`}
  ${panel("Laying flocks", table(["Flock", ["Hens", "n"], ["Laying rate", "n"], ["8 weeks ago", "n"], ["Eggs today", "n"]], F().flocks.filter((f) => f.type === "Layer").map((f) => `<tr><td><a href="#/animals/${f.id}">${f.id}</a></td><td class="n">${fmt(f.pop)}</td><td class="n">${f.layRate.at(-1)}%</td><td class="n muted">${f.layRate[0]}%</td><td class="n">${fmt(f.eggsToday)}</td></tr>`)))}
</div>`;
};

PAGES.facilities = () => `<div class="page">${pageHeader("Facilities", "Houses and what is in them")}
  <section class="panel">${table(["House", ["Capacity", "n"], "Flock", ["Occupancy", "n"], "Sensor"], F().houses.map((h) => { const f = F().flocks.find((x) => x.house === h.id);
    return `<tr><td>${h.name}</td><td class="n">${fmt(h.capacity)}</td><td>${f ? `<a href="#/animals/${f.id}">${f.id}</a>` : "<span class='muted'>Empty</span>"}</td><td class="n">${f ? fmt(f.pop / h.capacity * 100) + "%" : "—"}</td><td>${h.sensor.age > 60 ? statusTag(["neutral", "No recent reading"]) : statusTag(["success", "Reporting"])}</td></tr>`; }))}</section></div>`;

PAGES.team = () => `<div class="page">${pageHeader("Team", "Who can record and what they can see", btn("Invite person", 'data-open="invite"', "primary", "plus"))}
  <section class="panel">${table(["Name", ["Email", "hide-sm"], "Role", ["Houses", "hide-sm"], "Status"], F().team.map((m) => `<tr><td class="row-link">${esc(m.name)}</td><td class="muted hide-sm">${esc(m.email)}</td><td>${m.role}</td><td class="hide-sm">${esc(m.houses)}</td><td>${statusTag(m.status === "Active" ? ["success", "Active"] : ["neutral", "Invited"])}</td></tr>`))}</section>
  <p class="note">Owners change settings. Supervisors run houses. Farm hands record. Viewers only read.</p></div>`;

PAGES.integrations = () => `<div class="page">${pageHeader("Integrations", "Connections to sensors and other services")}
  <section class="panel">${table(["Service", ["Purpose", "hide-sm"], "Status", ""], F().integrations.map((g) => `<tr><td class="row-link">${g.name}</td><td class="muted hide-sm">${g.detail}</td><td>${statusTag(g.on ? ["success", "Connected"] : ["neutral", "Not connected"])}</td><td class="actions-cell" style="width:auto">${btn(g.on ? "Disconnect" : "Connect", `data-action="toggle-integration" data-id="${g.id}"`, "secondary button-sm")}</td></tr>`))}</section>
  <p class="note">In this prototype, connecting only changes the status shown here.</p></div>`;

PAGES.settings = () => `<div class="page">${pageHeader("Settings", "Farm details and display")}
  <div class="layout-2">
  ${panel("Farm details", `<form class="form panel-body" id="settings-form" novalidate>
    <div class="form-grid">
      ${field("name", "Farm name", `<input class="input" id="f-name" name="name" value="${esc(F().name)}" required>`)}
      ${field("parish", "Parish", `<select class="input" id="f-parish" name="parish">${["Saint Philip", "Saint George", "Saint Michael", "Saint John", "Christ Church"].map((p) => `<option ${p === F().parish ? "selected" : ""}>${p}</option>`).join("")}</select>`)}
      ${field("units", "Units", `<select class="input" id="f-units" name="units">${["Kilograms, litres", "Pounds, gallons"].map((u) => `<option ${u === F().units ? "selected" : ""}>${u}</option>`).join("")}</select>`)}
      ${field("currency", "Currency", `<input class="input" id="f-currency" value="BBD" disabled>`, "Set by country")}
    </div>
    <div class="page-actions">${btn("Save changes", 'data-action="save-settings"', "primary")}</div></form>`, { flush: true })}
  ${panel("Display", `<div class="panel-body form"><div class="field"><span class="label">Density</span><div class="segmented" role="group" aria-label="Density">${["comfortable", "compact"].map((d) => `<button type="button" aria-pressed="${state.density === d}" data-action="density" data-value="${d}">${d[0].toUpperCase() + d.slice(1)}</button>`).join("")}</div><span class="hint">Compact shortens table rows for desks. Phones keep 44 px touch targets.</span></div></div>`, { flush: true })}
  </div></div>`;

/* ------------------------------------------------------------------ forms */
function field(name, label, control, hint = "", extra = "", opt = false) {
  return `<div class="field ${extra}" data-field="${name}"><label class="label" for="f-${name}">${label}${opt ? ' <span class="opt">(optional)</span>' : ""}</label>${control}${hint ? `<div class="hint">${hint}</div>` : ""}<div class="error" id="e-${name}" hidden></div></div>`;
}
const num = (name, value = "", unit = "", attrs = "") => `<div class="input-group"><input class="input" id="f-${name}" name="${name}" inputmode="decimal" value="${value}" ${attrs} aria-describedby="e-${name}">${unit ? `<span class="unit">${unit}</span>` : ""}</div>`;
const suggest = (name, value, text) => `<div class="suggest">${text} <button type="button" data-fill="${name}" data-value="${esc(value)}">Use</button></div>`;
const select = (name, options, selected) => `<select class="input" id="f-${name}" name="${name}">${options.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(selected) ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>`;
const flockOptions = (filter = () => true) => F().flocks.filter(filter).map((f) => [f.id, `${f.id} · ${f.type} · ${houseName(f.house)}`]);
const SIGNS = ["Panting", "Wet litter", "Lameness", "Off feed", "Swollen heads", "Diarrhoea", "Coughing"];

let form = null; // { kind, ctx }
const FORMS = {};

FORMS.daily = (c) => {
  const f = flockById(c.flock) || F().flocks[0], item = itemById(f.feedItem), last = F().records.find((r) => r.flock === f.id);
  return { title: "Daily record", sub: `${f.id} · ${houseName(f.house)} · ${ageLabel(f)}`, submit: "Save record", body: `
    <div class="form-section"><div class="form-grid">
      ${field("flock", "Flock", select("flock", flockOptions(), f.id))}
      ${field("date", "Date", `<input class="input" type="date" id="f-date" name="date" value="${TODAY}" max="${TODAY}">`)}
    </div></div>
    <div class="form-section"><div class="form-section-title">Counts</div><div class="form-grid">
      ${field("deaths", "Deaths", num("deaths", "", "birds"), f.usualDeaths ? `Usual for this flock: about ${f.usualDeaths} a day` : "Usually none for this flock")}
      ${field("culled", "Culled", num("culled", "", "birds"), "", "", true)}
      ${f.type === "Layer" ? field("eggs", "Eggs collected", num("eggs", "", "eggs"), `Yesterday: ${fmt(f.eggsYesterday)}`) + field("cracked", "Cracked or dirty", num("cracked", "", "eggs"), "", "", true) : ""}
    </div></div>
    <div class="form-section"><div class="form-section-title">Feed and water</div><div class="form-grid">
      ${field("item", "Feed", select("item", F().items.filter((i) => i.group === "Feed").map((i) => [i.id, `${i.name} · ${i.qty} bags`]), item?.id))}
      ${field("bags", "Feed used", num("bags", "", "bags") + (last ? suggest("bags", last.bags, `Last record: ${last.bags} bags (${dlabel(last.date)})`) : ""))}
      ${field("water", "Water used", num("water", "", "litres") + (last?.water ? suggest("water", last.water, `Last record: ${fmt(last.water)} L`) : ""), "", "span-2", true)}
    </div></div>
    <div class="form-section"><div class="form-section-title">What you saw <span style="text-transform:none;letter-spacing:0;font-weight:400">(optional)</span></div>
      <div class="checks" role="group" aria-label="Signs seen">${SIGNS.map((s) => `<label class="check"><input type="checkbox" name="signs" value="${s}">${s}</label>`).join("")}</div>
      ${field("notes", "Notes", `<textarea class="input" id="f-notes" name="notes"></textarea>`, "", "", true)}
    </div>`,
    validate(v) {
      const e = {}, fl = flockById(v.flock), it = itemById(v.item);
      const d = int(v.deaths), cu = int(v.culled || "0"), b = dec(v.bags);
      if (v.deaths === "") e.deaths = "Enter the number of deaths. Enter 0 if there were none.";
      else if (d === null || d < 0) e.deaths = "Enter a whole number, 0 or more.";
      else if (d + (cu || 0) > fl.pop) e.deaths = `This flock has ${fmt(fl.pop)} birds.`;
      if (v.culled && (cu === null || cu < 0)) e.culled = "Enter a whole number, 0 or more.";
      if (v.bags === "") e.bags = "Enter the feed used. Enter 0 if none.";
      else if (b === null || b < 0) e.bags = "Enter a number, 0 or more.";
      else if (b > it.qty) e.bags = `Only ${it.qty} bags of ${it.name.toLowerCase()} in stock.`;
      if (v.water && (dec(v.water) === null || dec(v.water) < 0)) e.water = "Enter a number of litres.";
      if (fl.type === "Layer") {
        if (v.eggs === "") e.eggs = "Enter the eggs collected. Enter 0 if none.";
        else if (int(v.eggs) === null || int(v.eggs) < 0) e.eggs = "Enter a whole number.";
        if (v.cracked && (int(v.cracked) === null || int(v.cracked) > int(v.eggs || "0"))) e.cracked = "Cannot be more than the eggs collected.";
      }
      return e;
    },
    save(v) {
      const fl = flockById(v.flock), it = itemById(v.item), d = int(v.deaths) + (int(v.culled || "0") || 0), b = dec(v.bags), eggs = fl.type === "Layer" ? int(v.eggs) : null;
      commit(`Daily record saved for ${fl.id}.`, (farm) => {
        const f = farm.flocks.find((x) => x.id === fl.id), i = farm.items.find((x) => x.id === it.id);
        f.pop -= d; f.deaths7 = [...f.deaths7.slice(1), d]; i.qty -= b; f.feedCost += b * i.cost;
        if (eggs !== null) { f.eggsYesterday = f.eggsToday; f.eggsToday = eggs; const good = eggs - (int(v.cracked || "0") || 0); farm.items.find((x) => x.id === "eggs").qty += Math.floor(good / 30); }
        farm.records.unshift({ date: v.date, flock: f.id, deaths: d, bags: b, water: v.water ? dec(v.water) : null, eggs });
        if (b) farm.moves.unshift({ date: v.date, item: i.id, change: -b, note: "Used, " + f.id });
        if (v.signs.length || v.notes) farm.observations.unshift({ date: v.date, flock: f.id, count: d, signs: v.signs, notes: v.notes });
        for (const t of farm.tasks) if (t.flock === f.id && t.kind === "daily") t.done = true;
        farm.activity.unshift({ time: "Now", text: `Daily record · ${f.id} · ${d} death${d === 1 ? "" : "s"}, ${b} bags${eggs !== null ? `, ${fmt(eggs)} eggs` : ""}`, who: "You" });
      });
    },
  };
};

FORMS.feed = (c) => {
  const f = flockById(c.flock) || F().flocks[0], last = F().records.find((r) => r.flock === f.id);
  return { title: "Feed used", sub: "Takes feed out of stock and costs it to the flock", submit: "Save", body: `<div class="form-grid">
    ${field("flock", "Flock", select("flock", flockOptions(), f.id))}
    ${field("date", "Date", `<input class="input" type="date" id="f-date" name="date" value="${TODAY}" max="${TODAY}">`)}
    ${field("item", "Feed", select("item", F().items.filter((i) => i.group === "Feed").map((i) => [i.id, `${i.name} · ${i.qty} bags`]), f.feedItem))}
    ${field("bags", "Amount", num("bags", "", "bags") + (last ? suggest("bags", last.bags, `Last record: ${last.bags} bags`) : ""))}
    </div><div class="review" id="live-review" style="margin-top:20px"></div>`,
    live(v) { const it = itemById(v.item), b = dec(v.bags) || 0; return [["Stock after", `${fmt(it.qty - b)} bags ${it.name.toLowerCase()}`], ["Cost to " + v.flock, money(b * it.cost)]]; },
    validate(v) { const e = {}, b = dec(v.bags), it = itemById(v.item); if (v.bags === "" || b === null || b <= 0) e.bags = "Enter how many bags were used."; else if (b > it.qty) e.bags = `Only ${it.qty} bags in stock.`; return e; },
    save(v) {
      const b = dec(v.bags);
      commit(`${b} bags recorded for ${v.flock}.`, (farm) => { const i = farm.items.find((x) => x.id === v.item), f = farm.flocks.find((x) => x.id === v.flock);
        i.qty -= b; f.feedCost += b * i.cost; farm.moves.unshift({ date: v.date, item: i.id, change: -b, note: "Used, " + f.id });
        for (const t of farm.tasks) if (t.flock === f.id && t.kind === "feed") t.done = true;
        farm.activity.unshift({ time: "Now", text: `Feed used · ${f.id} · ${b} bags ${i.name.toLowerCase()}`, who: "You" }); });
    },
  };
};

FORMS.mortality = (c) => {
  const f = flockById(c.flock) || F().flocks.find((x) => status(x)[0] === "danger") || F().flocks[0];
  return { title: "Deaths and health", sub: "Record what happened and what you saw", submit: "Save", body: `<div class="form-grid">
    ${field("flock", "Flock", select("flock", flockOptions(), f.id))}
    ${field("date", "Date", `<input class="input" type="date" id="f-date" name="date" value="${TODAY}" max="${TODAY}">`)}
    ${field("deaths", "Found dead", num("deaths", "", "birds"), f.usualDeaths ? `Usual for ${f.id}: about ${f.usualDeaths} a day` : `Usually none for ${f.id}`)}
    ${field("culled", "Culled", num("culled", "", "birds"), "", "", true)}
    <div class="field span-2" data-field="signs"><span class="label" id="l-signs">What did you see?</span><div class="checks" role="group" aria-labelledby="l-signs">${SIGNS.map((s) => `<label class="check"><input type="checkbox" name="signs" value="${s}">${s}</label>`).join("")}</div><div class="error" id="e-signs" hidden></div></div>
    ${field("notes", "Notes", `<textarea class="input" id="f-notes" name="notes" placeholder="Where in the house, when, anything else"></textarea>`, "", "span-2", true)}
    </div><p class="note" style="margin-top:20px">Flockence records what you saw. It does not diagnose or suggest treatment. If deaths keep rising, contact your vet.</p>`,
    validate(v) { const e = {}, d = v.deaths === "" ? 0 : int(v.deaths), cu = v.culled === "" ? 0 : int(v.culled), fl = flockById(v.flock);
      if (d === null || d < 0) e.deaths = "Enter a whole number, 0 or more."; if (cu === null || cu < 0) e.culled = "Enter a whole number, 0 or more.";
      if (!e.deaths && !e.culled && d + cu === 0 && !v.signs.length) e.signs = "Enter a number of birds or choose at least one thing you saw.";
      if (!e.deaths && d + cu > fl.pop) e.deaths = `This flock has ${fmt(fl.pop)} birds.`; return e; },
    save(v) { const n = (int(v.deaths || "0") || 0) + (int(v.culled || "0") || 0);
      commit(`Saved for ${v.flock}.`, (farm) => { const f = farm.flocks.find((x) => x.id === v.flock); f.pop -= n; f.deaths7[f.deaths7.length - 1] += n;
        farm.observations.unshift({ date: v.date, flock: f.id, count: n, signs: v.signs, notes: v.notes });
        farm.activity.unshift({ time: "Now", text: `Deaths and health · ${f.id} · ${n} bird${n === 1 ? "" : "s"}${v.signs.length ? " · " + v.signs.join(", ") : ""}`, who: "You" }); }); },
  };
};

FORMS.purchase = (c) => {
  const it = itemById(c.item) || F().items.find((i) => i.group === "Feed"), lastExp = F().expenses.find((e) => e.text.startsWith(it.name.replace("Broiler ", "Broiler ")));
  return { title: "Record purchase", sub: "Adds stock and one expense", submit: "Save purchase", body: `<div class="form-grid">
    ${field("item", "Item", select("item", F().items.filter((i) => i.group !== "Produce").map((i) => [i.id, `${i.name} (${i.unit})`]), it.id))}
    ${field("supplier", "Supplier", select("supplier", F().suppliers.map((s) => [s, s]), it.supplier))}
    ${field("qty", "Quantity", num("qty", "", it.unit.split(" ")[0] + "s") + suggest("qty", it.lastQty, `Usually ${it.lastQty}`))}
    ${field("price", "Price each", num("price", "", "BBD") + suggest("price", it.cost.toFixed(2), `Last paid ${money(it.cost)}${lastExp ? " on " + dlabel(lastExp.date) : ""}`))}
    ${field("date", "Date", `<input class="input" type="date" id="f-date" name="date" value="${TODAY}" max="${TODAY}">`)}
    ${field("paid", "Payment", select("paid", [["Paid", "Paid"], ["Due", "Not paid yet"]], "Paid"))}
    </div><div class="review" id="live-review" style="margin-top:20px"></div>`,
    live(v) { const i = itemById(v.item), q = dec(v.qty) || 0, p = dec(v.price) || 0; return [["Total", money(q * p)], ["Stock after", `${fmt(i.qty + q)} ${i.unit.split(" ")[0]}s`], ["Days it lasts", i.perDay ? `about ${Math.floor((i.qty + q) / i.perDay)}` : "—"]]; },
    validate(v) { const e = {}; if (!(int(v.qty) > 0)) e.qty = "Enter how many you bought."; if (!(dec(v.price) > 0)) e.price = "Enter the price for one."; return e; },
    save(v) { const q = int(v.qty), p = dec(v.price);
      commit(`Purchase saved: ${q} × ${itemById(v.item).name}, ${money(q * p)}.`, (farm) => { const i = farm.items.find((x) => x.id === v.item);
        i.qty += q; i.cost = p; i.lastQty = q; i.supplier = v.supplier;
        farm.moves.unshift({ date: v.date, item: i.id, change: q, note: "Bought, " + v.supplier });
        farm.expenses.unshift({ date: v.date, category: i.group === "Feed" ? "Feed" : "Supplies", text: `${i.name} × ${q}, ${v.supplier}${v.paid === "Due" ? " (not paid)" : ""}`, amount: q * p, flock: null });
        farm.activity.unshift({ time: "Now", text: `Purchase · ${q} × ${i.name.toLowerCase()} · ${money(q * p)}`, who: "You" }); }); },
  };
};

FORMS.harvest = (c) => {
  const f = flockById(c.flock) || F().flocks.find((x) => x.type === "Broiler");
  if (!f) return { title: "Prepare harvest", sub: "", submit: null, body: `<div class="empty"><strong>No broiler flocks</strong>Harvests are prepared for broiler flocks.</div>` };
  const w = f.weighings.at(-1), proj = Math.min(2.9, w[1] + (f.cycle - w[0]) * .065);
  return { title: "Prepare harvest", sub: `${f.id} · ${fmt(f.pop)} birds · ${ageLabel(f)}`, submit: "Create harvest lot", body: `<div class="form-grid">
    ${field("flock", "Flock", select("flock", flockOptions((x) => x.type === "Broiler"), f.id))}
    ${field("date", "Catch date", `<input class="input" type="date" id="f-date" name="date" value="${addDays(f.placed, f.cycle)}" min="${TODAY}">`, `Day ${f.cycle} of the cycle`)}
    ${field("birds", "Birds to harvest", num("birds", f.pop, "birds"), "All birds in the flock. Lower it for a partial harvest.")}
    ${field("avgKg", "Expected average weight", num("avgKg", "", "kg") + suggest("avgKg", proj.toFixed(2), `Projected from weighings: ${proj.toFixed(2)} kg`))}
    ${field("route", "Sold as", select("route", [["Live", "Live birds"], ["Processed", "Processed at plant"]], "Processed"))}
    ${field("buyer", "Buyer", select("buyer", [["", "Not decided"], ...F().customers.filter((x) => x.product === "birds").map((x) => [x.name, x.name])], ""), "", "", true)}
    </div><div class="review" id="live-review" style="margin-top:20px"></div>`,
    live(v) { const b = int(v.birds) || 0, k = dec(v.avgKg) || 0; return [["Expected weight", `${fmt(b * k)} kg`], ["Left in flock", `${fmt(flockById(v.flock).pop - b)} birds`]]; },
    validate(v) { const e = {}, fl = flockById(v.flock), b = int(v.birds); if (!(b > 0)) e.birds = "Enter the number of birds."; else if (b > fl.pop) e.birds = `The flock has ${fmt(fl.pop)} birds.`;
      const k = dec(v.avgKg); if (!(k > 0) || k > 6) e.avgKg = "Enter an expected average weight in kg."; if (!v.date || v.date < TODAY) e.date = "Choose today or a later date."; return e; },
    save(v) { const id = "HL-" + String(7 + F().lots.length).padStart(4, "0");
      commit(`Harvest lot ${id} created for ${v.flock}.`, (farm) => {
        farm.lots.push({ id, flock: v.flock, date: v.date, birds: int(v.birds), avgKg: dec(v.avgKg), route: v.route, buyer: v.buyer, status: "Planned" });
        farm.tasks.push({ id: "t" + Date.now(), time: dlabel(v.date), text: "Catch and load", flock: v.flock, kind: null, done: false, sub: `${fmt(int(v.birds))} birds · lot ${id}` });
        farm.activity.unshift({ time: "Now", text: `Harvest planned · ${v.flock} · ${fmt(int(v.birds))} birds on ${dlabel(v.date)}`, who: "You" }); }); },
  };
};

FORMS.sale = (c) => {
  const lots = F().lots.filter((l) => l.status === "Planned"), kind = c.kind || (c.lot || (lots.length && !c.eggs) ? "birds" : "eggs");
  const seg = `<div class="field span-2"><span class="label">Selling</span><div class="segmented" role="group" aria-label="Selling">${[["birds", "Birds from a harvest"], ["eggs", "Eggs"]].map(([k, t]) => `<button type="button" aria-pressed="${kind === k}" data-sale-kind="${k}">${t}</button>`).join("")}</div></div>`;
  const custs = F().customers.filter((x) => x.product === kind), lastSale = F().sales.find((s) => (kind === "eggs") === (s.product === "Eggs"));
  const cust = custs.find((x) => x.name === lastSale?.customer) || custs[0];
  let body;
  if (kind === "birds") {
    if (!lots.length) body = `<div class="form-grid">${seg}</div><div class="empty"><strong>No harvest lot is ready</strong>Prepare a harvest from a broiler flock first; the sale then reuses its bird count and weight.${btn("Prepare harvest", 'data-open="harvest"', "secondary")}</div>`;
    else { const lot = lots.find((l) => l.id === c.lot) || lots[0];
      body = `<div class="form-grid">${seg}
        ${field("lot", "Harvest lot", select("lot", lots.map((l) => [l.id, `${l.id} · ${l.flock} · ${fmt(l.birds)} birds · ${dlabel(l.date)}`]), lot.id))}
        ${field("customer", "Customer", select("customer", custs.map((x) => [x.name, x.name]), lot.buyer || cust?.name), lastSale ? `Last bird sale: ${esc(lastSale.customer)}` : "")}
        ${field("qty", "Birds sold", num("qty", lot.birds, "birds"), "From the harvest lot")}
        ${field("avgKg", "Average weight", num("avgKg", lot.avgKg.toFixed(2), "kg"), "From the harvest lot. Change it to the weighed figure.")}
        ${field("price", "Price per kg", num("price", "", "BBD") + (cust ? suggest("price", cust.price.toFixed(2), `${esc(cust.name)} last paid ${money(cust.price)}/kg`) : ""))}
        ${field("paid", "Payment", select("paid", [["Paid", "Paid"], ["Due", "Invoice, not paid yet"]], "Due"))}
      </div><div class="review" id="live-review" style="margin-top:20px"></div>`; }
  } else {
    body = `<div class="form-grid">${seg}
      ${field("customer", "Customer", select("customer", custs.map((x) => [x.name, x.name]), cust?.name))}
      ${field("qty", "Trays", num("qty", "", "trays"), `${fmt(itemById("eggs")?.qty ?? 0)} trays in stock`)}
      ${field("price", "Price per tray", num("price", "", "BBD") + (cust ? suggest("price", cust.price.toFixed(2), `${esc(cust.name)} last paid ${money(cust.price)}`) : ""))}
      ${field("paid", "Payment", select("paid", [["Paid", "Paid"], ["Due", "Invoice, not paid yet"]], "Paid"))}
    </div><div class="review" id="live-review" style="margin-top:20px"></div>`;
  }
  return { title: "Record sale", sub: kind === "birds" ? "Uses the harvest lot's birds and weight" : "Takes trays out of egg stock", submit: kind === "birds" && !lots.length ? null : "Save sale", body, kind,
    live(v) { const q = dec(v.qty) || 0, p = dec(v.price) || 0; if (kind === "birds") { const kg = q * (dec(v.avgKg) || 0); return [["Weight", `${fmt(kg)} kg`], ["Total", money(kg * p)]]; }
      return [["Total", money(q * p)], ["Egg stock after", `${fmt((itemById("eggs")?.qty ?? 0) - q)} trays`]]; },
    validate(v) { const e = {}, q = int(v.qty), p = dec(v.price);
      if (kind === "birds") { const lot = F().lots.find((l) => l.id === v.lot); if (!(q > 0)) e.qty = "Enter the birds sold."; else if (q > lot.birds) e.qty = `The lot has ${fmt(lot.birds)} birds.`; if (!(dec(v.avgKg) > 0)) e.avgKg = "Enter the average weight."; }
      else { const st = itemById("eggs")?.qty ?? 0; if (!(q > 0)) e.qty = "Enter the trays sold."; else if (q > st) e.qty = `Only ${fmt(st)} trays in stock.`; }
      if (!(p > 0)) e.price = "Enter the price."; if (!v.customer) e.customer = "Choose a customer."; return e; },
    save(v) { const q = int(v.qty), p = dec(v.price);
      const id = "S-" + (1042 + F().sales.length);
      if (kind === "birds") {
        const kg = q * dec(v.avgKg);
        commit(`Sale ${id} saved: ${fmt(q)} birds, ${money(kg * p)}.`, (farm) => { const lot = farm.lots.find((l) => l.id === v.lot), f = farm.flocks.find((x) => x.id === lot.flock);
          farm.sales.unshift({ id, date: TODAY, customer: v.customer, product: "Whole birds", qty: q, unit: "birds", amount: kg * p, status: v.paid, flock: f.id, lot: lot.id });
          lot.birds -= q; if (lot.birds <= 0) lot.status = "Sold";
          f.pop -= q; if (f.pop <= 0) { farm.flocks = farm.flocks.filter((x) => x !== f); farm.closed.unshift({ id: f.id, type: f.type, closed: TODAY, birds: f.started - (f.started - q), mortality: mortality({ ...f, pop: q }), fcr: null, costKg: null, days: age(f) }); }
          farm.activity.unshift({ time: "Now", text: `Sale · ${v.customer} · ${fmt(q)} birds · ${money(kg * p)}`, who: "You" }); });
      } else {
        commit(`Sale ${id} saved: ${q} trays, ${money(q * p)}.`, (farm) => { farm.items.find((x) => x.id === "eggs").qty -= q;
          farm.sales.unshift({ id, date: TODAY, customer: v.customer, product: "Eggs", qty: q, unit: "trays", amount: q * p, status: v.paid });
          farm.activity.unshift({ time: "Now", text: `Sale · ${v.customer} · ${q} trays · ${money(q * p)}`, who: "You" }); });
      } },
  };
};

FORMS.newFlock = (c) => {
  const type = c.type || "Broiler", empty = F().houses.filter((h) => !F().flocks.some((f) => f.house === h.id));
  const last = [...F().flocks, ...F().closed].find((f) => f.type === type && f.started) || F().flocks.find((f) => f.type === type);
  const breeds = type === "Broiler" ? ["Cobb 500", "Ross 308"] : ["Hy-Line Brown", "ISA Brown"];
  const seg = `<div class="field span-2"><span class="label">Type</span><div class="segmented" role="group" aria-label="Flock type">${["Broiler", "Layer"].map((t) => `<button type="button" aria-pressed="${type === t}" data-flock-type="${t}">${t === "Broiler" ? "Broilers" : "Layers"}</button>`).join("")}</div></div>`;
  if (!empty.length) return { title: "Start new flock", sub: "", submit: null, body: `<div class="form-grid">${seg}</div><div class="empty"><strong>Every house has a flock</strong>A house becomes free when its flock is sold or closed.<a href="#/facilities">See facilities</a></div>` };
  return { title: "Start new flock", sub: last ? `Suggestions come from ${last.id}, your last ${type.toLowerCase()} flock` : "", submit: "Start flock", type, body: `
    <div class="form-grid">${seg}
      ${field("house", "House", select("house", empty.map((h) => [h.id, `${h.name} · holds ${fmt(h.capacity)}`]), empty[0].id), "Only empty houses are listed")}
      ${field("breed", "Breed", select("breed", breeds.map((b) => [b, b]), last?.breed || breeds[0]))}
      ${field("count", type === "Broiler" ? "Chicks" : "Pullets", num("count", "", "birds") + (last ? suggest("count", last.started, `${last.id} started with ${fmt(last.started)}`) : ""))}
      ${field("price", `Price per ${type === "Broiler" ? "chick" : "pullet"}`, num("price", "", "BBD") + (last ? suggest("price", last.chickPrice.toFixed(2), `Last paid ${money(last.chickPrice)}`) : ""))}
      ${field("supplier", "Supplier", select("supplier", F().suppliers.map((s) => [s, s]), last?.supplier || F().suppliers[0]))}
      ${field("date", "Arrival", `<input class="input" type="date" id="f-date" name="date" value="${TODAY}">`)}
      ${type === "Broiler" ? field("cycle", "Grow for", num("cycle", "", "days") + (last ? suggest("cycle", last.cycle, `${last.id}: ${last.cycle} days`) : "")) : ""}
    </div><div class="review" id="live-review" style="margin-top:20px"></div>`,
    live(v) { const n = int(v.count) || 0, p = dec(v.price) || 0, h = F().houses.find((x) => x.id === v.house);
      return [["Creates", `${type === "Broiler" ? "BR" : "LY"}-${String(nextNo(type)).padStart(4, "0")} in ${h.name}`], [type === "Broiler" ? "Chick purchase (one expense)" : "Pullet purchase (one expense)", money(n * p)], ...(type === "Broiler" ? [["Expected harvest", v.cycle ? dlabel(addDays(v.date || TODAY, int(v.cycle) || 0)) + " (estimate)" : "—"]] : []), ["House fill", h ? `${fmt(n / h.capacity * 100)}% of capacity` : "—"]]; },
    validate(v) { const e = {}, n = int(v.count), h = F().houses.find((x) => x.id === v.house);
      if (!(n > 0)) e.count = "Enter how many birds arrive."; else if (n > h.capacity) e.count = `${h.name} holds ${fmt(h.capacity)}.`;
      if (!(dec(v.price) > 0)) e.price = "Enter the price for one bird."; if (type === "Broiler" && !(int(v.cycle) >= 28 && int(v.cycle) <= 70)) e.cycle = "Enter between 28 and 70 days."; return e; },
    save(v) { const id = `${type === "Broiler" ? "BR" : "LY"}-${String(nextNo(type)).padStart(4, "0")}`, n = int(v.count), p = dec(v.price);
      commit(`${id} started in ${houseName(v.house)}. One purchase of ${money(n * p)} recorded.`, (farm) => {
        farm.flocks.push(type === "Broiler"
          ? { id, type, house: v.house, breed: v.breed, placed: v.date, cycle: int(v.cycle), started: n, pop: n, supplier: v.supplier, chickPrice: p, feedItem: "starter", usualBags: Math.max(1, Math.round(n / 600)), usualDeaths: Math.max(1, Math.round(n / 500)), deaths7: [0, 0, 0, 0, 0, 0, 0], feedCost: 0, weighings: [[0, .04]] }
          : { id, type, house: v.house, breed: v.breed, placed: v.date, weekPlaced: 18, started: n, pop: n, supplier: v.supplier, chickPrice: p, feedItem: "layer", usualBags: Math.max(1, Math.round(n / 220)), usualDeaths: 0, deaths7: [0, 0, 0, 0, 0, 0, 0], feedCost: 0, eggsToday: 0, eggsYesterday: 0, layRate: [0, 0, 0, 0, 0, 0, 0, 0] });
        farm.expenses.unshift({ date: v.date, category: "Chicks", text: `${fmt(n)} ${type === "Broiler" ? "day-old chicks" : "pullets"}, ${v.supplier}`, amount: n * p, flock: id });
        farm.tasks.push({ id: "t" + Date.now(), time: "Daily", text: "Morning check", flock: id, kind: "daily", done: false });
        farm.activity.unshift({ time: "Now", text: `Flock started · ${id} · ${fmt(n)} ${type === "Broiler" ? "chicks" : "pullets"} in ${houseName(v.house)}`, who: "You" }); });
      location.hash = "#/animals/" + id; },
  };
};
const nextNo = (type) => Math.max(0, ...[...F().flocks, ...F().closed].filter((f) => f.type === type).map((f) => Number(f.id.split("-")[1]))) + 1;

FORMS.invite = () => ({ title: "Invite person", sub: "They get an email to join this farm", submit: "Send invite", body: `<div class="form-grid">
  ${field("name", "Name", `<input class="input" id="f-name" name="name" autocomplete="off">`)}
  ${field("email", "Email", `<input class="input" id="f-email" name="email" type="email" autocomplete="off">`)}
  ${field("role", "Role", select("role", [["Farm hand", "Farm hand: records"], ["Supervisor", "Supervisor: runs houses"], ["Viewer", "Viewer: reads only"]], "Farm hand"))}
  ${field("houses", "Houses", select("houses", [["All", "All houses"], ...F().houses.map((h) => [h.name, h.name])], "All"))}
  </div><p class="note" style="margin-top:20px">Prototype: no email is sent.</p>`,
  validate(v) { const e = {}; if (!v.name.trim()) e.name = "Enter their name."; if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) e.email = "Enter an email address like name@example.com.";
    else if (F().team.some((m) => m.email.toLowerCase() === v.email.toLowerCase())) e.email = "This person is already on the team."; return e; },
  save(v) { commit(`${v.name.trim()} invited as ${v.role.toLowerCase()}.`, (farm) => farm.team.push({ name: v.name.trim(), email: v.email.trim(), role: v.role, houses: v.houses, status: "Invited" })); },
});

FORMS.help = () => ({ title: "Help", sub: "How to do the main jobs in this prototype", submit: null, body: `<ol class="help-list">
  ${[["Start a new flock", "My animals → Start new flock. Only empty houses are offered; the chick purchase is recorded once.", "newFlock"],
     ["Daily record", "Record activity → Daily record, or Record beside a task on Today.", "daily"],
     ["Feed used", "Record activity → Feed used. Stock goes down and the cost goes to the flock.", "feed"],
     ["Deaths and health", "Record activity → Deaths and health. Record what you saw; Flockence does not diagnose.", "mortality"],
     ["Review inventory", "Inventory shows stock, daily use and how long it lasts.", null, "#/inventory"],
     ["Prepare a harvest", "Open a broiler flock → Prepare harvest. This creates a harvest lot.", "harvest"],
     ["Record a sale", "Sales → Record sale. Bird sales reuse the harvest lot's count and weight.", "sale"],
     ["Review finances", "Finances shows money in and out, costs by flock and by category.", null, "#/finances"]]
    .map(([t, d, open, go]) => `<li><div><strong>${t}</strong><p>${d}</p></div>${open ? btn("Start", `data-open="${open}"`, "secondary button-sm") : `<a class="button button-secondary button-sm" href="${go}">Open</a>`}</li>`).join("")}
  </ol><p class="note" style="margin-top:16px">In the real product this panel would link to the help centre and support contact. Those are not part of this prototype.</p>` });

FORMS.more = () => ({ title: "Menu", sub: F().name, submit: null, body: NAV.map(([label, items]) => `<div class="nav-section-label">${label}</div>` + items.map(([id, text, ic]) => `<a class="nav-item" href="#/${id}" ${route().page === id ? 'aria-current="page"' : ""}>${icon(ic, 18)}${text}</a>`).join("")).join("") });

const int = (s) => /^\s*\d+\s*$/.test(String(s).replace(/,/g, "")) ? parseInt(String(s).replace(/,/g, ""), 10) : null;
const dec = (s) => /^\s*\d+(\.\d+)?\s*$/.test(String(s).replace(/,/g, "")) ? parseFloat(String(s).replace(/,/g, "")) : null;

/* ------------------------------------------------------------------ drawer */
let lastFocus = null;
function openForm(kind, ctx = {}) {
  closeMenu(); closeSearch();
  const def = FORMS[kind](ctx); form = { kind, ctx, def };
  const d = $("#drawer");
  d.innerHTML = `<div class="drawer-header"><div><h2 id="drawer-title">${def.title}</h2>${def.sub ? `<p class="sub">${def.sub}</p>` : ""}</div><button class="button button-icon" type="button" data-action="close" aria-label="Close">${icon("x", 18)}</button></div>
    <form class="drawer-body form" id="drawer-form" novalidate>${def.body}</form>
    <div class="drawer-footer">${btn(def.submit ? "Cancel" : "Close", 'data-action="close"', "secondary")}${def.submit ? `<button type="submit" form="drawer-form" class="button button-primary">${def.submit}</button>` : ""}</div>`;
  if (!d.classList.contains("open")) lastFocus = document.activeElement;
  d.classList.add("open"); $("#scrim").classList.add("open");
  updateLive();
  setTimeout(() => ($("#drawer-form .input:not([disabled])") || $("#drawer .button"))?.focus(), 60);
}
function closeDrawer() { $("#drawer").classList.remove("open"); $("#scrim").classList.remove("open"); form = null; lastFocus?.focus?.(); }
function values() {
  const fd = new FormData($("#drawer-form")), v = {};
  for (const [k, val] of fd.entries()) { if (k === "signs") continue; v[k] = String(val).trim(); }
  v.signs = fd.getAll("signs"); return v;
}
function updateLive() { const box = $("#live-review"); if (!box || !form?.def.live) return; box.innerHTML = form.def.live(values()).map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join(""); }
function showErrors(errs) {
  for (const el of $$("#drawer-form .error")) { el.hidden = true; el.textContent = ""; }
  for (const el of $$("#drawer-form [aria-invalid]")) el.removeAttribute("aria-invalid");
  let first = null;
  for (const [k, msg] of Object.entries(errs)) {
    const e = $("#e-" + k), input = $("#f-" + k);
    if (e) { e.textContent = msg; e.hidden = false; }
    if (input) { input.setAttribute("aria-invalid", "true"); input.setAttribute("aria-describedby", "e-" + k); first ||= input; }
    else first ||= $(`[data-field="${k}"] input`);
  }
  first?.focus();
}
document.addEventListener("submit", (ev) => {
  if (ev.target.id !== "drawer-form") return;
  ev.preventDefault();
  const v = values(), errs = form.def.validate ? form.def.validate(v) : {};
  if (Object.keys(errs).length) return showErrors(errs);
  const save = form.def.save; closeDrawer(); save(v);
});
document.addEventListener("input", (ev) => {
  if (!ev.target.closest("#drawer-form")) return;
  const inp = ev.target; if (inp.getAttribute("aria-invalid")) { inp.removeAttribute("aria-invalid"); const e = $("#e-" + inp.name); if (e) e.hidden = true; }
  updateLive();
});
document.addEventListener("change", (ev) => {
  if (ev.target.closest("#drawer-form")) {
    if (ev.target.name === "flock" && ["daily", "feed", "mortality", "harvest"].includes(form.kind)) return openForm(form.kind, { ...form.ctx, flock: ev.target.value });
    if (ev.target.name === "lot") return openForm("sale", { lot: ev.target.value });
    updateLive();
  }
  if (ev.target.matches("[data-task]")) {
    const id = ev.target.dataset.task, done = ev.target.checked;
    const t = F().tasks.find((x) => x.id === id); t.done = done; render();
    $(`[data-task="${id}"]`)?.focus();
  }
});

/* ------------------------------------------------------------------ menus */
let menuAnchor = null;
function openMenu(anchor, items) {
  closeMenu(); const m = $("#menu");
  m.innerHTML = items.map((it) => it === "-" ? "<hr>" : it.heading ? `<div class="menu-label">${it.heading}</div>` : it.html ? it.html
    : `<button type="button" role="${it.checked !== undefined ? "menuitemradio" : "menuitem"}" ${it.checked !== undefined ? `aria-checked="${it.checked}"` : ""}>${it.icon ? icon(it.icon) : ""}<span>${esc(it.label)}</span></button>`).join("");
  m.classList.remove("popover"); m.hidden = false;
  const btns = $$("button", m); btns.forEach((b, i) => { const it = items.filter((x) => x !== "-" && !x.heading && !x.html)[i]; b.addEventListener("click", () => { closeMenu(); it.run(); }); });
  place(m, anchor); menuAnchor = anchor; anchor.setAttribute("aria-expanded", "true"); btns[0]?.focus();
}
function place(m, anchor) {
  const r = anchor.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
  let left = r.right - w; if (r.left + w < innerWidth - 8 && r.left < innerWidth / 2) left = r.left;
  left = Math.max(8, Math.min(left, innerWidth - w - 8));
  let top = r.bottom + 6; if (top + h > innerHeight - 8) top = Math.max(8, r.top - h - 6);
  m.style.left = left + "px"; m.style.top = top + "px";
}
function closeMenu() { const m = $("#menu"); if (m.hidden) return; m.hidden = true; menuAnchor?.setAttribute("aria-expanded", "false"); const a = menuAnchor; menuAnchor = null; if (document.activeElement === document.body || m.contains(document.activeElement)) a?.focus(); }
$("#menu").addEventListener("keydown", (ev) => {
  const btns = $$("#menu button"), i = btns.indexOf(document.activeElement);
  if (ev.key === "ArrowDown") { ev.preventDefault(); btns[(i + 1) % btns.length]?.focus(); }
  if (ev.key === "ArrowUp") { ev.preventDefault(); btns[(i - 1 + btns.length) % btns.length]?.focus(); }
  if (ev.key === "Tab") closeMenu();
});
const recordItems = () => [
  { label: "Daily record", icon: "ops", run: () => openForm("daily", { flock: route().page === "animals" ? route().id : undefined }) },
  { label: "Feed used", icon: "feed", run: () => openForm("feed", { flock: route().id }) },
  { label: "Deaths and health", icon: "loss", run: () => openForm("mortality", { flock: route().id }) },
  "-",
  { label: "Purchase", icon: "cart", run: () => openForm("purchase") },
  { label: "Sale", icon: "sales", run: () => openForm("sale") },
  { label: "Prepare harvest", icon: "scale", run: () => openForm("harvest", { flock: route().id }) },
  "-",
  { label: "Start new flock", icon: "flock", run: () => openForm("newFlock") },
];
function rowMenuItems(kind, id) {
  if (kind === "flock") { const f = flockById(id); return [
    { label: "Open", icon: "eye", run: () => (location.hash = "#/animals/" + id) },
    { label: "Daily record", icon: "ops", run: () => openForm("daily", { flock: id }) },
    { label: "Feed used", icon: "feed", run: () => openForm("feed", { flock: id }) },
    { label: "Deaths and health", icon: "loss", run: () => openForm("mortality", { flock: id }) },
    ...(f.type === "Broiler" ? ["-", { label: "Prepare harvest", icon: "scale", run: () => openForm("harvest", { flock: id }) }] : [])]; }
  if (kind === "item") { const i = itemById(id); return [{ label: "Record purchase", icon: "cart", run: () => openForm("purchase", { item: id }) }, ...(i.group === "Feed" ? [{ label: "Record feed used", icon: "feed", run: () => openForm("feed", {}) }] : [])]; }
  if (kind === "sale") return [{ label: "Mark as paid", icon: "check", run: () => commit(`${id} marked as paid.`, (farm) => { farm.sales.find((s) => s.id === id).status = "Paid"; }) }];
  return [];
}
function openAlerts(anchor) {
  closeMenu(); const m = $("#menu"), al = alerts();
  m.innerHTML = `<div class="popover-head"><h2 style="font-size:14px">Alerts</h2>${al.length ? `<button type="button" class="button button-ghost button-sm" id="mark-read">Mark all as read</button>` : ""}</div>
    ${al.length ? `<ul class="list">${al.map((a) => `<li class="list-item"><span class="sev ${a.sev}"></span><div class="grow"><div class="title" style="${state.read.includes(a.id) ? "font-weight:400;color:var(--text-secondary)" : ""}">${esc(a.title)}</div><div class="sub">${esc(a.detail)}</div><button type="button" class="button button-ghost button-sm" style="margin-left:-10px" data-alert="${a.id}">${a.label}</button></div></li>`).join("")}</ul>` : `<div class="empty"><strong>No alerts</strong></div>`}`;
  m.classList.add("popover"); m.hidden = false; place(m, anchor); menuAnchor = anchor;
  $("#mark-read")?.addEventListener("click", () => { state.read = al.map((a) => a.id); closeMenu(); render(); toast("All alerts marked as read."); });
  for (const b of $$("[data-alert]", m)) b.addEventListener("click", () => { const a = al.find((x) => x.id === b.dataset.alert); state.read.push(a.id); closeMenu(); if (a.go) location.hash = a.go; else openForm(a.open[0], a.open[1]); render(); });
  ($("#mark-read") || $("[data-alert]", m))?.focus();
}

/* ------------------------------------------------------------------ search */
let results = [], sel = 0;
function searchIndex() {
  return [
    ...F().flocks.map((f) => ({ group: "Flocks", label: `${f.id} · ${f.type} · ${houseName(f.house)}`, kind: stage(f), run: () => (location.hash = "#/animals/" + f.id) })),
    ...F().customers.map((c) => ({ group: "Customers", label: c.name, kind: c.product === "eggs" ? "Eggs" : "Birds", run: () => (location.hash = "#/sales") })),
    ...F().items.map((i) => ({ group: "Inventory", label: i.name, kind: `${fmt(i.qty)} on hand`, run: () => { invTab = i.group; location.hash = "#/inventory"; render(); } })),
    ...NAV.flatMap(([, items]) => items.map(([id, text]) => ({ group: "Pages", label: text, kind: "Page", run: () => (location.hash = "#/" + id) }))),
    ...recordItems().filter((x) => x !== "-").map((x) => ({ group: "Actions", label: x.label, kind: "Record", run: x.run })),
  ];
}
function openSearch() { closeMenu(); lastFocus = document.activeElement; $("#search").classList.add("open"); $("#scrim").classList.add("open"); const i = $("#search-input"); i.value = ""; drawResults(""); i.focus(); }
function closeSearch() { if (!$("#search").classList.contains("open")) return; $("#search").classList.remove("open"); if (!$("#drawer").classList.contains("open")) $("#scrim").classList.remove("open"); lastFocus?.focus?.(); }
function drawResults(q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  results = searchIndex().filter((r) => words.every((w) => (r.label + " " + r.group).toLowerCase().includes(w))).slice(0, 14); sel = 0;
  let html = "", g = "";
  results.forEach((r, i) => { if (r.group !== g) { g = r.group; html += `<li class="group" role="presentation">${g}</li>`; }
    html += `<li role="presentation"><button type="button" role="option" id="opt-${i}" aria-selected="${i === sel}" data-result="${i}">${esc(r.label)}<span class="kind">${esc(r.kind)}</span></button></li>`; });
  $("#search-results").innerHTML = html || `<li class="empty"><strong>No results for "${esc(q)}"</strong>Try a flock number, customer or feed.</li>`;
  $("#search-input").setAttribute("aria-activedescendant", results.length ? "opt-0" : "");
}
function moveSel(d) { if (!results.length) return; sel = (sel + d + results.length) % results.length; $$("#search-results [role=option]").forEach((b, i) => b.setAttribute("aria-selected", i === sel)); $("#opt-" + sel).scrollIntoView({ block: "nearest" }); $("#search-input").setAttribute("aria-activedescendant", "opt-" + sel); }
function pick(i) { const r = results[i]; if (!r) return; closeSearch(); r.run(); }
$("#search-input").addEventListener("input", (e) => drawResults(e.target.value));
$("#search-input").addEventListener("keydown", (e) => { if (e.key === "ArrowDown") { e.preventDefault(); moveSel(1); } if (e.key === "ArrowUp") { e.preventDefault(); moveSel(-1); } if (e.key === "Enter") { e.preventDefault(); pick(sel); } });

/* ------------------------------------------------------------------ global events */
document.addEventListener("click", (ev) => {
  const t = ev.target.closest("[data-action],[data-open],[data-row-menu],[data-fill],[data-tab-set],[data-result],[data-sale-kind],[data-flock-type]");
  if (!t) { if (!ev.target.closest("#menu")) closeMenu(); return; }
  if (t.dataset.result !== undefined) return pick(Number(t.dataset.result));
  if (t.dataset.fill) { const i = $("#f-" + t.dataset.fill); i.value = t.dataset.value; i.dispatchEvent(new Event("input", { bubbles: true })); i.focus(); return; }
  if (t.dataset.saleKind) return openForm("sale", { kind: t.dataset.saleKind, eggs: t.dataset.saleKind === "eggs" });
  if (t.dataset.flockType) return openForm("newFlock", { type: t.dataset.flockType });
  if (t.dataset.tabSet) { const [k, v] = t.dataset.tabSet.split(":"); if (k === "animals") animalsTab = v; if (k === "flock") flockTab = v; if (k === "inv") invTab = v; render(); $(`[data-tab-set="${k}:${v}"]`)?.focus(); return; }
  if (t.dataset.rowMenu) { ev.stopPropagation(); if (menuAnchor === t) return closeMenu(); return openMenu(t, rowMenuItems(t.dataset.rowMenu, t.dataset.id)); }
  if (t.dataset.open) { ev.preventDefault(); return openForm(t.dataset.open, { flock: t.dataset.flock, item: t.dataset.item, lot: t.dataset.lot }); }
  const a = t.dataset.action;
  ev.preventDefault();
  if (a === "search") openSearch();
  if (a === "close") closeDrawer();
  if (a === "record-menu") { ev.stopPropagation(); menuAnchor === t ? closeMenu() : openMenu(t, recordItems()); }
  if (a === "alerts") { ev.stopPropagation(); menuAnchor === t ? closeMenu() : openAlerts(t); }
  if (a === "farm-menu") { ev.stopPropagation(); menuAnchor === t ? closeMenu() : openMenu(t, [{ heading: "Farms" }, ...Object.entries(state.farms).map(([id, f]) => ({ label: f.name, checked: id === state.farmId, run: () => { state.farmId = id; location.hash = "#/today"; render(); toast(`Switched to ${f.name}.`); } }))]); }
  if (a === "user-menu") { ev.stopPropagation(); menuAnchor === t ? closeMenu() : openMenu(t, [{ heading: "Farm owner (demo)" }, { label: "Settings", icon: "settings", run: () => (location.hash = "#/settings") }, { label: state.density === "compact" ? "Comfortable rows" : "Compact rows", icon: "menu", run: () => { state.density = state.density === "compact" ? "comfortable" : "compact"; render(); } }, "-", { label: "Reset prototype data", icon: "x", run: reset }]); }
  if (a === "more") openForm("more");
  if (a === "reset") reset();
  if (a === "density") { state.density = t.dataset.value; render(); }
  if (a === "toggle-integration") { const id = t.dataset.id, g = F().integrations.find((x) => x.id === id); commit(`${g.name} ${g.on ? "disconnected" : "connected"} (prototype).`, (farm) => { const x = farm.integrations.find((y) => y.id === id); x.on = !x.on; }); }
  if (a === "save-settings") {
    const name = $("#f-name").value.trim(); $("#e-name").hidden = !!name; $("#e-name").textContent = name ? "" : "Enter the farm name.";
    if (!name) { $("#f-name").setAttribute("aria-invalid", "true"); $("#f-name").focus(); return; }
    commit("Farm details saved.", (farm) => { farm.name = name; farm.parish = $("#f-parish").value; farm.units = $("#f-units").value; });
  }
});
$("#scrim").addEventListener("click", () => { closeSearch(); closeDrawer(); });
document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape") { if (!$("#menu").hidden) return closeMenu(); if ($("#search").classList.contains("open")) return closeSearch(); if (form) return closeDrawer(); }
  if (ev.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !form) { ev.preventDefault(); openSearch(); }
  if (ev.key === "Tab" && form) { const f = $$("#drawer button, #drawer input, #drawer select, #drawer textarea, #drawer a").filter((x) => !x.disabled && x.offsetParent); if (!f.length) return;
    if (ev.shiftKey && document.activeElement === f[0]) { ev.preventDefault(); f.at(-1).focus(); } else if (!ev.shiftKey && document.activeElement === f.at(-1)) { ev.preventDefault(); f[0].focus(); } }
});
addEventListener("resize", closeMenu);
addEventListener("scroll", closeMenu, true);
function reset() { state = seed(); undoSnap = null; animalsTab = "active"; flockTab = "overview"; invTab = "Feed"; location.hash = "#/today"; render(); toast("Prototype data reset."); }

/* ------------------------------------------------------------------ render */
const TITLES = { today: "Today", animals: "My animals", operations: "Operations", health: "Health", inventory: "Inventory", sales: "Sales", finances: "Finances", insights: "Insights", facilities: "Facilities", team: "Team", integrations: "Integrations", settings: "Settings" };
let lastRoute = "";
function render() {
  const { page, id } = route(), fn = PAGES[page] || PAGES.today;
  if (location.hash !== lastRoute) { if (!location.hash.startsWith("#/animals/")) flockTab = "overview"; }
  renderNav(PAGES[page] ? page : "today");
  $("#main").innerHTML = fn(id);
  document.title = `${id || TITLES[page] || "Today"} · Flockence prototype`;
}
addEventListener("hashchange", () => { closeMenu(); if (form?.kind === "more" || form?.kind === "help") closeDrawer(); render(); lastRoute = location.hash; $("#main").focus({ preventScroll: true }); scrollTo(0, 0); });
if (!location.hash) history.replaceState(null, "", "#/today");
render(); lastRoute = location.hash;
