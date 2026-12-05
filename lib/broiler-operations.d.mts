export type BroilerOperation = { key: string; label: string; href: string; tab: string };
export declare const BROILER_OPERATIONS: BroilerOperation[];
export declare function opsTabForHash(hash: string | null | undefined, tabIds: readonly string[]): string | null;
export type HarvestEvent = {
  batchId: string; date: string; batch?: { name: string } | null;
  sentQuantity: number; slaughtered: number; condemned?: number; deadOnArrival?: number; rejected?: number;
  liveWeightKg?: number | string | null; dressedWeightKg?: number | string | null;
};
export type FlockHarvestRow = {
  batchId: string; batchName: string; harvests: number; firstDate: string; lastDate: string;
  sent: number; slaughtered: number; condemned: number; deadOnArrival: number; rejected: number;
  liveKg: number; liveKgMissing: number; dressedKg: number; dressedKgMissing: number; unreconciled: number;
};
export declare function broilerHarvestHistory(events?: HarvestEvent[]): FlockHarvestRow[];
