// Directive §46 financial overview: what was sold and what was spent in a period, from the authoritative records, on a
// cash basis. Pure, so the money rules are tested; lib/finance-overview-data.ts loads the rows (uncapped, farm-scoped).
//
// Rules (§46):
// - Revenue is completed sales only. Open orders are shown apart; cancelled orders are left out.
// - Live bird sales and product sales stay distinct.
// - Household use is never revenue: shown apart, with any cash the household handed over, and left out of the result.
// - Each cost comes from one table, so nothing is counted twice: feed purchases, bedding purchases, chicks placed,
//   expenses, slaughter charges and transport cash. Feed used, stock value and allocations belong to the economic
//   (per-flock) view on Reports, not here.
// - A record with a missing price is listed as a gap, and the result is then marked incomplete rather than presented
//   as a profit.

export const FINANCE_PERIODS = [
  { key: "this-month", label: "This month" },
  { key: "last-month", label: "Last month" },
  { key: "last-30-days", label: "Last 30 days" },
  { key: "this-year", label: "This year" },
];

const OPEN_ORDER = ["NEW", "CONFIRMED", "PREPARING", "READY", "OUT_FOR_DELIVERY"];
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

/** The calendar days a period covers, inclusive, for the farm's today (YYYY-MM-DD). Unknown periods are refused. */
export function periodRange(period, today) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(today ?? ""))) return null;
  const [y, m] = today.split("-").map(Number);
  switch (period) {
    case "this-month": return { from: `${today.slice(0, 7)}-01`, to: today };
    case "last-month": {
      const start = Date.UTC(m === 1 ? y - 1 : y, m === 1 ? 11 : m - 2, 1);
      return { from: iso(start), to: iso(Date.UTC(y, m - 1, 1) - 86_400_000) };
    }
    case "last-30-days": return { from: iso(Date.parse(today + "T00:00:00Z") - 29 * 86_400_000), to: today };
    case "this-year": return { from: `${y}-01-01`, to: today };
    default: return null;
  }
}

const n = (value) => {
  const x = Number(value);
  return Number.isFinite(x) ? x : 0;
};
const sum = (rows, pick) => rows.reduce((total, row) => total + pick(row), 0);
const list = (x) => (Array.isArray(x) ? x : []);

/**
 * @param {{
 *   sales?: { orderStatus: string, totalMinor: number, amountPaidMinor: number, items?: { totalMinor: number, liveBirds: boolean }[] }[],
 *   feedPurchases?: { quantityBags: unknown, unitCostMinor: number }[],
 *   bedding?: { quantity: unknown, unitCostMinor: number }[],
 *   chicks?: { initialChicks: number, chickCostMinor: number }[],
 *   expenses?: { amountMinor: number }[],
 *   slaughter?: { slaughterCostMinor: number }[],
 *   transport?: { actualCashMinor: number }[],
 *   household?: { estimatedValueMinor: number, cashReceivedMinor: number }[],
 * }} input
 */
export function summariseFinance(input = {}) {
  const allSales = list(input.sales);
  const completed = allSales.filter((s) => s.orderStatus === "COMPLETED" || s.orderStatus == null);
  const open = allSales.filter((s) => OPEN_ORDER.includes(s.orderStatus));

  const liveBirdsMinor = sum(completed, (s) => sum(list(s.items).filter((i) => i.liveBirds === true), (i) => n(i.totalMinor)));
  const productsMinor = sum(completed, (s) => sum(list(s.items).filter((i) => i.liveBirds !== true), (i) => n(i.totalMinor)));
  const salesTotal = sum(completed, (s) => n(s.totalMinor));
  const paid = sum(completed, (s) => Math.min(n(s.amountPaidMinor), n(s.totalMinor)));

  const feedPurchases = list(input.feedPurchases), bedding = list(input.bedding), chicks = list(input.chicks);
  const costs = {
    feedMinor: Math.round(sum(feedPurchases, (f) => n(f.quantityBags) * n(f.unitCostMinor))),
    beddingMinor: Math.round(sum(bedding, (b) => n(b.quantity) * n(b.unitCostMinor))),
    chicksMinor: sum(chicks, (c) => n(c.initialChicks) * n(c.chickCostMinor)),
    expensesMinor: sum(list(input.expenses), (e) => n(e.amountMinor)),
    slaughterMinor: sum(list(input.slaughter), (s) => n(s.slaughterCostMinor)),
    transportMinor: sum(list(input.transport), (t) => n(t.actualCashMinor)),
  };
  const costsTotal = Object.values(costs).reduce((a, b) => a + b, 0);

  const gaps = [];
  const gap = (key, count, text) => { if (count > 0) gaps.push({ key, count, text }); };
  gap("chick-price", chicks.filter((c) => n(c.initialChicks) > 0 && n(c.chickCostMinor) <= 0).length, "flock(s) placed with no chick price");
  gap("feed-price", feedPurchases.filter((f) => n(f.unitCostMinor) <= 0).length, "feed purchase(s) with no price");
  gap("bedding-price", bedding.filter((b) => n(b.unitCostMinor) <= 0).length, "bedding purchase(s) with no price");
  gap("sale-items", completed.filter((s) => n(s.totalMinor) > 0 && list(s.items).length === 0).length, "sale(s) with no items, so not split into live birds or products");

  const household = list(input.household);
  return {
    sales: {
      count: completed.length,
      totalMinor: salesTotal,
      liveBirdsMinor,
      productsMinor,
      notItemisedMinor: salesTotal - liveBirdsMinor - productsMinor,
      paidMinor: paid,
      unpaidMinor: salesTotal - paid,
    },
    openOrders: { count: open.length, totalMinor: sum(open, (s) => n(s.totalMinor)) },
    costs: { ...costs, totalMinor: costsTotal },
    household: { count: household.length, estimatedValueMinor: sum(household, (h) => n(h.estimatedValueMinor)), cashReceivedMinor: sum(household, (h) => n(h.cashReceivedMinor)) },
    resultMinor: salesTotal - costsTotal,
    gaps,
    complete: gaps.length === 0,
  };
}
