export type HousingMode = "OPEN_SIDED_HOT" | "OPEN_SIDED_GOOD" | "CONTROLLED";
export type HeatAction = { text: string; page: string; source: string };
export type HeatGuidance = {
  mode: "HEAT_STRESS";
  housingMode: HousingMode;
  level: "ACT" | "WATCH" | "OK" | "UNKNOWN";
  reasons: string[];
  extraWaterPercent: number | null;
  actions: HeatAction[];
  note: string;
};
export const HEAT_SOURCE: string;
export const OPEN_SIDED_BROODING_ENDS_DAY: number;
export const WATER_RISE_PER_C: number;
export const WATER_BASE_C: number;
export const OPEN_SIDED_MAX_LIVE_KG: number;
export const HEAT_ACTIONS: ReadonlyArray<{ text: string; page: string }>;
export function extraWaterPercent(tempC: number | null | undefined): number | null;
export function usesHeatStressGuidance(input: { housingMode: string; ageDays: number | null | undefined }): boolean;
export function heatStressGuidance(input?: {
  housingMode: string; ageDays: number | null | undefined; tempC?: number | null; rh?: number | null;
  panting?: boolean; wingSpreading?: boolean; checkedRecently?: boolean; liveWeightKg?: number | null;
  densityKgM2?: number | null; heatAboveC?: number;
}): HeatGuidance | null;
