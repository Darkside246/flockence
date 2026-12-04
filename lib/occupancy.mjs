// House and pen occupancy from the flock records (directive §42). There is no separate housing population to type:
// each active flock's birds are split by house by the flock ledger (birdBalance → houses), and this only groups them.
// A flock whose records do not add up is listed as "not counted", never as 0 birds.

const keyOf = (name) => (typeof name === "string" ? name.trim().toLowerCase() : "");
export const UNASSIGNED = "Not assigned to a house";
const ACTIVE = new Set(["ACTIVE", "PLANNED"]);

/**
 * @param {{ name: string }[]} pens saved pens (any order)
 * @param {{ id: string, name: string, status: string, productionType?: string|null, species?: string, placementHouse?: string|null,
 *   liveBirdCount: number|null, houses?: { name: string, birds: number }[] | null, houseWarning?: string|null }[]} flocks
 */
export function penOccupancy(pens, flocks) {
  const rows = new Map();
  const row = (name, saved) => {
    const k = keyOf(name) || keyOf(UNASSIGNED);
    if (!rows.has(k)) rows.set(k, { name: name || UNASSIGNED, saved, birds: 0, flocks: [], notCounted: [], warnings: [] });
    const r = rows.get(k);
    if (saved) r.saved = true;
    return r;
  };
  for (const p of pens ?? []) if (keyOf(p.name)) row(p.name.trim(), true);
  for (const f of flocks ?? []) {
    if (!ACTIVE.has(f.status)) continue;
    const layer = f.productionType === "LAYER" || String(f.species ?? "").toUpperCase() === "LAYER";
    const kind = layer ? "Layer" : "Broiler";
    if (f.liveBirdCount == null || !Array.isArray(f.houses)) {
      // The split is unknown: show the flock against its placement house, without a number.
      row(f.placementHouse?.trim() || UNASSIGNED, false).notCounted.push({ id: f.id, name: f.name, kind });
      continue;
    }
    const split = f.houses.reduce((sum, h) => sum + (Number.isSafeInteger(h.birds) ? h.birds : 0), 0);
    const countNote = split !== f.liveBirdCount
      ? `${f.name}: the split by house follows the recorded events (${split.toLocaleString("en-US")} birds); the latest head count gives ${f.liveBirdCount.toLocaleString("en-US")}.`
      : null;
    for (const h of f.houses) {
      if (!Number.isSafeInteger(h.birds) || h.birds === 0) continue;
      const r = row(h.name === UNASSIGNED ? UNASSIGNED : h.name, false);
      r.birds += h.birds;
      r.flocks.push({ id: f.id, name: f.name, kind, birds: h.birds });
      for (const w of [f.houseWarning, countNote]) if (w && !r.warnings.includes(w)) r.warnings.push(w);
    }
  }
  const list = [...rows.values()].map((r) => ({ ...r, complete: r.notCounted.length === 0 }));
  // Saved pens first (in the order given), then houses named on flocks but not saved as pens, then "not assigned".
  const order = new Map((pens ?? []).map((p, i) => [keyOf(p.name), i]));
  return list.sort((a, b) => {
    const rank = (r) => (keyOf(r.name) === keyOf(UNASSIGNED) ? 2 : r.saved ? 0 : 1);
    return rank(a) - rank(b) || (order.get(keyOf(a.name)) ?? 0) - (order.get(keyOf(b.name)) ?? 0) || a.name.localeCompare(b.name);
  });
}

/** The occupancy row for one pen name, or null when nothing is housed there. */
export function occupancyFor(occupancy, penName) {
  const k = keyOf(penName);
  return (occupancy ?? []).find((r) => keyOf(r.name) === k) ?? null;
}

/** Where a flock is, in words: "House 1" or "House 1 (40), House 2 (60)". Null when not known. */
export function flockLocation(flock) {
  if (!Array.isArray(flock?.houses) || flock.liveBirdCount == null) return flock?.placementHouse?.trim() || null;
  const held = flock.houses.filter((h) => Number.isSafeInteger(h.birds) && h.birds > 0);
  if (!held.length) return flock.placementHouse?.trim() || null;
  if (held.length === 1) return held[0].name;
  return held.map((h) => `${h.name} (${h.birds.toLocaleString("en-US")})`).join(", ");
}
