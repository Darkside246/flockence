// Heat watch (owner's request, Dec 2026): in the tropics the hottest hours (often 11:00 to 14:00) and hot days are when
// birds suffer heat stress. While the watch is on, automatic Farm Vision checks the scheduled cameras more often and
// asks specifically about heat stress. Pure, so the rules are tested without cameras or a database.
//   Hot hours: a daily window (farm time) when checks run more often whatever the temperature.
//   Temperature trigger: whenever the house (or outside) reaches the set temperature, checks run more often, also
//   outside the hot hours, and even in quiet hours, because a hot night is when birds die unseen.

export const HEAT_INTERVAL_MINUTES = [15, 30, 60, 90, 120];
export const HEAT_DEFAULTS = Object.freeze({ enabled: false, hotStart: "11:00", hotEnd: "14:00", triggerC: 30, source: "EITHER", everyMinutes: 30, extraPerDay: 12 });
const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The heat-watch part of a schedule, checked. Returns { ok, heat } or { ok: false, error }. */
export function normaliseHeatWatch(input) {
  if (input == null) return { ok: true, heat: { ...HEAT_DEFAULTS } };
  if (typeof input !== "object") return { ok: false, error: "Heat watch settings are not valid." };
  const enabled = input.enabled === true;
  const hotStart = input.hotStart ? String(input.hotStart) : "";
  const hotEnd = input.hotEnd ? String(input.hotEnd) : "";
  if ((hotStart || hotEnd) && (!hhmm.test(hotStart) || !hhmm.test(hotEnd) || hotStart === hotEnd)) return { ok: false, error: "Hot hours need a start and an end time (HH:MM), or neither." };
  const triggerC = input.triggerC === "" || input.triggerC == null ? null : Number(input.triggerC);
  if (triggerC !== null && (!Number.isFinite(triggerC) || triggerC < 20 || triggerC > 45)) return { ok: false, error: "The temperature trigger must be between 20 and 45 °C, or empty." };
  if (enabled && !hotStart && triggerC === null) return { ok: false, error: "Set hot hours, a temperature trigger, or both." };
  const source = ["HOUSE", "OUTSIDE", "EITHER"].includes(input.source) ? input.source : "EITHER";
  const everyMinutes = Number(input.everyMinutes ?? HEAT_DEFAULTS.everyMinutes);
  if (!HEAT_INTERVAL_MINUTES.includes(everyMinutes)) return { ok: false, error: "Choose how often to check in the heat." };
  const extraPerDay = Number(input.extraPerDay ?? HEAT_DEFAULTS.extraPerDay);
  if (!Number.isInteger(extraPerDay) || extraPerDay < 0 || extraPerDay > 72) return { ok: false, error: "Extra heat checks a day must be 0 to 72." };
  return { ok: true, heat: { enabled, hotStart, hotEnd, triggerC, source, everyMinutes, extraPerDay } };
}

const inWindow = (clock, start, end) => (start < end ? clock >= start && clock < end : clock >= start || clock < end);

/**
 * Is the heat watch active now, and why?
 * house: the hottest current house reading (°C) or null; outside: the current outside temperature or null.
 * Returns { active, reason: "TEMPERATURE" | "HOT_HOURS" | null, tempC, where }.
 */
export function heatStatus(heat, clock, house = null, outside = null) {
  if (!heat?.enabled) return { active: false, reason: null, tempC: null, where: null };
  const candidates = [
    ...(heat.source !== "OUTSIDE" && house != null ? [["house", house]] : []),
    ...(heat.source !== "HOUSE" && outside != null ? [["outside", outside]] : []),
  ];
  const hottest = candidates.sort((a, b) => b[1] - a[1])[0] ?? null;
  if (heat.triggerC != null && hottest && hottest[1] >= heat.triggerC) return { active: true, reason: "TEMPERATURE", tempC: hottest[1], where: hottest[0] };
  if (heat.hotStart && heat.hotEnd && inWindow(clock, heat.hotStart, heat.hotEnd)) return { active: true, reason: "HOT_HOURS", tempC: hottest?.[1] ?? null, where: hottest?.[0] ?? null };
  return { active: false, reason: null, tempC: hottest?.[1] ?? null, where: hottest?.[0] ?? null };
}

/** The interval while the heat watch is active, never faster than the plan allows. */
export function heatIntervalMinutes(heat, minIntervalHours = 0) {
  return Math.max(heat.everyMinutes, Math.round(minIntervalHours * 60));
}

/** What the Vision check is asked to look for while the heat watch is active. Written by the server, not the farmer. */
export function heatFocus(status) {
  const temp = status.tempC != null ? ` It is ${status.tempC} °C ${status.where === "house" ? "in the house" : "outside"} now.` : "";
  return `Heat watch:${temp} This check is during ${status.reason === "TEMPERATURE" ? "a hot spell" : "the hottest hours of the day"}. Look closely for heat stress: birds panting with open beaks, wings held away from the body, birds spread along the walls or crowding at drinkers and fans, birds lying flat with legs stretched out, few birds at the feeders, and any bird not moving. Say how many birds show these signs and where, whether drinkers have water and fans or curtains are working, and whether this needs action now.`;
}

/** Roughly how many extra checks a day the watch adds, for the settings screen (cameras × hot-hours slots, capped). */
export function heatChecksPerDay(heat, cameras, minIntervalHours = 0) {
  if (!heat?.enabled || !heat.hotStart || !heat.hotEnd) return 0;
  const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  let window = toMin(heat.hotEnd) - toMin(heat.hotStart);
  if (window <= 0) window += 24 * 60;
  return Math.min(heat.extraPerDay, Math.floor(window / heatIntervalMinutes(heat, minIntervalHours)) * cameras);
}
