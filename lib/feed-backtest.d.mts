export type FeedRecord = { date: string; kg: number };
export type FeedScore = { cases: number; maeKg: number; mapePct: number; biasPct: number; shortByOver10Pct: number };
export type FeedMethods = { current: FeedScore | null; recordedDays: FeedScore | null; trend: FeedScore | null };
export declare const FEED_BACKTEST_VERSION: string;
export declare const FEED_FORECAST_VERSION: string;
export declare const MIN_FEED_CASES: number;
export declare const FEED_HORIZONS: readonly number[];
export declare function dailyNet(records: FeedRecord[]): Map<number, number>;
export declare function currentFeedForecast(days: Map<number, number>, today: number, ahead: number): number;
export declare function recordedDaysForecast(days: Map<number, number>, today: number, ahead: number): number | null;
export declare function trendFeedForecast(days: Map<number, number>, today: number, ahead: number): number | null;
export declare function backtestFeedFlock(records: FeedRecord[]): { ahead: number; gapsBefore: number; actualKg: number; currentKg: number; recordedKg: number | null; trendKg: number | null }[];
export declare function backtestFeed(flocks: { id: string; production: "BROILER" | "LAYER"; records: FeedRecord[] }[]): {
  version: string; flocks: number; flocksUsed: number; overall: FeedMethods; groups: Record<string, FeedMethods>;
  gaps: { cases: number; current: FeedScore | null; recordedDays: FeedScore | null };
  verdict: { decision: "NOT_ENOUGH_HISTORY" | "CURRENT_BEST" | "CANDIDATE_BETTER"; text: string; best?: string };
};
