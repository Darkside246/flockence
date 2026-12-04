// Directive §47 (Intelligence & reports workspace). The existing analysis pages (performance, layer performance,
// planning, trace, reports, farm data) are grouped under one sub-navigation. Nothing here calculates, forecasts or
// creates a record: each entry points at the section that already does the work.

/** The §47 operations, in order. `access` names who may see it; the pages themselves still enforce it. */
export const INTELLIGENCE_OPERATIONS = [
  { key: "broilers", label: "Broiler performance", href: "/performance#broilers", kind: "broilers" },
  { key: "layers", label: "Layer performance", href: "/layers/performance", kind: "layers" },
  { key: "planning", label: "Planning", href: "/planning#lifecycle" },
  { key: "forecasts", label: "Forecasts", href: "/planning#forecasts" },
  { key: "trace", label: "Traceability", href: "/trace#lookup" },
  { key: "reports", label: "Reports", href: "/reports#profitability" },
  { key: "exports", label: "Exports", href: "/reports#exports" },
  { key: "quality", label: "Data quality", href: "/farm-data#quality", access: "farm-data" },
  { key: "census", label: "Authorised farm data", href: "/farm-data#census", access: "farm-data" },
  { key: "sharing", label: "Data sharing", href: "/farm-data#sharing", access: "agridata" },
];

/** Farm data stays with owners and supervisors (MANAGER), as app/farm-data/page.tsx already decides. */
export const FARM_DATA_ROLES = ["OWNER", "MANAGER"];

/** What this person may see in the §47 sub-navigation. Hiding a link is a courtesy; the page and API still decide. */
export function visibleIntelligenceOperations(session) {
  const farmData = FARM_DATA_ROLES.includes(session?.role);
  // `kind`: a farm sees only its own operation type (lib/farm-production.mjs); unknown shows both.
  const keeps = (kind) => !kind || session?.production?.[kind] !== false;
  return INTELLIGENCE_OPERATIONS.filter((op) => keeps(op.kind) && (
    !op.access || (op.access === "farm-data" && farmData) || (op.access === "agridata" && farmData && session?.agridata === true)));
}

/** Which production view /performance opens on: #layers opens layers, anything else keeps broilers. */
export function performanceViewForHash(hash) {
  return String(hash ?? "").replace(/^#/, "") === "layers" ? "layers" : "broilers";
}

/** The §47 entry for a page and hash, so the sub-navigation can mark where the person is. */
export function currentIntelligenceOperation(pathname, hash) {
  const h = String(hash ?? "").replace(/^#/, "");
  const onPage = INTELLIGENCE_OPERATIONS.filter((op) => op.href.split("#")[0] === pathname);
  return onPage.find((op) => op.href.split("#")[1] === h)?.key ?? onPage[0]?.key ?? null;
}
