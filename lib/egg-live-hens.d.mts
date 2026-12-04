export function ledgerHensOnDate(
  ledger: { balance?: { ok?: boolean; live?: number | null; error?: string | null } } | null | undefined,
  dateText?: string | null,
): { ok: true; live: number } | { ok: false; error: string };
