export type IntelligenceOperation = { key: string; label: string; href: string; access?: "farm-data" | "agridata" };
export const INTELLIGENCE_OPERATIONS: IntelligenceOperation[];
export const FARM_DATA_ROLES: string[];
export function visibleIntelligenceOperations(session: { role?: string | null; agridata?: boolean | null } | null | undefined): IntelligenceOperation[];
export function performanceViewForHash(hash: string | null | undefined): "broilers" | "layers";
export function currentIntelligenceOperation(pathname: string, hash: string | null | undefined): string | null;
