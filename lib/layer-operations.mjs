// Directive §43 (Production workspace), layer operations. The existing egg pages are grouped under one
// sub-navigation, and loose and packed egg stock are read from the records that already exist (graded egg lots and
// packed carton lots in inventory). Nothing here creates or changes a transaction.

export const EGG_GRADES = ["SMALL", "MEDIUM", "LARGE", "EXTRA_LARGE", "JUMBO", "UNGRADED"];

/** The §43 layer operations, in order, each pointing at the page that already does it. */
export const LAYER_OPERATIONS = [
  { key: "collection", label: "Egg collection & grading", href: "/layers#collection", path: "/layers" },
  { key: "packing", label: "Egg packing", href: "/layers/packing", path: "/layers/packing" },
  { key: "stock", label: "Loose & packed stock", href: "/layers/packing#egg-stock", path: "/layers/packing" },
  { key: "history", label: "Collection history", href: "/layers#history", path: "/layers" },
  { key: "indicators", label: "Production indicators", href: "/layers/performance", path: "/layers/performance" },
];

/** The operation a page opens on: the first one whose page it is. */
export function currentLayerOperation(pathname) {
  return LAYER_OPERATIONS.find((op) => op.path === pathname)?.key ?? null;
}

const count = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/**
 * Loose egg stock (graded lots not yet packed) by grade, and packed stock (carton lots still on hand) by grade and
 * carton size. Lots with nothing left are left out; unknown grades are ignored rather than guessed.
 * @param {{ grade: string, availableEggs: number }[]} lots
 * @param {{ grade: string, packSize: number, cartons: number }[]} packedLots
 */
export function eggStockSummary(lots = [], packedLots = []) {
  const loose = EGG_GRADES.map((grade) => {
    const rows = lots.filter((lot) => lot.grade === grade && count(lot.availableEggs) > 0);
    return { grade, eggs: rows.reduce((sum, lot) => sum + count(lot.availableEggs), 0), lots: rows.length };
  }).filter((row) => row.lots > 0);

  const groups = new Map();
  for (const lot of packedLots) {
    const size = Number(lot.packSize);
    const cartons = count(lot.cartons);
    if (!EGG_GRADES.includes(lot.grade) || !Number.isSafeInteger(size) || size < 1 || cartons === 0) continue;
    const key = lot.grade + "|" + size;
    const group = groups.get(key) ?? { grade: lot.grade, packSize: size, cartons: 0, eggs: 0, lots: 0 };
    group.cartons += cartons;
    group.eggs += cartons * size;
    group.lots += 1;
    groups.set(key, group);
  }
  const packed = [...groups.values()].sort((a, b) =>
    EGG_GRADES.indexOf(a.grade) - EGG_GRADES.indexOf(b.grade) || a.packSize - b.packSize);

  return {
    loose,
    looseEggs: loose.reduce((sum, row) => sum + row.eggs, 0),
    packed,
    packedCartons: packed.reduce((sum, row) => sum + row.cartons, 0),
    packedEggs: packed.reduce((sum, row) => sum + row.eggs, 0),
  };
}
