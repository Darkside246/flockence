export const SETUP_GUIDE_VERSION: string;
export type SetupStepId = "FLOCK" | "HOUSE" | "FEED_SIZES" | "STOCK_COUNT" | "PURCHASES" | "DAILY" | "LEFTOVER" | "WATER" | "WEIGH" | "TEMPERATURE" | "WHATSAPP" | "TEAM";
export type SetupStateKey = "hasFlock" | "housesSetUp" | "feedSizesKnown" | "stockCounted" | "purchasesRecorded" | "dailyRecent" | "leftoverWeighed" | "waterRecent" | "weighedRecently" | "temperatureRecent" | "whatsappLinked" | "teamInvited";
export type SetupState = Partial<Record<SetupStateKey, boolean | null>>;
export interface SetupStepDefinition { id: SetupStepId; state: SetupStateKey; where: string; title: string; why: string; how: string[]; optional?: boolean }
export interface SetupStep { id: SetupStepId; title: string; why: string; how: string[]; where: string; optional: boolean; done: boolean | null }
export interface SetupGuide { version: string; steps: SetupStep[]; doneCount: number; total: number; next: SetupStepId[] }
export const SETUP_STEPS: readonly SetupStepDefinition[];
export const LEARNING_NOTE: string;
export function buildSetupGuide(state?: SetupState, options?: { hidden?: readonly SetupStepId[] }): SetupGuide;
export function setupGuideWhatsAppText(guide: SetupGuide, farmName: string, appUrl?: string | null): string;
export function setupGuideEmail(guide: SetupGuide, farmName: string, appUrl?: string | null): { subject: string; text: string; html: string };
