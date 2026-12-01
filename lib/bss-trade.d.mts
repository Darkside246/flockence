import type { Workbook } from "./xlsx-reader.mjs";
export const BSS_SOURCE: { source: string; dataset: string; title: string; sourceUrl: string };
export const ISO3: Readonly<Record<string, string>>;
export type OfficialRow = Record<"TIME_PERIOD" | "SERIES_CODE" | "SERIES_LABEL" | "MEASURE" | "UNIT" | "OBS_VALUE" | "REF_AREA" | "PARTNER_AREA" | "OBS_STATUS" | "NOTE", string>;
export function bssPeriod(cells: Map<string, string>): string | null;
export function bssMonthlyTrade(book: Workbook): Promise<{ period: string; rows: OfficialRow[]; notes: string[]; error?: undefined } | { error: string; period?: undefined; rows?: undefined; notes?: undefined }>;
export function toOfficialCsv(rows: OfficialRow[]): string;
export const BSS_LICENCE_HINT: string;
