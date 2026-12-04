export type HealthOperation = { key: string; label: string; href: string; path: string };
export declare const HEALTH_OPERATIONS: HealthOperation[];
export declare const HEALTH_TABS: string[];
export declare function firstClearDay(iso: string | null | undefined): string | null;
export declare function healthTabForHash(hash: string | null | undefined): string | null;
export declare function currentHealthOperation(pathname: string, tab?: string): string | null;
export type WithdrawalBlockerRow = { treatmentId: string; batchId: string | null; batchName: string | null; productName: string; clearsAt: string | null };
export type WithdrawalCheck = {
  batchId: string | null; name: string; openEnded: boolean; clearsOn: string | null; daysLeft: number | null;
  treatments: { id: string; productName: string; clearsOn: string | null; daysLeft: number | null }[];
};
export declare function withdrawalChecks(blockers: WithdrawalBlockerRow[] | undefined, today: string): WithdrawalCheck[];
