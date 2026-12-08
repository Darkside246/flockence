export type CaptureFieldType = "FLOCK" | "FEED" | "MEASURE" | "DATE" | "INTEGER" | "NUMBER" | "CHOICE" | "TEXT";
export type CaptureFieldClass = "REQUIRED" | "OPTIONAL" | "LOOKUP";
export interface CaptureField {
  key: string; type: CaptureFieldType; class: CaptureFieldClass; required: boolean; prompt: string;
  min?: number; max?: number; exclusiveMin?: boolean; choices?: string[]; default?: string; suggest?: "TODAY";
  requiredWhen?: { key: string; equals: string };
  options?: Array<{ value: string; label: string }>;
}
export interface CaptureForm {
  id: string; version: number; name: string; route: string;
  fields: CaptureField[]; derived: Array<{ key: string; label: string }>;
}
export interface CaptureChoice { id: string; label: string }
export interface CaptureContext { flocks: CaptureChoice[]; feeds: CaptureChoice[]; measures: CaptureChoice[]; today: string }
export interface CaptureCheck {
  values: Record<string, string | number>; errors: Record<string, string>; missing: string[]; complete: boolean;
}
export const LOSS_KINDS: string[];
export const DISPOSAL_METHODS: string[];
export const FEED_UNITS: string[];
export const CAPTURE_FORMS: readonly CaptureForm[];
export const ACTOR_KINDS: string[];
export const ACTOR_ROLES: string[];
export const RECORDING_ROLES: string[];
export function captureForm(id: string, version?: number): CaptureForm | null;
export function formsForFarm(context: CaptureContext): CaptureForm[];
export function checkCaptureValues(form: CaptureForm, values: unknown, context: CaptureContext): CaptureCheck;
