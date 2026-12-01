export const LIVE_DISPOSITIONS: Array<"LIVE_SALE" | "HOUSEHOLD">;
export const REJECTION_REASONS: string[];
export const REJECTED_DISPOSITIONS: Array<"RETURNED_TO_FARM" | "DESTROYED_AT_FACILITY" | "SOLD_ELSEWHERE">;
export const DISCREPANCY_REASONS: string[];
export const TRANSFER_STATUSES: string[];
export function newTransferReference(bytes?: Uint8Array): string;
export function validTransferReference(ref: unknown): boolean;
export function feedToKg(quantity: unknown, unit: unknown): { kg: number; enteredQuantity: number; enteredUnit: string } | null;
export function slaughterOutcome(p: { sent: number; slaughtered: number; condemned?: number; deadOnArrival?: number; rejected?: number; rejectionReason?: string | null; rejectedDisposition?: string | null }):
  { ok: true; accepted: number; unaccounted: number; returnedToFarm: number } | { ok: false; error: string };
export function transferReceipt(p: { sent: number; received: number; reason?: string | null; kind?: "BIRDS" | "FEED" }):
  { ok: true; status: "RECEIVED" | "PARTIAL" | "REJECTED"; short: number; deadOnArrival: number; returnedToSender: number; unresolved: number } | { ok: false; error: string };
export type StoreMovement = { kind: "PURCHASE" | "TRANSFER_IN" | "ISSUED" | "RETURNED" | "TRANSFER_OUT"; kg: number; at: string | Date };
export function storeReconciliation(p: { opening: { kg: number; at: string | Date } | null; closing: { kg: number; at: string | Date } | null; movements?: StoreMovement[] }): {
  status: "RECONCILED" | "NOT_RECONCILED"; reason?: string; bookKg: number | null; varianceKg: number | null; openingKg?: number; closingKg?: number;
  purchasedKg?: number; transferredInKg?: number; issuedKg?: number; returnedKg?: number; transferredOutKg?: number; basis?: string;
};
export function countNeedsReason(bookKg: number | null | undefined, countedKg: number): boolean;
export type LineageLeg = { batchId?: string; existingBatchId?: string | null; name?: string; quantity: number };
export function lineageCheck(p: { kind: string; sources: LineageLeg[]; targets: LineageLeg[] }): { ok: true; total: number } | { ok: false; error: string };
