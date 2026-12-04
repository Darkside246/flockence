// Directive §43 (Production workspace), broiler operations. The existing broiler work stays on Farm operations; this
// names it in the §43 groups and summarises each flock's harvests from the slaughter records that already exist.
// Nothing here creates or changes a transaction, and no new formula is introduced: only counts and recorded weights.

/** The §43 broiler operations, in order. `tab` is the Farm operations tab each one lives on. */
export const BROILER_OPERATIONS = [
  { key: "growth", label: "Growth", href: "#records-growth", tab: "records" },
  { key: "harvesting", label: "Harvesting & slaughter records", href: "#harvest-slaughter", tab: "harvest" },
  { key: "processing", label: "Processing & outputs", href: "#harvest-processing", tab: "harvest" },
  { key: "food-safety", label: "Food safety", href: "#harvest-food-safety", tab: "harvest" },
  { key: "history", label: "Production history", href: "#harvest-history", tab: "harvest" },
  { key: "byproducts", label: "By-products", href: "#byproducts", tab: "byproducts" },
  { key: "transport", label: "Transport", href: "#transport", tab: "transport" },
];

/** The tab a link opens: the tab itself, or the tab a section belongs to ("harvest-history" is on "harvest"). */
export function opsTabForHash(hash, tabIds) {
  const h = String(hash ?? "").replace(/^#/, "");
  if (!h) return null;
  return tabIds.find((id) => h === id || h.startsWith(id + "-")) ?? null;
}

const whole = (value) => {
  const n = Number(value ?? 0);
  return Number.isSafeInteger(n) && n >= 0 ? n : 0;
};
const kg = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
};
const day = (value) => String(value ?? "").slice(0, 10);
const round3 = (n) => Math.round(n * 1000) / 1000;

/**
 * One row per flock: harvests, the birds sent and what happened to them, and the recorded live and dressed weights.
 * Weights are totals of what was recorded, with the number of harvests that had none, so a gap is visible rather than
 * filled in. A harvest whose birds do not add up (sent ≠ slaughtered + condemned + dead on arrival + rejected) is
 * counted in `unreconciled`.
 */
export function broilerHarvestHistory(events = []) {
  const flocks = new Map();
  for (const e of Array.isArray(events) ? events : []) {
    if (!e?.batchId) continue;
    const row = flocks.get(e.batchId) ?? {
      batchId: e.batchId, batchName: e.batch?.name ?? "Flock", harvests: 0, firstDate: day(e.date), lastDate: day(e.date),
      sent: 0, slaughtered: 0, condemned: 0, deadOnArrival: 0, rejected: 0,
      liveKg: 0, liveKgMissing: 0, dressedKg: 0, dressedKgMissing: 0, unreconciled: 0,
    };
    const sent = whole(e.sentQuantity), slaughtered = whole(e.slaughtered), condemned = whole(e.condemned);
    const doa = whole(e.deadOnArrival), rejected = whole(e.rejected);
    row.harvests += 1;
    if (day(e.date) < row.firstDate) row.firstDate = day(e.date);
    if (day(e.date) > row.lastDate) row.lastDate = day(e.date);
    row.sent += sent; row.slaughtered += slaughtered; row.condemned += condemned; row.deadOnArrival += doa; row.rejected += rejected;
    if (slaughtered + condemned + doa + rejected !== sent) row.unreconciled += 1;
    const live = kg(e.liveWeightKg), dressed = kg(e.dressedWeightKg);
    if (live === null) row.liveKgMissing += 1; else row.liveKg = round3(row.liveKg + live);
    if (dressed === null) row.dressedKgMissing += 1; else row.dressedKg = round3(row.dressedKg + dressed);
    flocks.set(e.batchId, row);
  }
  return [...flocks.values()].sort((a, b) => b.lastDate.localeCompare(a.lastDate) || a.batchName.localeCompare(b.batchName));
}
