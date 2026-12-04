export type SettingsSection = "account" | "appearance" | "storage" | "farm" | "operations" | "team" | "devices" | "cameras" | "email";
export const SETTINGS_SECTIONS: ReadonlyArray<readonly [SettingsSection, string]>;
export const SETTINGS_GROUPS: ReadonlyArray<{ key: string; label: string; sections: SettingsSection[] }>;
export const EVERYONE_SECTIONS: SettingsSection[];
export function visibleSettingsSections(role: string | null | undefined): Array<readonly [SettingsSection, string]>;
export function visibleSettingsGroups(role: string | null | undefined): Array<{ key: string; label: string; sections: Array<[SettingsSection, string]> }>;
export const SETTINGS_PAGES: ReadonlyArray<{ path: string; label: string; section: SettingsSection }>;
export function settingsSectionFor(path: string): SettingsSection | null;
export function settingsSectionLabel(key: string): string | null;
