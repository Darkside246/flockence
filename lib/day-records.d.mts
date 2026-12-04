export type DaySummary = {
  losses: { died: number; culled: number; entries: number };
  feed: { kg: number; entries: number };
  eggs: { total: number | null; entries: number };
  weights: { entries: number };
};
export function summarizeDay(rows?: {
  losses?: { quantity: number | string; kind?: string | null }[];
  feed?: { quantityKg: number | string | { toString(): string } }[];
  eggs?: { totalEggs: number }[];
  weights?: unknown[];
}): DaySummary;
export function dayRecordsNotice(summary: DaySummary | null | undefined, type: "MORTALITY" | "FEED" | "EGGS" | "WEIGHT" | "DAILY_CHECK" | string, date?: string): string | null;
