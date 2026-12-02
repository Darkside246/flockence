export const SECTIONS_KEY: string;
export const CAMERAS_KEY: string;
export const MAX_CAMERAS: number;
export function validCameraName(name: unknown): name is string;
export function readList(raw: string | null | undefined, valid: (v: unknown) => boolean, max?: number): string[];
export function checkChoices(input: unknown, sectionIds: Set<string>): { error: string; choices?: undefined } | { choices: { hiddenSections?: string[]; hiddenCameras?: string[] }; error?: undefined };
export function dashboardCameras<T extends { name: string }>(cameras: T[], hidden: readonly string[] | null | undefined): T[];
