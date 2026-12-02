// The owner's dashboard choices: which sections are hidden and which cameras are left off the dashboard's camera tiles.
// Stored as farm settings (dashboard_hidden, dashboard_cameras_hidden). Hidden lists are used, rather than shown lists,
// so a newly added section or camera appears until the owner unticks it.

export const SECTIONS_KEY = "dashboard_hidden";
export const CAMERAS_KEY = "dashboard_cameras_hidden";
export const MAX_CAMERAS = 64;

export function validCameraName(name) {
  return typeof name === "string" && name.length > 0 && name.length <= 128
    && name !== "." && name !== ".." && !/[\/\\\u0000-\u001f\u007f]/.test(name);
}

/** A stored list, read leniently: anything malformed counts as "nothing hidden", so the dashboard shows everything. */
export function readList(raw, valid, max = MAX_CAMERAS) {
  try {
    const v = JSON.parse(raw ?? "[]");
    return Array.isArray(v) ? [...new Set(v.filter(valid))].slice(0, max) : [];
  } catch { return []; }
}

/** Checks a save. Unknown section ids and bad camera names are refused rather than dropped, so a mistake is visible. */
export function checkChoices(input, sectionIds) {
  if (!input || typeof input !== "object") return { error: "Nothing to save." };
  const out = {};
  if (input.hiddenSections !== undefined) {
    const list = input.hiddenSections;
    if (!Array.isArray(list) || list.length > sectionIds.size || list.some((id) => typeof id !== "string" || !sectionIds.has(id))) return { error: "Unknown dashboard section." };
    out.hiddenSections = [...new Set(list)];
  }
  if (input.hiddenCameras !== undefined) {
    const list = input.hiddenCameras;
    if (!Array.isArray(list) || list.length > MAX_CAMERAS || list.some((n) => !validCameraName(n))) return { error: "Check the camera names and try again." };
    out.hiddenCameras = [...new Set(list)];
  }
  if (!Object.keys(out).length) return { error: "Nothing to save." };
  return { choices: out };
}

/** The cameras the dashboard shows: every camera except the hidden ones, in the camera service's order. */
export function dashboardCameras(cameras, hidden) {
  const off = new Set(hidden ?? []);
  return cameras.filter((c) => !off.has(c.name));
}
