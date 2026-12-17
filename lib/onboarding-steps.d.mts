export type Step = { id: "farm" | "animals" | "location" | "housing" | "flocks" | "water" | "services" | "review"; label: string; title: string };
export const POULTRY: readonly string[];
export function keepsPoultry(animals: { species: string }[] | null | undefined): boolean;
export function stepsFor(animals: { species: string }[] | null | undefined): Step[];
export function operationFor(animals: { species: string }[] | null | undefined): "" | "BROILER" | "LAYER" | "BOTH" | "OTHER";
export function animalsFromOperation(operation: string): { species: "CHICKEN_MEAT" | "CHICKEN_EGGS"; count: null }[];
