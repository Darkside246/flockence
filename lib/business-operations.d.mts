export type BusinessOperation = { key: string; label: string; href: string };
export declare const BUSINESS_OPERATIONS: BusinessOperation[];
export declare const SOURCE_LIMITS: { feed: number; expenses: number; sales: number; household: number };
export type TransactionKind = "FEED_PURCHASE" | "EXPENSE" | "SALE_LIVE_BIRDS" | "SALE_PRODUCTS" | "SALE_MIXED" | "ORDER_OPEN" | "HOUSEHOLD";
export declare function saleKind(items: { liveBirds?: boolean }[] | undefined): "SALE_LIVE_BIRDS" | "SALE_PRODUCTS" | "SALE_MIXED";
export type TransactionRow = { id: string; date: string; kind: TransactionKind; label: string; detail: string | null; flow: "in" | "out" | "none"; amountMinor: number; paidMinor?: number };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export declare function transactionHistory(p?: { feed?: any[]; expenses?: any[]; sales?: any[]; household?: any[] }): { since: string | null; rows: TransactionRow[] };
