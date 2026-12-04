export const LAYING_WEEKS: number;
export type LayingWeek = { weekEnding: string; days: number; eggs: number | null; saleable: number | null; rate: number | null; feedKg: number | null; feedKgPerDozen: number | null; losses: number };
export function layingWeeks(input: {
  collections?: { date: Date | string; totalEggs: number; saleableEggs: number; liveHens: number }[];
  feed?: { date: Date | string; kg: number }[];
  losses?: { date: Date | string; quantity: number }[];
  today: Date | string; weeks?: number;
}): LayingWeek[];
export function layingSummary(rows: LayingWeek[]): { latest: LayingWeek | null; best: LayingWeek | null; eggs12w: number | null; losses12w: number; weeksRecorded: number };
