export const SUBMISSION_KEY: RegExp;
export function submissionKeyFrom(input: unknown): string | null;
export function canonical(value: unknown): string;
export function payloadHash(input: unknown, ignore?: string[]): string;
export const MISSING_KEY_MESSAGE: string;
export const KEY_REUSED_MESSAGE: string;
