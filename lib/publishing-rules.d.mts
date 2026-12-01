export const METHODOLOGY_VERSION: string;
export type Rules = { minFarms: number; dominanceShare: number; publicationDelayDays: number };
export const DEFAULT_RULES: Readonly<Rules>;
export type DatasetKey = "FLOCK_POPULATION" | "MORTALITY" | "FEED" | "SLAUGHTER" | "SALES_PRICES" | "FARM_PROFILE";
export const DATASETS: Readonly<Record<DatasetKey, string>>;
export const DATASET_KEYS: DatasetKey[];
export type Figure = {
  metric: string; unit: string; periodStart: string; periodEnd: string; label: "PARTICIPANTS"; methodologyVersion: string;
  rules: Rules; contributingFarms: number; farmsWithoutData: number;
  published: boolean; value: number | null; reason: null | "DELAY" | "TOO_FEW_FARMS" | "DOMINANT_FARM"; detail: string | null;
};
export function aggregateFigure(p: { metric: string; unit: string; periodStart: string; periodEnd: string; contributions?: Array<{ farmId: string; value: unknown }>; rules?: Partial<Rules>; now?: Date }): Figure;
export function publicationAllowed(periodEnd: string | Date, now?: Date, delayDays?: number): { allowed: boolean; from: string | null };
export function programmeRules(input?: Partial<Rules>): Rules;
export function cleanDatasets(list: unknown): DatasetKey[];
export function consentCovers(consent: { datasets: string[]; grantedAt: Date | string; expiresAt?: Date | string | null; withdrawnAt?: Date | string | null } | null | undefined, dataset: string, at?: Date): boolean;
