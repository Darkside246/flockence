import type { BirdEvent, HeadCount } from "./farm-engine.mjs";
export const FLOCK_DAY_VERSION: number;
export const HOT_DAY_C: number;
export function offsetMinutes(offset: string): number;
export function farmDay(at: Date | string, minutes: number): string;
export function dailyReadings(readings: Array<Record<string, unknown> & { at: Date | string }>, minutes: number, field: string): Map<string, { n: number; min: number; max: number; mean: number }>;
export type FlockDay = {
  day: string; liveBirds: number | null; deaths: number; feedIssuedKg: number | null; feedEatenKg: number | null; waterL: number | null; avgWeightKg: number | null;
  houseTempMinC: number | null; houseTempMaxC: number | null; houseHumidityMean: number | null; houseReadings: number;
  outsideTempMaxC: number | null; outsideTempMeanC: number | null; outsideHumidityMean: number | null; outsideReadings: number; hotDay: boolean | null;
};
export function buildFlockDays(p: {
  initialBirds: number; events?: BirdEvent[]; headCounts?: HeadCount[]; from: Date | string; to: Date | string;
  deaths?: Array<{ date: Date | string; quantity: number }>; feedDays?: Array<{ date: string; issuedKg: number; eatenKg: number | null; status: string }>;
  water?: Array<{ date: Date | string; litres: number | null }>; weights?: Array<{ date: Date | string; avgKg: number }>;
  house?: Array<{ at: Date | string; temperatureC: unknown; humidityPercent: unknown }>; outside?: Array<{ at: Date | string; tempC: unknown; humidityPercent: unknown }>; offset?: string;
}): FlockDay[];
export function hotDayComparison(days: FlockDay[]): { status: "MISSING" | "CALCULATED"; hotDays: number; otherDays: number; hotRate?: number | null; otherRate?: number | null; note: string };
