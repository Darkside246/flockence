export type ActivityRole = "OWNER" | "MANAGER" | "WORKER";
export type Activity = {
  id: string;
  label: string;
  group: string;
  mode: "here" | "page";
  entry?: "MORTALITY" | "EGGS" | "FEED" | "WEIGHT" | "EXPENSE";
  href?: string;
  roles: readonly ActivityRole[];
  only?: "LAYER" | "BROILER";
};
export const GROUPS: readonly (readonly [id: string, label: string])[];
export const ACTIVITIES: readonly Activity[];
export function activitiesFor(session: { role?: string | null } | null | undefined, farm?: { productionTypes?: (string | null)[] }): { id: string; label: string; items: Activity[] }[];
export function lossPreview(liveBirds: number | null | undefined, quantity: unknown): { ok: boolean; liveBirds: number; after: number | null; message: string } | null;
export function feedPreview(storeKg: number | null | undefined, amount: unknown, unit: string, bagKg: number | null | undefined): { kg: number; storeKg: number; after: number; short: boolean; message: string } | null;
