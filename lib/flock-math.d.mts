export function livabilityPercent(p: { joined: number; losses: number | null }): number | null;
export type WeightUniformity =
  | { ok: true; status: "CALCULATED"; birds: number; meanKg: number; sdKg: number; cvPercent: number; uniformityPercent: number; basis: string }
  | { ok: false; status: "MISSING" | "UNVERIFIED"; note: string };
export function weightUniformity(weightsKg: number[]): WeightUniformity;
