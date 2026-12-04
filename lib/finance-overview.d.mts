export declare const FINANCE_PERIODS: { key: string; label: string }[];
export declare function periodRange(period: string, today: string): { from: string; to: string } | null;
export type FinanceSummary = {
  sales: { count: number; totalMinor: number; liveBirdsMinor: number; productsMinor: number; notItemisedMinor: number; paidMinor: number; unpaidMinor: number };
  openOrders: { count: number; totalMinor: number };
  costs: { feedMinor: number; beddingMinor: number; chicksMinor: number; expensesMinor: number; slaughterMinor: number; transportMinor: number; totalMinor: number };
  household: { count: number; estimatedValueMinor: number; cashReceivedMinor: number };
  resultMinor: number;
  gaps: { key: string; count: number; text: string }[];
  complete: boolean;
};
export declare function summariseFinance(input?: {
  sales?: { orderStatus: string; totalMinor: number; amountPaidMinor: number; items?: { totalMinor: number; liveBirds: boolean }[] }[];
  feedPurchases?: { quantityBags: unknown; unitCostMinor: number }[];
  bedding?: { quantity: unknown; unitCostMinor: number }[];
  chicks?: { initialChicks: number; chickCostMinor: number }[];
  expenses?: { amountMinor: number }[];
  slaughter?: { slaughterCostMinor: number }[];
  transport?: { actualCashMinor: number }[];
  household?: { estimatedValueMinor: number; cashReceivedMinor: number }[];
}): FinanceSummary;
