/**
 * Retry keys (inventory fix 2). Every save that creates a farm event carries a key; a resend with the same key gets the
 * first record back, and the same key with different details is refused. Pure helpers; lib/submission.ts uses them.
 */
import { createHash } from "node:crypto";

/** The key format the app, offline sync and Oriya send: 8 to 80 letters, digits, "-", "_" or ":". */
export const SUBMISSION_KEY = /^[A-Za-z0-9_:-]{8,80}$/;

export function submissionKeyFrom(input) {
  const v = input && typeof input === "object" ? input.submissionId : undefined;
  return typeof v === "string" && SUBMISSION_KEY.test(v) ? v : null;
}

/** The same JSON in any key order gives the same text. */
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().filter((k) => value[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
  return JSON.stringify(value ?? null);
}

/** Fingerprint of a request's details, without the key itself (and without fields that change on every resend). */
export function payloadHash(input, ignore = []) {
  const copy = { ...(input ?? {}) };
  for (const k of ["submissionId", ...ignore]) delete copy[k];
  return createHash("sha256").update(canonical(copy)).digest("hex");
}

export const MISSING_KEY_MESSAGE = "This save is missing its retry key. Reload the page and try again.";
export const KEY_REUSED_MESSAGE = "This save was already recorded with different details. Reload the page to see it before saving again.";
