export const BUCKET_MINUTES: number;
export const MAX_ROWS_PER_REQUEST: number;
export const TEMP_RANGE_C: readonly [number, number];
export type CsvDevice = "SWITCHBOT" | "OTHER";
export const CSV_DEVICES: readonly CsvDevice[];
export type CsvRow = { local: string; c: number; rh: number | null };
export function bucketOf(stamp: string, minutes?: number): string | null;
export function parseThermometerCsv(text: string):
  | { ok: true; rows: CsvRow[]; read: number; skipped: number; first: string; last: string; fahrenheit: boolean; device: CsvDevice }
  | { ok: false; error: string };
export function sensorFromFileName(name: string): string;
export function farmLocalToUtc(local: string, timeZone: string): Date | null;
