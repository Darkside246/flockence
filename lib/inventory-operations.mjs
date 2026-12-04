// Directive §45 (Inventory & supplies workspace). The existing inventory, supplier and movement pages are grouped
// under one sub-navigation, and current stock is summarised by product from the inventory records the page already
// loads. Nothing here creates or changes a record, and no cost total is worked out: the lot's cost basis is shown
// per lot as before, because the records do not say whether it is per lot or per unit.

/**
 * The §45 operations, in order. `movements` marks the ones on the Movements page, which (like the main menu) only
 * owners and supervisors see, and only when the server has bird and feed movements switched on.
 */
export const INVENTORY_OPERATIONS = [
  { key: "stock", label: "Current stock", href: "/inventory#stock", path: "/inventory" },
  { key: "by-product", label: "Stock by product", href: "/inventory#by-product", path: "/inventory" },
  { key: "cold-chain", label: "Storage & temperature", href: "/inventory#temperature", path: "/inventory" },
  { key: "suppliers", label: "Suppliers", href: "/suppliers", path: "/suppliers" },
  { key: "feed", label: "Feed store & counts", href: "/movements#feed", path: "/movements", movements: true },
  { key: "transfers", label: "Transfers", href: "/movements#transfers", path: "/movements", movements: true },
];

/** The operations this person can open. Same rule as the main menu's Movements item. */
export function visibleInventoryOperations({ agridata = false, role = "" } = {}) {
  const movements = Boolean(agridata) && (role === "OWNER" || role === "MANAGER");
  return INVENTORY_OPERATIONS.filter((op) => !op.movements || movements);
}

export function currentInventoryOperation(pathname) {
  return INVENTORY_OPERATIONS.find((op) => op.path === pathname)?.key ?? null;
}

const qty = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const r3 = (n) => Math.round(n * 1000) / 1000;
const dayOf = (value) => {
  if (!value) return null;
  const t = Date.parse(String(value));
  return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : null;
};

/**
 * One row per product and unit. Available is what can be sold or used now (status AVAILABLE); reserved is held for an
 * order. Condemned lots are counted separately and never added to available. Weight is the recorded total, with the
 * number of available lots that have none. The nearest use-by and the available lots already past it come from the
 * lots' own use-by dates; a lot without one is not guessed.
 * @param {{ product?: { name?: string, unit?: string } | null, quantity: unknown, weightKg?: unknown, status: string, useByDate?: string | null }[]} items
 * @param {string} today YYYY-MM-DD
 */
export function stockByProduct(items = [], today) {
  const groups = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    const name = item?.product?.name;
    if (!name) continue;
    const unit = item.product.unit || "";
    const key = name + "\u0000" + unit;
    const g = groups.get(key) ?? { product: name, unit, availableLots: 0, available: 0, reserved: 0, condemnedLots: 0, weightKg: 0, lotsWithoutWeight: 0, nearestUseBy: null, pastUseByLots: 0 };
    const amount = qty(item.quantity);
    if (item.status === "AVAILABLE" && amount > 0) {
      g.availableLots += 1;
      g.available = r3(g.available + amount);
      const kg = qty(item.weightKg);
      if (kg > 0) g.weightKg = r3(g.weightKg + kg); else g.lotsWithoutWeight += 1;
      const useBy = dayOf(item.useByDate);
      if (useBy) {
        if (today && useBy < today) g.pastUseByLots += 1;
        else if (!g.nearestUseBy || useBy < g.nearestUseBy) g.nearestUseBy = useBy;
      }
    } else if (item.status === "RESERVED" && amount > 0) {
      g.reserved = r3(g.reserved + amount);
    } else if (item.status === "CONDEMNED") {
      g.condemnedLots += 1;
    }
    groups.set(key, g);
  }
  return [...groups.values()]
    .filter((g) => g.availableLots > 0 || g.reserved > 0 || g.condemnedLots > 0)
    .sort((a, b) => b.pastUseByLots - a.pastUseByLots || a.product.localeCompare(b.product) || a.unit.localeCompare(b.unit));
}
