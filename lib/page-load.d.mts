export function loadList<T = any>(url: string, what: string, fetchImpl?: typeof fetch): Promise<T[]>;
export function loadStatus(records: unknown, error: string | null | undefined): "loading" | "ready" | "failed";
