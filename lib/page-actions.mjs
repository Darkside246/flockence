// Directive §50 (standardized page layouts): every operational page's header has a title, a short description, one
// primary action and at most one secondary. A header action is something to do (record, report, export, look up), never
// a view the workspace menu below already lists; a page whose work is all views has no header action. Each points at a section that already exists on the page (tested), so no feature, form or permission
// is added or changed: the sections still decide who may save.

export const PAGE_ACTIONS = {
  "/finances": { primary: ["Record a sale", "/finances#sale"], secondary: ["Add an expense", "/finances#expense"] },
  "/health": { primary: ["Report a health problem", "/health#new"] },
  "/reports": { primary: ["Export records", "/reports#exports"] },
  "/trace": { primary: ["Look up a lot", "/trace#lookup"] },
};

/** The header actions for a page, or null. */
export function pageActions(path) {
  return PAGE_ACTIONS[path] ?? null;
}
