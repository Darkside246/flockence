// Directive §44 (Health & biosecurity workspace). The existing health and Farm Vision pages are grouped under one
// sub-navigation, and the withdrawal checks are shown per flock. Nothing here creates or changes a record, and no
// model provider, prompt or automatic record behaviour is touched.

/** The §44 health operations, in order, each pointing at the page or tab that already does it. */
export const HEALTH_OPERATIONS = [
  { key: "overview", label: "Health overview & cases", href: "/health#overview", path: "/health" },
  { key: "new", label: "New health problem", href: "/health#new", path: "/health" },
  { key: "treatments", label: "Treatments", href: "/health#treatments", path: "/health" },
  { key: "tests", label: "Tests", href: "/health#tests", path: "/health" },
  { key: "withdrawal", label: "Withdrawal checks", href: "/health#withdrawal", path: "/health" },
  { key: "vision", label: "Farm Vision", href: "/vision", path: "/vision" },
  { key: "reports", label: "Vision reports", href: "/vision/reports", path: "/vision/reports" },
];

export const HEALTH_TABS = ["overview", "new", "treatments", "tests"];

/** The Health tab a link opens. Withdrawal checks are a section of the overview. */
export function healthTabForHash(hash) {
  const h = String(hash ?? "").replace(/^#/, "");
  if (HEALTH_TABS.includes(h)) return h;
  if (h === "withdrawal") return "overview";
  return null;
}

/** The operation a page or tab is: on /health the open tab, elsewhere the page. */
export function currentHealthOperation(pathname, tab) {
  if (pathname === "/health") return HEALTH_TABS.includes(tab) ? tab : null;
  return HEALTH_OPERATIONS.find((op) => op.path === pathname)?.key ?? null;
}

/**
 * The first day the rule no longer blocks: a day is blocked while the clearance instant is after that day's start, so a
 * clearance at midnight clears that day, and one later in the day clears the next day.
 */
export function firstClearDay(iso) {
  const t = typeof iso === "string" ? Date.parse(iso) : NaN;
  if (!Number.isFinite(t)) return null;
  const midnight = Math.floor(t / 86_400_000) * 86_400_000;
  return new Date(t === midnight ? midnight : midnight + 86_400_000).toISOString().slice(0, 10);
}
const daysBetween = (from, to) => Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / 86_400_000);

/**
 * Group the day's withdrawal blockers (from the server's withdrawal rule) by flock. A flock is held until its last
 * treatment clears; a treatment with no clearance date holds it until someone reviews it, so that flock is listed
 * first and has no "clears on" date. Farm-wide treatments form their own group.
 * @param {{ treatmentId: string, batchId: string | null, batchName: string | null, productName: string, clearsAt: string | null }[]} blockers
 * @param {string} today YYYY-MM-DD
 */
export function withdrawalChecks(blockers = [], today) {
  const groups = new Map();
  for (const b of Array.isArray(blockers) ? blockers : []) {
    if (!b || !b.productName) continue;
    const key = b.batchId ?? "__farm";
    const group = groups.get(key) ?? { batchId: b.batchId ?? null, name: b.batchId ? (b.batchName ?? "Flock") : "Farm-wide", treatments: [], openEnded: false, clearsOn: null, daysLeft: null };
    const clearsOn = firstClearDay(b.clearsAt);
    group.treatments.push({ id: b.treatmentId, productName: b.productName, clearsOn, daysLeft: clearsOn && today ? Math.max(0, daysBetween(today, clearsOn)) : null });
    if (!clearsOn) group.openEnded = true;
    else if (!group.clearsOn || clearsOn > group.clearsOn) group.clearsOn = clearsOn;
    groups.set(key, group);
  }
  const rows = [...groups.values()].map((g) => {
    if (g.openEnded) return { ...g, clearsOn: null, daysLeft: null };
    return { ...g, daysLeft: g.clearsOn && today ? Math.max(0, daysBetween(today, g.clearsOn)) : null };
  });
  return rows.sort((a, b) =>
    Number(b.openEnded) - Number(a.openEnded) || String(b.clearsOn ?? "").localeCompare(String(a.clearsOn ?? "")) || a.name.localeCompare(b.name));
}
