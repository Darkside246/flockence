// Loads the rows for the §46 financial overview: every record in the period for this farm, no row cap, only the fields
// the summary needs. The money rules are in lib/finance-overview.mjs.
import { prisma } from "./prisma";
import { currentFarmId } from "./operations";
import { summariseFinance } from "./finance-overview.mjs";

export async function financeOverview(from: string, to: string) {
  const farmId = currentFarmId();
  const date = { gte: new Date(from + "T00:00:00.000Z"), lt: new Date(Date.parse(to + "T00:00:00.000Z") + 86_400_000) };
  const [sales, feedPurchases, bedding, chicks, expenses, slaughter, transport, household] = await Promise.all([
    prisma.sale.findMany({ where: { farmId, recordStatus: "ACTUAL", date }, select: { orderStatus: true, totalMinor: true, amountPaidMinor: true, items: { select: { totalMinor: true, liveBirds: true } } } }),
    prisma.feedPurchase.findMany({ where: { farmId, date }, select: { quantityBags: true, unitCostMinor: true } }),
    prisma.beddingPurchase.findMany({ where: { OR: [{ farmId }, { farmId: null, batch: { farmId } }], date }, select: { quantity: true, unitCostMinor: true } }),
    prisma.batch.findMany({ where: { farmId, recordStatus: "ACTUAL", startDate: date }, select: { initialChicks: true, chickCostMinor: true } }),
    prisma.expense.findMany({ where: { farmId, recordStatus: "ACTUAL", date }, select: { amountMinor: true } }),
    prisma.slaughterEvent.findMany({ where: { batch: { farmId }, date }, select: { slaughterCostMinor: true } }),
    prisma.transportationExpense.findMany({ where: { farmId, date }, select: { actualCashMinor: true } }),
    prisma.householdConsumption.findMany({ where: { batch: { farmId }, date }, select: { estimatedValueMinor: true, cashReceivedMinor: true } }),
  ]);
  return {
    from, to,
    ...summariseFinance({
      sales: sales.map((s) => ({ ...s, orderStatus: String(s.orderStatus) })),
      feedPurchases: feedPurchases.map((f) => ({ quantityBags: Number(f.quantityBags), unitCostMinor: f.unitCostMinor })),
      bedding: bedding.map((b) => ({ quantity: Number(b.quantity), unitCostMinor: b.unitCostMinor })),
      chicks, expenses, slaughter, transport, household,
    }),
  };
}
