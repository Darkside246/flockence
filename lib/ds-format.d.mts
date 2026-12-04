export const NOT_KNOWN: string;
export const NOT_KNOWN_LABEL: string;
export function formatNumber(value: number | null | undefined, options?: { unit?: string; digits?: number; locale?: string }): string;
export function formatDate(value: string | Date | null | undefined, locale?: string): string;
export function formatDateTime(value: string | Date | null | undefined, locale?: string): string;
export function isNotKnown(value: unknown): boolean;
