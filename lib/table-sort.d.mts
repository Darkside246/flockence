export type SortDirection = "asc" | "desc";
export type SortState = { key: string; direction: SortDirection } | null;
export type SortValue = string | number | Date | null | undefined;
export declare function isUnknown(v: unknown): boolean;
export declare function compareKnown(a: unknown, b: unknown): number;
export declare function sortRows<Row>(rows: Row[], value: (row: Row) => unknown, direction: SortDirection): Row[];
export declare function nextSort(current: SortState, key: string, first: SortDirection): { key: string; direction: SortDirection };
export declare function ariaSort(current: SortState, key: string): "ascending" | "descending" | undefined;
