export type WeekValue = { weekEnding: string; value: number | null };
export function weekBuckets(today: Date | string, weeks?: number): { from: number; to: number; weekEnding: string }[];
export function sumByWeek<T extends { date: Date | string }>(rows: T[], value: (row: T) => unknown, today: Date | string, weeks?: number, empty?: number | null): WeekValue[];
export type LayerWeek = { weekEnding: string; rate: number | null; eggs: number | null; saleable: number | null };
export function layerWeeks(collections: { date: Date | string; totalEggs: number; saleableEggs: number; liveHens: number }[], today: Date | string, weeks?: number): { rows: LayerWeek[]; bestWeekEnding: string | null; bestRate: number | null };
export function monthRanges(today: Date | string, months?: number): { from: string; to: string; label: string }[];
export type XY = { x: number; y: number };
export function broilerWeightSeries(f: { origin: Date | string; weights: { date: Date | string; avgWeightKg: unknown }[]; targetKg?: unknown; projectedDate?: Date | string | null }): { recorded: XY[]; forecast: XY[]; targetKg: number | null };
