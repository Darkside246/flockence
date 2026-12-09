export const SAVE_MODES: readonly ["ADD", "EDIT"];
export type SaveMode = "ADD" | "EDIT";
export function changedFields(before: Record<string, unknown> | null | undefined, after: Record<string, unknown> | null | undefined): Record<string, [unknown, unknown]> | null;
export function combineWeights(a: { quantity: number; avgWeightKg: number }, b: { quantity: number; avgWeightKg: number }): { quantity: number; avgWeightKg: number };
export function mergeWeight(existing: { quantity: number; avgWeightKg: number } | null, entered: { quantity: number; avgWeightKg: number }, mode: SaveMode | null): { value: { quantity: number; avgWeightKg: number } | null; conflict: boolean; action: "CREATE" | "ADD" | "EDIT" | null };
export const CHECK_READINGS: Readonly<Record<string, string>>;
export type CheckConflict = { field: string; label: string; recorded: unknown; entered: unknown };
export function mergeDailyCheck(
  existing: Record<string, unknown> | null,
  entered: { temperatureC?: number | null; humidityPercent?: number | null; ammoniaPpm?: number | null; litterCondition?: string | null; waterLiters?: number | null; waterFromMeter?: boolean; feedKg?: number | null; avgWeightKg?: number | null; weightSampleQuantity?: number | null; pantingObserved?: boolean; wingSpreadingObserved?: boolean; notes?: string | null },
  mode: SaveMode | null,
  options?: { clear?: string[] },
): { values: { temperatureC: number | null; humidityPercent: number | null; ammoniaPpm: number | null; litterCondition: string | null; waterLiters: number | null; feedKg: number | null; avgWeightKg: number | null; weightSampleQuantity: number | null; pantingObserved: boolean; wingSpreadingObserved: boolean; notes: string | null }; conflicts: CheckConflict[]; keptOut: Record<string, unknown> };
