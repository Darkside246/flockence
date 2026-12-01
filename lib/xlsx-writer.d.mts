export const STYLE: Readonly<{ normal: 0; header: 1; integer: 2; decimal2: 3; note: 4; title: 5; wrap: 6; decimal1: 7; bold: 8 }>;
export type Cell = string | number | null | undefined | { v: string | number | null; s?: number };
export type Sheet = { name: string; rows: Cell[][]; widths?: number[]; freezeRows?: number; autoFilterRow?: number };
export function columnName(index: number): string;
export function sheetNames(names: string[]): string[];
export function writeXlsx(sheets: Sheet[], meta?: { title?: string; creator?: string; created?: Date }): Uint8Array;
export function crc32(bytes: Uint8Array): number;
export function zipStore(entries: Array<[string, Uint8Array]>, when?: Date): Uint8Array;
