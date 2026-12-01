export const LIMITS: { fileBytes: number; entries: number; entryBytes: number; totalBytes: number };
export type Inflate = (data: Uint8Array, expectedSize: number) => Promise<Uint8Array>;
export function zipEntries(bytes: Uint8Array): Map<string, { method: number; size: number; data: Uint8Array }>;
export type Workbook = { sheetNames: string[]; sheet(name: string): Promise<Map<string, string>> };
export function readWorkbook(bytes: Uint8Array, inflateRaw: Inflate): Promise<Workbook>;
export function colName(index: number): string;
export function splitRef(ref: string): { col: string; row: number } | null;
export function browserInflateRaw(data: Uint8Array, expected: number): Promise<Uint8Array>;
