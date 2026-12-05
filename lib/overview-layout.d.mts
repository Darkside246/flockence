export type Collapse = "never" | "open" | "closed";
export type OverviewTier = { id: string; heading: string | null; hint?: string; collapse?: Collapse; sections: string[]; groups?: { id: string; heading: string; hint?: string; collapse?: Collapse; sections: string[] }[] };
export const OVERVIEW_TIERS: OverviewTier[];
export function sectionOf(block: string): string;
export function overviewBlocks(): string[];
export function placedSections(): Set<string>;
export type OverviewKpi = { id: string; icon: string; label: string; value: string; foot: string; href: string };
export function overviewKpis(d: Record<string, any> | null): OverviewKpi[];
