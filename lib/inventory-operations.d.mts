export type InventoryOperation = { key: string; label: string; href: string; path: string; movements?: boolean };
export declare const INVENTORY_OPERATIONS: InventoryOperation[];
export declare function visibleInventoryOperations(p?: { agridata?: boolean; role?: string }): InventoryOperation[];
export declare function currentInventoryOperation(pathname: string): string | null;
export type ProductStockRow = {
  product: string; unit: string; availableLots: number; available: number; reserved: number; condemnedLots: number;
  weightKg: number; lotsWithoutWeight: number; nearestUseBy: string | null; pastUseByLots: number;
};
export declare function stockByProduct(
  items: { product?: { name?: string; unit?: string } | null; quantity: unknown; weightKg?: unknown; status: string; useByDate?: string | null }[] | undefined,
  today: string,
): ProductStockRow[];
