export declare const EGG_GRADES: readonly string[];
export type LayerOperation = { key: string; label: string; href: string; path: string };
export declare const LAYER_OPERATIONS: LayerOperation[];
export declare function currentLayerOperation(pathname: string): string | null;
export type LooseStockRow = { grade: string; eggs: number; lots: number };
export type PackedStockRow = { grade: string; packSize: number; cartons: number; eggs: number; lots: number };
export declare function eggStockSummary(
  lots?: { grade: string; availableEggs: number }[],
  packedLots?: { grade: string; packSize: number; cartons: number }[],
): { loose: LooseStockRow[]; looseEggs: number; packed: PackedStockRow[]; packedCartons: number; packedEggs: number };
