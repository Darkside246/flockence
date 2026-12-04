// Directive §49 (Settings and remaining pages). The Settings sections, grouped into panels, and the separate
// administration pages each belongs with. Access is the rule Settings already applied, unchanged: farm-wide settings
// are the owner's only (lib/farm-roles.ts); everyone sees their own account, appearance, team and storage. The pages and
// APIs still enforce their own permissions; this only decides what the menu lists.

/** Every Settings section, in menu order. */
export const SETTINGS_SECTIONS = [
  ["account", "Account & security"],
  ["appearance", "Appearance"],
  ["storage", "Storage & sync"],
  ["farm", "Farm profile"],
  ["operations", "Farm operations"],
  ["team", "Team & permissions"],
  ["devices", "Devices & plan"],
  ["cameras", "Camera connections"],
  ["email", "Email"],
];

/** The panels the menu shows them in. */
export const SETTINGS_GROUPS = [
  { key: "you", label: "You", sections: ["account", "appearance", "storage"] },
  { key: "farm", label: "Farm", sections: ["farm", "operations", "team"] },
  { key: "connections", label: "Connections", sections: ["devices", "cameras", "email"] },
];

/** Sections anyone on the farm may open (app/settings/page.tsx before §49: the rest are the owner's). */
export const EVERYONE_SECTIONS = ["account", "appearance", "team", "storage"];

export function visibleSettingsSections(role) {
  return SETTINGS_SECTIONS.filter(([key]) => role === "OWNER" || EVERYONE_SECTIONS.includes(key));
}

/** The menu's panels for this person, with empty panels left out. */
export function visibleSettingsGroups(role) {
  const visible = new Map(visibleSettingsSections(role));
  return SETTINGS_GROUPS
    .map((group) => ({ key: group.key, label: group.label, sections: group.sections.filter((key) => visible.has(key)).map((key) => [key, visible.get(key)]) }))
    .filter((group) => group.sections.length > 0);
}

/** The separate administration pages, and the Settings section each one belongs with (for the way back). */
export const SETTINGS_PAGES = [
  { path: "/account", label: "Account and active sessions", section: "account" },
  { path: "/team", label: "Farm team", section: "team" },
  { path: "/settings/plan", label: "Plan and devices", section: "devices" },
  { path: "/farm-setup", label: "Farm setup", section: "farm" },
  { path: "/design-system", label: "Design system", section: "appearance" },
];

export function settingsSectionFor(path) {
  return SETTINGS_PAGES.find((page) => page.path === path)?.section ?? null;
}

export function settingsSectionLabel(key) {
  return SETTINGS_SECTIONS.find(([k]) => k === key)?.[1] ?? null;
}
