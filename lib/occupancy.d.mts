export const UNASSIGNED: string;
export type OccupancyFlock = { id: string; name: string; kind: "Layer" | "Broiler"; birds: number };
export type OccupancyRow = { name: string; saved: boolean; birds: number; flocks: OccupancyFlock[]; notCounted: { id: string; name: string; kind: string }[]; warnings: string[]; complete: boolean };
export type OccupancyInputFlock = { id: string; name: string; status: string; productionType?: string | null; species?: string; placementHouse?: string | null; liveBirdCount: number | null; houses?: { name: string; birds: number }[] | null; houseWarning?: string | null };
export function penOccupancy(pens: { name: string }[], flocks: OccupancyInputFlock[]): OccupancyRow[];
export function occupancyFor(occupancy: OccupancyRow[], penName: string): OccupancyRow | null;
export function flockLocation(flock: { placementHouse?: string | null; liveBirdCount?: number | null; houses?: { name: string; birds: number }[] | null }): string | null;
