export type HeatWatch = { enabled: boolean; hotStart: string; hotEnd: string; triggerC: number | null; source: "HOUSE" | "OUTSIDE" | "EITHER"; everyMinutes: number; extraPerDay: number };
export type HeatStatus = { active: boolean; reason: "TEMPERATURE" | "HOT_HOURS" | null; tempC: number | null; where: "house" | "outside" | null };
export const HEAT_INTERVAL_MINUTES: number[];
export const HEAT_DEFAULTS: Readonly<HeatWatch>;
export function normaliseHeatWatch(input: unknown): { ok: true; heat: HeatWatch } | { ok: false; error: string };
export function heatStatus(heat: HeatWatch | null | undefined, clock: string, house?: number | null, outside?: number | null): HeatStatus;
export function heatIntervalMinutes(heat: HeatWatch, minIntervalHours?: number): number;
export function heatFocus(status: HeatStatus): string;
export function heatChecksPerDay(heat: HeatWatch | null | undefined, cameras: number, minIntervalHours?: number): number;
