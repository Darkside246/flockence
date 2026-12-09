export type Snap = { at: string; boxes: number[][]; count: number };
export type StillBird = { where: string; box: number[]; snaps: number; minutes: number };
export const SNAPS_KEPT: number;
export const BOXES_PER_SNAP: number;
export const MAX_AGE_HOURS: number;
export function addSnap(history: Snap[] | null | undefined, snap: { at: string | Date; boxes: number[][]; count?: number }): Snap[];
export function stillAcrossSnaps(history: Snap[], options?: { minSnaps?: number; minMinutes?: number; sameIou?: number; minMovedShare?: number }): StillBird[];
export function countDrop(history: Snap[], options?: { share?: number; min?: number }): { now: number; before: number } | null;
export function snapNote(history: Snap[]): string;
