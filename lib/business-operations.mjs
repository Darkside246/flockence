// Directive §46 (Business & finances workspace). The existing Finances page is grouped under one sub-navigation, and
// its records are shown as one transaction history. Nothing here creates or changes a record, and nothing is totalled:
// each list the server sends is capped, so a sum would be a guess (§46: do not fabricate from incomplete records).

/** The §46 operations, in order, each pointing at the section that already does it. */
export const BUSINESS_OPERATIONS = [
  { key: "overview", label: "Financial overview", href: "/finances#overview" },
  { key: "feed", label: "Feed purchases", href: "/finances#feed" },
  { key: "expense", label: "Expenses", href: "/finances#expense" },
  { key: "sale", label: "Sales", href: "/finances#sale" },
  { key: "household", label: "Household use", href: "/finances#household" },
  { key: "orders", label: "Orders", href: "/finances#orders" },
  { key: "history", label: "Transaction history", href: "/finances#history" },
  { key: "profitability", label: "Profitability", href: "/reports#profitability" },
];

/** How many rows each list endpoint returns at most (app/api/feed, expenses, sales; household is not capped). */
export const SOURCE_LIMITS = { feed: 50, expenses: 100, sales: 100, household: Infinity };

const day = (value) => {
  const t = Date.parse(String(value ?? ""));
  return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : null;
};
const int = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

/** What kind of sale: live birds, products, or both (§46 keeps live bird sales and product sales distinct). */
export function saleKind(items) {
  const rows = Array.isArray(items) ? items : [];
  const live = rows.some((i) => i?.liveBirds === true);
  const products = rows.some((i) => i?.liveBirds !== true);
  if (live && products) return "SALE_MIXED";
  return live ? "SALE_LIVE_BIRDS" : "SALE_PRODUCTS";
}

/**
 * One history, newest first. Money out is a feed purchase (bags × cost per bag, as the dashboard works it out) or an
 * expense; money in is a completed sale, with what was paid. Open orders are listed without moving money, and
 * cancelled orders are left out. Household use is listed with its estimated value but moves no money
 * and is never revenue. When a capped list came back full, older rows from the other lists are dropped so that the
 * history has no silent gaps; `since` says how far back it is complete.
 */
export function transactionHistory({ feed = [], expenses = [], sales = [], household = [] } = {}) {
  const list = (x) => (Array.isArray(x) ? x : []);
  const sources = { feed: list(feed), expenses: list(expenses), sales: list(sales), household: list(household) };
  let since = null;
  for (const [name, rows] of Object.entries(sources)) {
    if (rows.length > 0 && rows.length >= SOURCE_LIMITS[name]) {
      const oldest = rows.map((r) => day(r.date)).filter(Boolean).sort()[0];
      if (oldest && (!since || oldest > since)) since = oldest;
    }
  }
  const rows = [];
  for (const f of sources.feed) rows.push({ id: "feed:" + f.id, date: day(f.date), kind: "FEED_PURCHASE", label: `${f.feedType ?? "Feed"} · ${int(f.quantityBags)} bag${int(f.quantityBags) === 1 ? "" : "s"}`, detail: f.supplier?.name ?? null, flow: "out", amountMinor: Math.round(int(f.quantityBags) * int(f.unitCostMinor)) });
  for (const e of sources.expenses) rows.push({ id: "expense:" + e.id, date: day(e.date), kind: "EXPENSE", label: e.description || e.category || "Expense", detail: e.category ?? null, flow: "out", amountMinor: int(e.amountMinor) });
  for (const s of sources.sales) {
    // Revenue is completed sales only: an open WhatsApp/AURA order moves no money yet, and a cancelled one never will.
    if (s.orderStatus === "CANCELLED") continue;
    const total = int(s.totalMinor), paid = int(s.amountPaidMinor);
    if (s.orderStatus && s.orderStatus !== "COMPLETED") {
      rows.push({ id: "sale:" + s.id, date: day(s.date), kind: "ORDER_OPEN", label: (list(s.items).map((i) => i.description).filter(Boolean).join(", ")) || "Order", detail: "Not completed: " + String(s.orderStatus).replaceAll("_", " ").toLowerCase(), flow: "none", amountMinor: total });
      continue;
    }
    rows.push({ id: "sale:" + s.id, date: day(s.date), kind: saleKind(s.items), label: (list(s.items).map((i) => i.description).filter(Boolean).join(", ")) || "Sale", detail: paid >= total ? "Paid" : paid > 0 ? "Part paid" : "Not paid", flow: "in", amountMinor: total, paidMinor: paid });
  }
  for (const h of sources.household) rows.push({ id: "household:" + h.id, date: day(h.date), kind: "HOUSEHOLD", label: `${h.batch?.name ?? "Farm"} · ${int(h.quantity)} ${h.liveBirds ? "live bird" + (int(h.quantity) === 1 ? "" : "s") : "item" + (int(h.quantity) === 1 ? "" : "s")}`, detail: "Not revenue", flow: "none", amountMinor: int(h.estimatedValueMinor) });
  const kept = rows.filter((r) => r.date && (!since || r.date >= since));
  kept.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  return { since, rows: kept };
}
