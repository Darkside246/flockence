export type FarmProduction = { broilers: boolean; layers: boolean };
export function flockKind(batch: { productionType?: string | null; species?: string | null } | null | undefined): "layers" | "broilers" | null;
export function farmProduction(operation: string | null | undefined, currentFlocks?: { productionType?: string | null; species?: string | null }[]): FarmProduction;
export function operationFromProfile(value: string | null | undefined): string | null;
