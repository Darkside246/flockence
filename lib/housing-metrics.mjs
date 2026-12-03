/**
 * Housing mathematics (Flockence 2.0 Phase 3b, directive §18, §22). One stocking-density calculation, used by the pen
 * advice (lib/pen-layout-rules.mjs), the housing page (lib/house-advisor.ts) and Farm Vision's context
 * (lib/vision-context.ts). Registered as housing.stocking_density in lib/formula-registry.mjs.
 */

/**
 * Stocking density = live biomass (kg) ÷ usable floor area (m²). Unrounded: each screen rounds for display.
 * Returns null, never 0, when the area, the birds or the weight is not known.
 * @param {{ liveBirds: number | null | undefined, avgWeightKg: number | null | undefined, areaM2: number | null | undefined }} input
 * @returns {number | null} kg per m²
 */
export function stockingDensity({ liveBirds, avgWeightKg, areaM2 }) {
  const ok = (v) => typeof v === "number" && Number.isFinite(v) && v > 0;
  if (!ok(liveBirds) || !ok(avgWeightKg) || !ok(areaM2)) return null;
  return (liveBirds * avgWeightKg) / areaM2;
}
