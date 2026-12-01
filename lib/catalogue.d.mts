export type Level = "FACT" | "CALCULATED" | "STATISTICAL" | "FORECAST";
export const LEVELS: Readonly<Record<Level, string>>;
export type Dataset = { id: string; name: string; grain: string; keys: string[]; unit: string; source: string; frequency: string; tables: string[]; quality: string[]; limitations: string[]; allowedUse: string };
export type Metric = { id: string; name: string; level: Level; unit: string; inputs: string[]; formula: string; version: number };
export const DATASETS: readonly Dataset[];
export const METRICS: readonly Metric[];
export const METRIC_IDS: string[];
export function metric(id: string): Metric | null;
export function catalogueProblems(): string[];
