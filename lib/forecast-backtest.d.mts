export type GrowthSample = { ageDays: number; kg: number };
export type BacktestCase = { originAgeDays: number; ageDays: number; aheadDays: number; actualKg: number; forecastKg: number; rangeKg: [number, number] | null; baselineKg: number | null; gainTrendKg: number | null; model: string };
export type BacktestErrors = { cases: number; maeForecastKg: number; maeBaselineKg: number; mapeForecastPct: number; mapeBaselinePct: number; rangeCoveragePct: number | null; forecastCloserPct: number; skill: number | null; maeGainTrendKg: number; mapeGainTrendPct: number; gainTrendSkill: number | null };
export declare const BACKTEST_VERSION: string;
export declare const MIN_CASES: number;
export declare const HORIZONS: readonly (readonly [number, number])[];
export declare function naiveGrowth(samples: GrowthSample[], atAgeDays: number): number | null;
export declare function gainTrendGrowth(samples: GrowthSample[], atAgeDays: number): number | null;
export declare function backtestFlock(samples: GrowthSample[], opts?: { maxAheadDays?: number }): BacktestCase[];
export declare function backtestGrowth(flocks: { id: string; samples: GrowthSample[] }[], opts?: { maxAheadDays?: number }): {
  version: string; flocks: number; flocksUsed: number; overall: BacktestErrors | null;
  byHorizon: ({ days: string } & (BacktestErrors | { cases: 0 }))[];
  verdict: { decision: "NOT_ENOUGH_HISTORY" | "FORECAST_BETTER" | "BASELINE_BETTER"; text: string; candidate?: string };
};
