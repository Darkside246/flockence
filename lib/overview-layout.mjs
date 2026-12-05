// Farm overview (directive §40): the order of the sections and the choice of key figures.
// Pure, so the hierarchy and the "never invent a figure" rules are tested without a browser.

/**
 * The §40 hierarchy. Every dashboard section id appears exactly once, so no existing capability is dropped.
 * `collapse` (owner, 4 Dec 2026): "never" stays open (what needs attention must not be hidden); "open" can be closed and
 * starts open; "closed" can be opened and starts closed. A person's own choice is remembered on their device.
 */
export const OVERVIEW_TIERS = [
  { id: "top", heading: null, sections: ["hero", "kpis"] },
  { id: "attention", heading: "Needs attention", hint: "Warnings, the action queue and today's records.", collapse: "never", sections: ["alerts", "actions", "briefing", "round"] },
  { id: "production", heading: "Production", hint: "Broilers and layers, kept apart.", collapse: "open", sections: ["production"] },
  { id: "flocks", heading: "Active flocks", hint: "Where each flock is in its cycle.", collapse: "open", sections: ["timeline"] },
  {
    id: "details", heading: "Farm details", hint: "Supporting information, grouped. Open a group when you need it.", collapse: "never", sections: [],
    groups: [
      // Owner, 4 Dec 2026: cameras sit with the house temperature, so conditions and pictures are seen at one glance.
      // Open to start; a closed group still loads nothing.
      { id: "conditions", heading: "House conditions and cameras", hint: "Temperature, humidity and air in each house, the cameras and sensors, then the outside weather", collapse: "open", sections: ["environment", "cameras", "money:weather"] },
      { id: "supplies", heading: "Feed and money", hint: "When to buy feed, and where the money is", collapse: "closed", sections: ["procurement", "money:economics"] },
      { id: "work", heading: "Farm work", hint: "Tasks and quick actions", collapse: "closed", sections: ["tasks", "quickhub"] },
      { id: "records", heading: "Records at a glance", hint: "Recorded figures and the production loop", collapse: "closed", sections: ["flow:data", "flow:mortality", "loop"] },
    ],
  },
];

/**
 * A block is one card on the page. "money:weather" is the weather card of the owner's "money" section:
 * the part before ":" is the section id the owner shows or hides in Settings.
 */
export const sectionOf = (block) => block.split(":")[0];

/** Every block in page order. */
export function overviewBlocks() {
  const out = [];
  for (const t of OVERVIEW_TIERS) {
    out.push(...t.sections);
    for (const g of t.groups ?? []) out.push(...g.sections);
  }
  return out;
}

/** Every section id the tiers place. */
export function placedSections() {
  return new Set(overviewBlocks().map(sectionOf));
}

const NOT_KNOWN = "—";
const known = (v) => typeof v === "number" && Number.isFinite(v);
const count = (v) => (known(v) ? Math.round(v).toLocaleString("en-US") : NOT_KNOWN);
const money = (minor) => (known(minor) ? new Intl.NumberFormat("en-BB", { style: "currency", currency: "BBD" }).format(minor / 100) : NOT_KNOWN);
const kg = (v) => (known(v) ? `${Math.round(v).toLocaleString("en-US")} kg` : NOT_KNOWN);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * Four to six key figures from the dashboard data, chosen by what the farm keeps.
 * A missing figure shows "—" (not known), never 0. Layer cards appear only when the farm has layer flocks.
 * @param {Record<string, any> | null} d dashboard data
 */
export function overviewKpis(d) {
  if (!d) return [];
  const broilerFlocks = d.activeBroilerFlocks ?? 0;
  const layerFlocks = d.activeLayerFlocks ?? 0;
  const gaps = Array.isArray(d.liveBirdsUnavailable) ? d.liveBirdsUnavailable.length : 0;
  const gapNote = gaps ? ` · ${plural(gaps, "flock", "flocks")} not counted: records do not add up` : "";
  const cards = [];

  if (broilerFlocks === 0 && layerFlocks === 0) {
    cards.push({ id: "live", icon: "bird", label: "Live birds", value: count(d.liveBirds), foot: "No active flocks" + gapNote, href: "/batches" });
  } else {
    if (broilerFlocks > 0) cards.push({ id: "broilers", icon: "bird", label: "Live broilers", value: count(d.liveBroilerBirds), foot: plural(broilerFlocks, "meat flock", "meat flocks") + " active" + gapNote, href: "/batches" });
    if (layerFlocks > 0) {
      cards.push({ id: "layers", icon: "eggs", label: "Live layers", value: count(d.liveLayerBirds), foot: plural(layerFlocks, "egg flock", "egg flocks") + " active" + (broilerFlocks > 0 ? "" : gapNote), href: "/layers" });
      const eggs = d.eggsToday;
      cards.push({ id: "eggs", icon: "eggs", label: "Eggs collected today", value: count(eggs?.total), foot: eggs && known(eggs.total) ? `${count(eggs.saleable)} saleable · ${plural(eggs.collections, "collection", "collections")}` : "No collection recorded today", href: "/layers" });
    }
  }

  const store = d.feedInStoreKg;
  cards.push({ id: "feed", icon: "flock", label: "Feed in store", value: kg(store), foot: known(store) ? (store < 0 ? "More put out than bought: check feed purchases" : "Bought − put out + taken back") : "Feed records unavailable", href: "/inventory" });
  cards.push({ id: "mortality", icon: "pulse", label: "Mortality", value: known(d.mortalityRate) ? `${(d.mortalityRate * 100).toFixed(1)}%` : NOT_KNOWN, foot: known(d.mortalityCount) ? `${count(d.mortalityCount)} recorded losses` : "Losses not known", href: "/operations" });
  cards.push({ id: "profit", icon: "money", label: "Economic profit", value: money(d.economicProfit), foot: "From recorded sales and costs", href: "/finances" });
  return cards.slice(0, 6);
}
