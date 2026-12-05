export const MAX_AGE_AT_PURCHASE_WEEKS: number;
export type FlockAgeSource = "HATCH_DATE" | "PURCHASE_AGE_ESTIMATE" | "PURCHASE_DATE_ESTIMATE" | "START_DATE";
export function resolveFlockAge(input: { hatchDate: Date | null; purchaseDate: Date | null; ageAtPurchaseWeeks?: unknown }): { hatchDate: Date | null; source: FlockAgeSource; error?: string };
export function ageAtPurchaseWeeks(hatchDate: Date | string | null | undefined, purchaseDate: Date | string | null | undefined): number | null;
