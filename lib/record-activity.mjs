/**
 * Record activity (Flockence 2.0 Phase 7a, directive §38): the one list of farm activities a person can record, and
 * where each is recorded. Nothing here writes. "here" activities are recorded in the Record activity panel through
 * the same route as their page form (mortality, feed usage, weights, egg collections, expenses), with the same
 * retry key; "page" activities open the existing page and tab that already records them, so there is still one
 * transaction path per activity (§12). Hiding an activity is a convenience: every route checks the role itself.
 *
 * roles: who may record it (the route's own role check). only: shown only when the farm has flocks of that type.
 */
export const GROUPS = Object.freeze([
  ["birds", "Birds and health"],
  ["feed", "Feed and water"],
  ["eggs", "Eggs"],
  ["harvest", "Harvest and processing"],
  ["money", "Sales and money"],
]);

const ANY = Object.freeze(["OWNER", "MANAGER", "WORKER"]);
const MANAGERS = Object.freeze(["OWNER", "MANAGER"]);

export const ACTIVITIES = Object.freeze([
  { id: "mortality", label: "Birds died, culled or missing", group: "birds", mode: "here", entry: "MORTALITY", roles: ANY },
  { id: "weight", label: "Weigh birds", group: "birds", mode: "here", entry: "WEIGHT", roles: ANY },
  { id: "movement", label: "Birds added or moved", group: "birds", mode: "page", href: "/operations#records", roles: ANY },
  { id: "health", label: "Health problem seen", group: "birds", mode: "page", href: "/health#new", roles: ANY },
  { id: "treatment", label: "Treatment given", group: "birds", mode: "page", href: "/health/treatments", roles: MANAGERS },
  // A feed-usage entry is feed put out to a flock: it leaves the store (lib/feed-ledger.ts). Leftovers and spills are
  // recorded on the daily check.
  { id: "feed-use", label: "Feed put out to a flock", group: "feed", mode: "here", entry: "FEED", roles: ANY },
  { id: "feed-purchase", label: "Feed bought or received", group: "feed", mode: "page", href: "/finances#feed", roles: ANY },
  { id: "daily-check", label: "Daily check (leftover feed, water, notes)", group: "feed", mode: "page", href: "/operations#round", roles: ANY },
  { id: "feed-count", label: "Count the feed store", group: "feed", mode: "page", href: "/movements#feed", roles: MANAGERS },
  { id: "water", label: "Water meter or tank reading", group: "feed", mode: "page", href: "/operations#records", roles: ANY },
  { id: "eggs", label: "Eggs collected", group: "eggs", mode: "here", entry: "EGGS", roles: ANY, only: "LAYER" },
  { id: "grading", label: "Grade eggs by size", group: "eggs", mode: "page", href: "/layers", roles: ANY, only: "LAYER" },
  { id: "packing", label: "Pack eggs", group: "eggs", mode: "page", href: "/layers/packing", roles: ANY, only: "LAYER" },
  { id: "harvest", label: "Birds sent for slaughter", group: "harvest", mode: "page", href: "/operations#harvest", roles: MANAGERS, only: "BROILER" },
  { id: "processing", label: "Processing output", group: "harvest", mode: "page", href: "/operations#harvest", roles: MANAGERS, only: "BROILER" },
  { id: "transport", label: "Transport journey", group: "harvest", mode: "page", href: "/operations#transport", roles: ANY },
  { id: "sale", label: "Sale", group: "money", mode: "page", href: "/finances#sale", roles: MANAGERS },
  { id: "expense", label: "Expense", group: "money", mode: "here", entry: "EXPENSE", roles: MANAGERS },
  { id: "household", label: "Used at home", group: "money", mode: "page", href: "/finances#household", roles: ANY },
]);

/**
 * The activities this person can record, grouped, leaving out egg work on a farm with no layers and harvest work on
 * a farm with no broilers. With no flocks yet, nothing is left out (the person may be setting up).
 * @param {{ role?: string | null } | null | undefined} session
 * @param {{ productionTypes?: (string | null)[] }} [farm]
 */
export function activitiesFor(session, farm = {}) {
  const role = session?.role ?? "";
  const types = new Set((farm.productionTypes ?? []).map((t) => (t === "LAYER" ? "LAYER" : "BROILER")));
  return GROUPS
    .map(([id, label]) => ({ id, label, items: ACTIVITIES.filter((a) => a.group === id && a.roles.includes(role) && (!a.only || types.size === 0 || types.has(a.only))) }))
    .filter((g) => g.items.length > 0);
}

/**
 * What saving a loss will do to the flock, shown before Save. Uses the flock ledger's live birds for that date.
 * Returns null when the live count or the number is not known yet; never guesses.
 * @param {number | null | undefined} liveBirds
 * @param {unknown} quantity
 */
export function lossPreview(liveBirds, quantity) {
  const q = Number(quantity);
  if (!Number.isSafeInteger(liveBirds) || liveBirds < 0 || !Number.isSafeInteger(q) || q < 1) return null;
  if (q > liveBirds) return { ok: false, liveBirds, after: null, message: `Only ${liveBirds} birds are recorded in this flock on that date.` };
  return { ok: true, liveBirds, after: liveBirds - q, message: `${liveBirds} birds now, ${liveBirds - q} after this is saved.` };
}

const KG_PER = { KG: 1, G: 0.001, LB: 0.45359237 };

/**
 * What putting feed out will do to the store, shown before Save. Bags need the bag weight of the chosen feed; a
 * measure or an unknown bag weight gives null (the route still converts it on save).
 * @param {number | null | undefined} storeKg
 * @param {unknown} amount
 * @param {string} unit
 * @param {number | null | undefined} bagKg
 */
export function feedPreview(storeKg, amount, unit, bagKg) {
  const a = Number(amount);
  if (typeof storeKg !== "number" || !Number.isFinite(storeKg) || !Number.isFinite(a) || a <= 0) return null;
  const per = unit === "BAG" ? (typeof bagKg === "number" && bagKg > 0 ? bagKg : null) : KG_PER[unit] ?? null;
  if (per == null) return null;
  const kg = Math.round(a * per * 1000) / 1000;
  const after = Math.round((storeKg - kg) * 1000) / 1000;
  return { kg, storeKg, after, short: after < 0, message: after < 0
    ? `This is ${kg} kg, but the store shows ${storeKg} kg. Check the feed bought, or count the store.`
    : `${kg} kg leaves the store: ${storeKg} kg now, ${after} kg after this is saved.` };
}
