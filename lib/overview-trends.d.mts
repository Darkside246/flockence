export type TrendPoint = { weekEnding: string; value: number | null };
export const TREND_WEEKS: number;
export const TREND_FOR_CARD: Record<string, "liveAll" | "liveBroilers" | "liveLayers" | "eggs" | "feedInStore" | "losses">;
export function liveTrend<F extends { id: string; layer: boolean; startDate: Date | string }>(flocks: F[], liveAt: (flock: F, asOf: Date) => number | null, today: Date | string, weeks?: number): { liveAll: TrendPoint[]; liveBroilers: TrendPoint[]; liveLayers: TrendPoint[] };
export function feedStoreTrend(purchases: { date: Date | string; kg: number }[], usage: { date: Date | string; issuedKg: number; returnedKg: number | null }[], today: Date | string, weeks?: number): TrendPoint[];
export function eggsTrend(collections: { date: Date | string; totalEggs: number }[], today: Date | string, weeks?: number): TrendPoint[];
export function lossesTrend(deaths: { date: Date | string; quantity: number }[], today: Date | string, weeks?: number): TrendPoint[];
export function trendSummary(points: TrendPoint[] | null | undefined): { first: TrendPoint & { value: number }; last: TrendPoint & { value: number }; change: number; weeks: number } | null;
export function trendLabel(seriesKey: string, points: TrendPoint[] | null | undefined): string | null;
