export type Provenance = "SELF_REPORTED" | "DOCUMENT_ATTACHED" | "PARTNER_MATCHED" | "AI_PROPOSED_CONFIRMED" | "CALCULATED";
export type VoidableEntity = "MortalityEvent" | "FeedPurchase" | "FeedUsage";
export type VoidRefusal = "NOT_VOIDABLE" | "BAD_ID" | "DAILY_CHECK" | "REASON";
export const PROVENANCE: Provenance[];
export const VOIDABLE: VoidableEntity[];
export function madeByDailyCheck(entity: string, id: string): boolean;
export function voidReason(value: unknown): string | null;
export function snapshotOf(row: Record<string, unknown> | null | undefined): Record<string, unknown>;
export function voidRefusal(entity: string, id: unknown, reason: unknown): VoidRefusal | null;
