// Heat-stress guidance for broilers in open-sided houses (owner decision D-15, KI-17; directive §23).
// Flockence is for the Caribbean first. After brooding, an open-sided house there runs at 28-32 °C and 75-85 % RH and
// cannot be held at the Ross whole-house target (20 °C from about 27 days), so instead of a target that cannot be
// reached Flockence shows what the birds and the records say about heat, and what to do, from the Ross Broiler
// Management Handbook 2025 (page numbers are the handbook's printed pages). Controlled houses keep the target.
// Nothing here is invented: every action names its page; levels come from recorded signs and the farm's own heat line.

import { STOCKING_CEILING_KG_M2 } from "./pen-layout-rules.mjs";

export const HEAT_SOURCE = "Ross Broiler Management Handbook 2025";
/** Open-sided houses spread whole-house by 10-12 days (Ross 2025 p. 16); brooding temperatures apply before that. */
export const OPEN_SIDED_BROODING_ENDS_DAY = 12;
/** Water needs rise about 6.5 % for each 1 °C above 21 °C (Ross 2025 p. 56). */
export const WATER_RISE_PER_C = 6.5;
export const WATER_BASE_C = 21;
/** Ross 2025 p. 98: live weights above 3 kg are not recommended in open-sided houses without environmental control. */
export const OPEN_SIDED_MAX_LIVE_KG = 3;

/** Heat-stress actions from the handbook, in the order to do them; shared with the heat forecast (lib/heat-forecast-rules.mjs). */
export const HEAT_ACTIONS = Object.freeze([
  { text: "Give fresh, cool water without limit. Keep tanks and pipes out of direct sun, and flush the drinker lines in hot weather.", page: "pp. 23, 56" },
  { text: "In the hottest part of the day, when the birds show heat signs, open the bottom curtain too. Open curtains from the top down, and less on the side the wind comes from.", page: "p. 68" },
  { text: "Run circulation fans to move air over the birds; fans hung near the sidewall draw in cooler outside air.", page: "p. 68" },
  { text: "Let the birds eat in the cooler part of the day.", page: "p. 55" },
]);

const OPEN = new Set(["OPEN_SIDED_HOT", "OPEN_SIDED_GOOD"]);
const n = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

/** Extra water the birds need compared with 21 °C, in %, or null when the house temperature is not known. */
export function extraWaterPercent(tempC) {
  const t = n(tempC);
  if (t == null) return null;
  return t <= WATER_BASE_C ? 0 : Math.round(WATER_RISE_PER_C * (t - WATER_BASE_C));
}

/** True when the flock should get heat-stress guidance instead of a temperature target. */
export function usesHeatStressGuidance({ housingMode, ageDays }) {
  const age = n(ageDays);
  return OPEN.has(housingMode) && age != null && age >= OPEN_SIDED_BROODING_ENDS_DAY;
}

/**
 * housingMode: OPEN_SIDED_HOT | OPEN_SIDED_GOOD | CONTROLLED. Signs come from the latest daily flock check (today or
 * yesterday); tempC and rh from that check or the house thermometer. Returns null when the target applies instead.
 */
export function heatStressGuidance({
  housingMode, ageDays, tempC = null, rh = null, panting = false, wingSpreading = false, checkedRecently = false,
  liveWeightKg = null, densityKgM2 = null, heatAboveC = 32,
} = {}) {
  if (!usesHeatStressGuidance({ housingMode, ageDays })) return null;
  const t = n(tempC), humidity = n(rh), weight = n(liveWeightKg), density = n(densityKgM2);
  const ceiling = STOCKING_CEILING_KG_M2[housingMode];
  const act = [], watch = [];
  if (panting || wingSpreading) act.push(`${[panting && "Panting", wingSpreading && "wing-spreading"].filter(Boolean).join(" and ").replace(/^w/, "W")} recorded at the latest daily check.`);
  const overDensity = density != null && ceiling != null && density > ceiling;
  if (overDensity) act.push(`About ${Math.round(density * 10) / 10} kg/m², above the hot-climate maximum of ${ceiling} kg/m² for this house.`);
  if (t != null && t >= heatAboveC) watch.push(`House at ${t} °C${humidity != null ? ` and ${humidity} % humidity` : ""}, at or above the farm's heat line of ${heatAboveC} °C.`);
  const heavy = housingMode === "OPEN_SIDED_HOT" && weight != null && weight > OPEN_SIDED_MAX_LIVE_KG;
  if (heavy) watch.push(`Average live weight ${weight} kg, above ${OPEN_SIDED_MAX_LIVE_KG} kg.`);
  const level = act.length ? "ACT" : watch.length ? "WATCH" : (checkedRecently || t != null) ? "OK" : "UNKNOWN";

  const actions = [...HEAT_ACTIONS];
  if (overDensity) actions.unshift({ text: `Reduce the stocking density to ${ceiling} kg/m² or less for this house.`, page: "p. 98" });
  if (heavy) actions.push({ text: `Ross does not recommend growing birds above ${OPEN_SIDED_MAX_LIVE_KG} kg in open-sided houses without environmental control: consider an earlier harvest.`, page: "p. 98" });
  actions.push({ text: "Longer term: insulate the roof against the sun's heat. Wetting the roof also cools it, but the run-off raises the humidity inside.", page: "p. 68" });

  return {
    mode: "HEAT_STRESS",
    housingMode,
    level,
    reasons: level === "UNKNOWN" ? ["No daily check or house temperature recorded today. Look for panting and wing-spreading."] : [...act, ...watch],
    extraWaterPercent: extraWaterPercent(t),
    actions: actions.map((a) => ({ ...a, source: `${HEAT_SOURCE}, ${a.page}` })),
    note: "Open-sided houses in hot climates cannot be held at the handbook's house temperature after brooding, so Flockence shows heat signs and actions instead of a target.",
  };
}
