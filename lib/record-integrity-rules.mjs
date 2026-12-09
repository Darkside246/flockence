// Record integrity (AgriData milestone 1a). Pure, so the rules are tested without a database.

/** Where a record came from. Self-reported is never treated as verified. */
export const PROVENANCE = ["SELF_REPORTED", "DOCUMENT_ATTACHED", "PARTNER_MATCHED", "AI_PROPOSED_CONFIRMED", "CALCULATED"];

/**
 * How a record reached Flockence (inventory fix 3), kept in `channel` beside `createdByUserId` on the core record tables.
 * WEB a form; OFFLINE synced from the offline queue; DAILY_CHECK saved with the daily flock check; QUICK_LOG proposed from
 * a typed or spoken note and checked by the person; OPERATOR_WHATSAPP an Operator Mode / WhatsApp order; ORIYA Oriya's
 * own finding; DEVICE a sensor or camera; IMPORT a file import; SYSTEM made by Flockence itself (a reversal, a copy).
 */
export const RECORD_CHANNELS = ["WEB", "OFFLINE", "DAILY_CHECK", "QUICK_LOG", "OPERATOR_WHATSAPP", "ORIYA", "DEVICE", "IMPORT", "SYSTEM"];

/** What a page may say about itself (header x-flockence-entry): only Quick log, with or without a checked AI reading. */
export function entrySource(header) {
  if (header === "quick-log-ai") return { channel: "QUICK_LOG", provenance: "AI_PROPOSED_CONFIRMED" };
  if (header === "quick-log") return { channel: "QUICK_LOG", provenance: null };
  return { channel: "WEB", provenance: null };
}

/** Records that can be cancelled (voided) and moved to VoidedRecord. */
export const VOIDABLE = ["MortalityEvent", "FeedPurchase", "FeedUsage"];

/** Records written by a daily flock check are changed on that check, never cancelled on their own. */
export function madeByDailyCheck(entity, id) {
  const s = String(id);
  if (entity === "FeedUsage") return s.startsWith("daily:");
  if (entity === "MortalityEvent") return s.startsWith("daily-died:") || s.startsWith("daily-culled:");
  return false;
}

/** A reason is required: 3 to 300 characters, trimmed. Null when it is missing or too short. */
export function voidReason(value) {
  const text = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  return text.length >= 3 ? text.slice(0, 300) : null;
}

/** The record as JSON: Decimals as strings, dates as ISO text, so it can be read back exactly. */
export function snapshotOf(row) {
  const out = {};
  for (const [key, value] of Object.entries(row ?? {})) {
    if (value instanceof Date) out[key] = value.toISOString();
    else if (value && typeof value === "object" && typeof value.toFixed === "function" && typeof value.toString === "function") out[key] = value.toString();
    else if (typeof value === "bigint") out[key] = value.toString();
    else out[key] = value ?? null;
  }
  return out;
}

/** Why a record cannot be cancelled, or null when it can. */
export function voidRefusal(entity, id, reason) {
  if (!VOIDABLE.includes(entity)) return "NOT_VOIDABLE";
  if (typeof id !== "string" || !/^[A-Za-z0-9:_-]{1,128}$/.test(id)) return "BAD_ID";
  if (madeByDailyCheck(entity, id)) return "DAILY_CHECK";
  if (!voidReason(reason)) return "REASON";
  return null;
}
