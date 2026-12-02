// Pen sensors: which readings are shown, which pen each sensor is in, and the temperature limits that wake that pen's
// camera. No database, no network, so they can be tested on their own (tests/sensor-trigger-rules.test.mjs).

export const LAYOUT_KEY = "SENSOR_LAYOUT_V1";
export const STATE_KEY = "SENSOR_TRIGGER_STATE_V1";
/** A reading older than this is not acted on: the sensor may be offline, and an old value is not "now". */
export const FRESH_MINUTES = 20;
export const COOLDOWN = { min: 15, max: 240, default: 30 };
export const DAILY = { min: 1, max: 48, default: 12 };
export const LIMIT_C = { min: -10, max: 60 };
export const MAX_SENSORS = 80;
const NAME = /^[\p{L}\p{N} ._:#()/+-]{1,80}$/u;

const num = (v) => (v === null || v === undefined || v === "" ? null : Number(v));
const clampInt = (v, { min, max, default: d }) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };

/** An empty layout: temperature and humidity shown, no pens linked, no limits. */
export function emptyLayout() {
  return { show: { temperature: true, humidity: true }, sensors: {}, cooldownMinutes: COOLDOWN.default, dailyLimit: DAILY.default };
}

/**
 * Checks a layout sent from Settings. penIds: the farm's pens (anything else is dropped).
 * Returns { layout } or { error }.
 */
export function checkLayout(input, penIds = new Set()) {
  const d = input ?? {};
  const layout = emptyLayout();
  layout.show = { temperature: d.show?.temperature !== false, humidity: d.show?.humidity !== false };
  layout.cooldownMinutes = clampInt(d.cooldownMinutes ?? COOLDOWN.default, COOLDOWN);
  layout.dailyLimit = clampInt(d.dailyLimit ?? DAILY.default, DAILY);
  const entries = Object.entries(d.sensors && typeof d.sensors === "object" ? d.sensors : {});
  if (entries.length > MAX_SENSORS) return { error: `At most ${MAX_SENSORS} sensors.` };
  for (const [name, raw] of entries) {
    if (!NAME.test(name)) return { error: `Sensor name "${String(name).slice(0, 40)}" is not valid.` };
    const s = raw ?? {};
    const highC = num(s.highC), lowC = num(s.lowC);
    for (const [label, v] of [["Too hot", highC], ["Too cold", lowC]]) {
      if (v !== null && (!Number.isFinite(v) || v < LIMIT_C.min || v > LIMIT_C.max)) return { error: `${name}: ${label} must be between ${LIMIT_C.min} and ${LIMIT_C.max} °C.` };
    }
    if (highC !== null && lowC !== null && lowC >= highC) return { error: `${name}: "too cold" must be lower than "too hot".` };
    const penId = typeof s.penId === "string" && penIds.has(s.penId) ? s.penId : null;
    if ((highC !== null || lowC !== null) && !penId) return { error: `${name}: choose its pen before setting limits, so Flockence knows which camera to wake.` };
    layout.sensors[name] = {
      show: s.show !== false,
      penId,
      highC: highC === null ? null : Math.round(highC * 10) / 10,
      lowC: lowC === null ? null : Math.round(lowC * 10) / 10,
      record: s.record !== false,
    };
  }
  return { layout };
}

/** "HIGH", "LOW" or "OK" for a temperature against a sensor's limits. */
export function readingStatus(temperatureC, rule) {
  if (temperatureC === null || temperatureC === undefined || !rule) return "OK";
  if (rule.highC !== null && rule.highC !== undefined && temperatureC >= rule.highC) return "HIGH";
  if (rule.lowC !== null && rule.lowC !== undefined && temperatureC <= rule.lowC) return "LOW";
  return "OK";
}

export function emptyState() { return { day: "", firedToday: 0, last: {}, events: [] }; }
export function readState(text) {
  try {
    const s = JSON.parse(text ?? "");
    return { day: typeof s.day === "string" ? s.day : "", firedToday: Number.isFinite(s.firedToday) ? s.firedToday : 0,
      last: s.last && typeof s.last === "object" ? s.last : {}, events: Array.isArray(s.events) ? s.events.slice(0, 50) : [] };
  } catch { return emptyState(); }
}

/**
 * Which pens to act on now. latest: Map sensor -> { temperatureC, readAt (Date) }. One trigger per pen per round (the
 * reading furthest past its limit), only for fresh readings, once per cooldown per pen and direction, within the
 * farm's daily limit. today: the farm's calendar date (YYYY-MM-DD).
 */
export function dueTriggers({ latest, layout, state, now, today }) {
  const fired = state.day === today ? state.firedToday : 0;
  let room = Math.max(0, layout.dailyLimit - fired);
  if (!room) return [];
  const byPen = new Map();
  for (const [sensor, rule] of Object.entries(layout.sensors)) {
    if (!rule.penId || (rule.highC === null && rule.lowC === null)) continue;
    const r = latest.get(sensor);
    if (!r || now.getTime() - r.readAt.getTime() > FRESH_MINUTES * 60_000 || r.readAt.getTime() > now.getTime() + 60_000) continue;
    const status = readingStatus(r.temperatureC, rule);
    if (status === "OK") continue;
    const limitC = status === "HIGH" ? rule.highC : rule.lowC;
    const beyond = Math.abs(r.temperatureC - limitC);
    const key = `${rule.penId}:${status}`;
    const lastAt = Date.parse(state.last[key] ?? "");
    if (Number.isFinite(lastAt) && now.getTime() - lastAt < layout.cooldownMinutes * 60_000) continue;
    const prev = byPen.get(rule.penId);
    if (!prev || beyond > prev.beyond) byPen.set(rule.penId, { penId: rule.penId, sensor, status, temperatureC: r.temperatureC, limitC, beyond, record: rule.record, readAt: r.readAt.toISOString(), key });
  }
  const list = [...byPen.values()].sort((a, b) => b.beyond - a.beyond);
  return list.slice(0, room);
}

/** The state after acting on triggers (cooldowns, today's count, and a short history for Settings). */
export function markFired(state, today, outcomes, now) {
  const next = { ...state, last: { ...state.last }, events: [...state.events] };
  if (next.day !== today) { next.day = today; next.firedToday = 0; }
  for (const o of outcomes) {
    next.last[o.key] = now.toISOString();
    next.firedToday += 1;
    next.events.unshift({ at: now.toISOString(), penId: o.penId, penName: o.penName ?? null, sensor: o.sensor, status: o.status, temperatureC: o.temperatureC, limitC: o.limitC, cameras: o.cameras ?? [], checked: o.checked ?? 0, recorded: o.recorded ?? 0, note: o.note ?? null });
  }
  next.events = next.events.slice(0, 50);
  return next;
}

/** What Farm Vision is told to look for, and what the alert says. */
export function triggerFocus(t, penName) {
  const where = penName ? `${penName}` : "this pen";
  return t.status === "HIGH"
    ? `The temperature sensor in ${where} reads ${t.temperatureC} °C, at or above the farm's limit of ${t.limitC} °C. Look for heat stress: panting, open beaks, wings held away from the body, birds crowding away from heat or lying flat, and any bird that is down or not moving.`
    : `The temperature sensor in ${where} reads ${t.temperatureC} °C, at or below the farm's limit of ${t.limitC} °C. Look for cold stress: birds huddling or piling together, crowding at heat sources, fluffed feathers, and any bird that is down or not moving.`;
}
