export type LayerPlanningSettings = { endOfLayWeeks: number; pointOfLayWeeks: number; orderLeadWeeks: number };
export const LAYER_PLANNING_DEFAULTS: Readonly<LayerPlanningSettings>;
export const LAYER_PLANNING_LIMITS: Readonly<Record<keyof LayerPlanningSettings, [number, number]>>;
export function layerPlanningSettings(value: unknown): LayerPlanningSettings;
export function invalidLayerPlanningFields(value: Record<string, unknown>): string[];
export function layerHatch(batch: { hatchDate?: Date | string | null; startDate?: Date | string | null; placementNotes?: string | null; lifecycleDateSource?: string | null }): { hatch: Date | null; basis: "recorded" | "estimated" | null };
export function expectedLayerStage(ageWeeks: number | null, settings?: Partial<LayerPlanningSettings>): { key: string; label: string } | null;
export type WeekRate = { weekEnding: string; days: number; eggs: number; rate: number | null; daysLeftOut: number };
export function weeklyHenDay(collections: { date: Date | string; totalEggs: number; liveHens: number | null }[], today: Date | string, weeks?: number): WeekRate[];
export type LayerPlan = {
  id: string; name: string; recordedStage: string | null; ageWeeks: number | null; ageBasis: "recorded" | "estimated" | null;
  expectedStage: { key: string; label: string } | null; weekly: WeekRate[]; bestRate: number | null; bestWeekEnding: string | null;
  latestRate: number | null; dropFromBest: number; daysSinceCollection: number | null; endOfLay: string | null; weeksToEndOfLay: number | null;
  orderChicksBy: string | null; orderPulletsBy: string | null; flags: { key: string; text: string }[];
};
export function layerPlan(input: { batch: Record<string, any>; collections?: { date: Date | string; totalEggs: number; liveHens: number }[]; today: Date | string; settings?: unknown }): LayerPlan;
