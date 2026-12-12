/**
 * The one navigation configuration (Flockence 2.0 Phase 6a, directive §36–§37). The sidebar, the mobile drawer, the
 * bottom bar and search all read from here, so a destination is added, renamed or hidden in one place.
 *
 * Nine farm workspaces plus Settings & administration. Every destination from the earlier six task groups is still
 * listed (tests/nav-config.test.mjs checks the full list); only the grouping changed. Hiding an item here is a
 * convenience: each page and API still enforces its own role checks on the server.
 *
 * Item: [label, href, icon]. `when` limits an item to people for whom it applies.
 */
export const WORKSPACES = Object.freeze([
  { id: "overview", label: "Overview", items: [["Overview", "/", "home"]] },
  { id: "daily", label: "Daily operations", items: [["Daily round", "/operations", "operations"]] },
  { id: "flocks", label: "Flocks & housing", items: [["Flocks", "/batches", "flock"], ["Houses & pens", "/housing", "house"], { item: ["Movements", "/movements", "trace"], when: "agridataManager" }] },
  { id: "production", label: "Production", items: [{ item: ["Egg production", "/layers", "eggs"], when: "layers" }, { item: ["Pack eggs", "/layers/packing", "package"], when: "layers" }, ["Planning", "/planning", "production"], ["Trace", "/trace", "trace"]] },
  { id: "health", label: "Health & biosecurity", items: [["Health", "/health", "health"]] },
  { id: "inventory", label: "Inventory & supplies", items: [["Inventory", "/inventory", "inventory"], ["Suppliers", "/suppliers", "users"]] },
  { id: "business", label: "Business & finances", items: [["Finances", "/finances", "money"]] },
  { id: "intelligence", label: "Intelligence & reports", items: [["Performance", "/performance", "performance"], { item: ["Layer performance", "/layers/performance", "performance"], when: "layers" }, ["Reports", "/reports", "reports"], ["Farm data", "/farm-data", "reports"]] },
  { id: "monitoring", label: "Farm monitoring", items: [["Farm Vision", "/vision", "vision"], ["Cameras", "/cameras", "camera"], ["Devices", "/devices", "devices"]] },
  { id: "settings", label: "Settings & administration", items: [{ item: ["Team", "/team", "users"], when: "manager" }, ["Settings", "/settings", "settings"], ["Guide & help", "/guide", "help"]] },
]);

/** The phone bottom bar: the four most used destinations; search and More sit beside them. */
export const BOTTOM_BAR = Object.freeze([["Dash", "/", "home"], ["Cameras", "/cameras", "camera"], ["Flocks", "/batches", "flock"], ["Houses", "/housing", "house"]]);

/** Owners and supervisors manage the team; AgriData movements also need the server's agridata switch. */
export function canManage(role) {
  return role === "OWNER" || role === "MANAGER";
}

/**
 * The workspaces this person sees, with empty ones left out.
 * @param {{ role?: string | null, agridata?: boolean | null, production?: { broilers: boolean, layers: boolean } | null }} session
 */
export function visibleWorkspaces(session) {
  const manager = canManage(session?.role);
  // Each farm sees its own operation type (owner, 4 Dec 2026). Unknown (no session data yet) shows everything.
  const allowed = { manager, agridataManager: manager && Boolean(session?.agridata), layers: session?.production?.layers !== false, broilers: session?.production?.broilers !== false };
  return WORKSPACES
    .map((w) => ({ id: w.id, label: w.label, items: w.items.flatMap((entry) => (Array.isArray(entry) ? [entry] : allowed[entry.when] ? [entry.item] : [])) }))
    .filter((w) => w.items.length > 0);
}

/** Every destination in the configuration, whoever can see it. */
export function allDestinations() {
  return WORKSPACES.flatMap((w) => w.items.map((entry) => (Array.isArray(entry) ? entry : entry.item)));
}
