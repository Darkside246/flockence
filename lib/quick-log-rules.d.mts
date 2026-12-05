export type QuickLogFlock = { id: string; name: string; productionType: "BROILER" | "LAYER" | null; status?: string; house?: string | null };
export type QuickLogEntry = {
  type: "MORTALITY" | "EGGS" | "FEED" | "WEIGHT" | "EXPENSE";
  date: string;
  flockId: string | null;
  status: "PROPOSED";
  source: "rules" | "ai";
  text: string;
  missing: string[];
  [field: string]: unknown;
};
export function toNumber(token: unknown): number | null;
export function matchFlock(text: string, flocks: QuickLogFlock[], productionType?: "BROILER" | "LAYER" | null): string | null;
export function parseFarmNote(text: string, ctx: { today: string; flocks?: QuickLogFlock[]; feeds?: { id: string; name: string }[] }): { entries: QuickLogEntry[]; unparsed: string[]; notes: string[] };
export function noteDate(text: string, today: string): string;
export function saleableFromProposal(p: { totalEggs?: number | null; brokenEggs?: number; crackedEggs?: number; dirtyEggs?: number; floorEggs?: number; rejectedEggs?: number } | null | undefined): number | null;
