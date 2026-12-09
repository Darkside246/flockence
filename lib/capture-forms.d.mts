export type CaptureFieldType = "FLOCK" | "FEED" | "MEASURE" | "DATE" | "DATETIME" | "INTEGER" | "NUMBER" | "CHOICE" | "TEXT" | "WATER_SOURCE";
export type CaptureFieldClass = "REQUIRED" | "OPTIONAL" | "LOOKUP";
export interface CaptureField {
  key: string; type: CaptureFieldType; class: CaptureFieldClass; required: boolean; prompt: string;
  min?: number; max?: number; exclusiveMin?: boolean; choices?: string[]; default?: string | number; suggest?: "TODAY" | "NOW";
  requiredWhen?: { key: string; equals: string }; onlyWhen?: { key: string; equals: string }; filter?: "LAYER"; askWhen?: "EXISTING_RECORD";
  options?: Array<{ value: string; label: string; layer?: boolean; kind?: string }>;
}
export interface CaptureForm {
  id: string; version: number; name: string; route: string;
  fields: CaptureField[]; derived: Array<{ key: string; label: string }>;
}
export interface CaptureChoice { id: string; label: string; layer?: boolean }
export interface CaptureWaterSource { source: string; kind: string }
export interface CaptureContext {
  flocks: CaptureChoice[]; feeds: CaptureChoice[]; measures: CaptureChoice[]; waterSources?: CaptureWaterSource[];
  today: string; now?: string;
}
export interface CaptureCheck {
  values: Record<string, string | number>; errors: Record<string, string>; missing: string[]; complete: boolean;
}
export const LOSS_KINDS: string[];
export const DISPOSAL_METHODS: string[];
export const FEED_UNITS: string[];
export const WATER_KINDS: string[];
export const EGG_SAVE_MODES: string[];
export interface EggDay { totalEggs: number; saleableEggs: number; grades: Array<{ grade: string; quantity: number }>; [kind: string]: number | Array<{ grade: string; quantity: number }> }
export function addEggsToDay(existing: { totalEggs: number; saleableEggs: number; grades?: Array<{ grade: string; quantity: number }>; [kind: string]: unknown }, added: Record<string, unknown>): EggDay | null;
export const EGG_OTHER_KINDS: ReadonlyArray<readonly [string, string]>;
export function saleableEggs(values: Record<string, unknown>): number | null;
export const CAPTURE_FORMS: readonly CaptureForm[];
export const ACTOR_KINDS: string[];
export const ACTOR_ROLES: string[];
export const RECORDING_ROLES: string[];
export function captureForm(id: string, version?: number): CaptureForm | null;
export function formsForFarm(context: CaptureContext): CaptureForm[];
export function checkCaptureValues(form: CaptureForm, values: unknown, context: CaptureContext): CaptureCheck;
