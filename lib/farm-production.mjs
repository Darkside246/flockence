// What a farm produces, so each farm sees only its own kind of operation (owner, 4 Dec 2026: "a layer farm does not
// see broiler information... what remains should be for their operation type only").
// Rule: the type chosen in Farm setup, plus any type that has a planned or active flock right now, so a running flock
// is never hidden. Finished flocks do not count (a farm that moved from broilers to layers stops seeing broilers).
// A farm that has chosen nothing and has no flocks sees everything until it does.

/** Which kind a flock is: layer, broiler, or neither (other poultry). Same test as lib/farm-data.ts. */
export function flockKind(batch) {
  const type = batch?.productionType ?? null;
  const species = String(batch?.species ?? "");
  if (type === "LAYER" || /layer/i.test(species)) return "layers";
  if (type === "BROILER" || /broiler/i.test(species)) return "broilers";
  return null;
}

/**
 * @param {string | null | undefined} operation the Farm setup choice: BROILER, LAYER, BOTH, OTHER or empty
 * @param {{ productionType?: string | null, species?: string | null }[]} currentFlocks planned and active flocks
 * @returns {{ broilers: boolean, layers: boolean }}
 */
export function farmProduction(operation, currentFlocks = []) {
  const kinds = new Set(currentFlocks.map(flockKind).filter(Boolean));
  const chosen = operation === "BROILER" || operation === "LAYER" || operation === "BOTH";
  if (!chosen && kinds.size === 0) return { broilers: true, layers: true };
  return {
    broilers: operation === "BROILER" || operation === "BOTH" || kinds.has("broilers"),
    layers: operation === "LAYER" || operation === "BOTH" || kinds.has("layers"),
  };
}

/** Read the operation from the stored FARM_PROFILE_V1 setting; a bad or missing value is "not chosen". */
export function operationFromProfile(value) {
  try { const op = JSON.parse(value ?? "null")?.operation; return typeof op === "string" ? op : null; } catch { return null; }
}
