// Sensor accounts (Govee, SensorPush): reading their official cloud APIs. Pure, so it is tested without a network.
//
// Govee: the Govee Developer Platform API, with the farmer's own API key (Govee Home app → Settings → About Us →
//   Apply for API Key). Govee offers no sign-in for other apps; its app's private login is not used (it is
//   undocumented and can be blocked at any time). https://developer.govee.com
// SensorPush: the Gateway Cloud API, with the farmer's SensorPush email and password, as SensorPush documents.
//   https://www.sensorpush.com/gateway-cloud-api
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

export const PROVIDERS = ["GOVEE", "SENSORPUSH"];
export const GOVEE_API = "https://openapi.api.govee.com";
export const SENSORPUSH_API = "https://api.sensorpush.com";
export const POLL_EVERY_MINUTES = 5;
export const MAX_SENSORS = 40;

/** Govee API keys are UUID-like; anything else is a paste mistake. */
export function validGoveeKey(key) {
  return typeof key === "string" && /^[A-Za-z0-9-]{20,80}$/.test(key.trim());
}

export function validEmail(email) {
  return typeof email === "string" && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/** Temperature in °C from °F (both Govee's sensors and SensorPush report °F), kept only when it is plausible. */
export function fahrenheitToC(value) {
  const f = typeof value === "string" ? Number(value) : value;
  if (typeof f !== "number" || !Number.isFinite(f)) return null;
  const c = Math.round(((f - 32) * 5 / 9) * 100) / 100;
  return c >= -40 && c <= 70 ? c : null;
}

function percent(value) {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n * 100) / 100 : null;
}

const cleanName = (name, fallback) => (typeof name === "string" && name.trim() ? name.trim() : fallback).replace(/\s+/g, " ").slice(0, 60);

/** A number from a capability state, which Govee gives either as a number or as an object holding one. */
function stateNumber(state) {
  const v = state?.value;
  if (typeof v === "number" || typeof v === "string") return v;
  if (v && typeof v === "object") {
    const n = Object.values(v).find((x) => typeof x === "number");
    return n ?? null;
  }
  return null;
}

/** The temperature sensors in Govee's device list (GET /router/api/v1/user/devices). */
export function goveeSensors(json) {
  const list = Array.isArray(json?.data) ? json.data : [];
  return list.flatMap((d) => {
    if (typeof d?.sku !== "string" || typeof d?.device !== "string") return [];
    const caps = Array.isArray(d.capabilities) ? d.capabilities : [];
    const measures = caps.some((c) => c?.instance === "sensorTemperature") || /thermometer|sensor/i.test(String(d.type ?? ""));
    return measures ? [{ id: `${d.sku}:${d.device}`.slice(0, 120), sku: d.sku, device: d.device, name: cleanName(d.deviceName, `Govee ${d.sku}`) }] : [];
  }).slice(0, MAX_SENSORS);
}

/** Temperature (°C) and humidity from Govee's device state (POST /router/api/v1/device/state), or null. */
export function goveeReading(json) {
  const caps = Array.isArray(json?.payload?.capabilities) ? json.payload.capabilities : [];
  const find = (instance) => caps.find((c) => c?.instance === instance);
  if (find("online")?.state?.value === false) return null; // an offline sensor repeats its last value
  const temperatureC = fahrenheitToC(stateNumber(find("sensorTemperature")?.state));
  if (temperatureC === null) return null;
  return { temperatureC, humidityPct: percent(stateNumber(find("sensorHumidity")?.state ?? null)) };
}

export function goveeStateRequest(sensor, requestId) {
  return { requestId, payload: { sku: sensor.sku, device: sensor.device } };
}

/** The sensors in SensorPush's list (POST /api/v1/devices/sensors): an object keyed by sensor id. */
export function sensorPushSensors(json) {
  if (!json || typeof json !== "object" || Array.isArray(json)) return [];
  return Object.entries(json).flatMap(([id, s]) => {
    if (!s || typeof s !== "object" || s.active === false) return [];
    return [{ id: String(s.id ?? id).slice(0, 120), name: cleanName(s.name, `SensorPush ${String(id).slice(-4)}`) }];
  }).slice(0, MAX_SENSORS);
}

/** The latest reading of each sensor from SensorPush's samples (POST /api/v1/samples). */
export function sensorPushReadings(json) {
  const sensors = json?.sensors && typeof json.sensors === "object" ? json.sensors : {};
  const out = new Map();
  for (const [id, samples] of Object.entries(sensors)) {
    if (!Array.isArray(samples)) continue;
    const latest = samples.filter((s) => s && Number.isFinite(Date.parse(s.observed))).sort((a, b) => Date.parse(b.observed) - Date.parse(a.observed))[0];
    const temperatureC = latest ? fahrenheitToC(latest.temperature) : null;
    if (latest && temperatureC !== null) out.set(id, { readAt: new Date(latest.observed), temperatureC, humidityPct: percent(latest.humidity) });
  }
  return out;
}

/** Readings are stored under the sensor's name; two sensors with one name get the brand and a number added. */
export function readingNames(sensors, brand, taken = []) {
  const used = new Set(taken);
  return sensors.map((s) => {
    let name = s.name;
    if (used.has(name)) name = `${s.name} (${brand})`;
    for (let n = 2; used.has(name); n++) name = `${s.name} (${brand} ${n})`;
    used.add(name);
    return { ...s, name };
  });
}

/** Whether a poll is due: at most every POLL_EVERY_MINUTES per farm, or every `minutes` (just before a camera capture: 1). */
export function pollDue(lastPollAt, now = Date.now(), minutes = POLL_EVERY_MINUTES) {
  const last = Date.parse(lastPollAt ?? "");
  return !Number.isFinite(last) || now - last >= minutes * 60_000;
}

/** "f•••@example.com": enough for the owner to recognise the account, without showing the whole address. */
export function maskEmail(email) {
  const [user, domain] = String(email).split("@");
  return domain ? `${user.slice(0, 1)}•••@${domain}` : "•••";
}

// Credentials are kept encrypted (AES-256-GCM) with a key derived from AUTH_SECRET, as the Wyze sign-in is.
const keyFrom = (authSecret) => createHash("sha256").update("flockence-sensor-accounts-v1:" + authSecret).digest();
export function seal(value, authSecret) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFrom(authSecret), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64url")).join(".");
}
export function unseal(sealed, authSecret) {
  try {
    const [iv, tag, data] = String(sealed).split(".").map((part) => Buffer.from(part, "base64url"));
    const decipher = createDecipheriv("aes-256-gcm", keyFrom(authSecret), iv);
    decipher.setAuthTag(tag);
    return JSON.parse(Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8"));
  } catch { return null; }
}

/** How far back the first history fill reaches, and how much one call asks for (SensorPush keeps minute samples). */
export const HISTORY_FIRST_DAYS = 30;
export const HISTORY_STEP_HOURS = 48;
export const HISTORY_LIMIT = 3000;
export const HISTORY_BUCKET_MINUTES = 5;

/**
 * SensorPush history (POST /api/v1/samples with startTime/stopTime): each sensor's samples averaged into 5-minute
 * readings, stamped at the start of the 5 minutes, oldest first, plus the newest sample time seen (where the next call
 * starts when the answer was cut short). Returns Map id -> { readings: [{ readAt, temperatureC, humidityPct }], newest }.
 */
export function sensorPushHistory(json, bucketMinutes = HISTORY_BUCKET_MINUTES) {
  const sensors = json?.sensors && typeof json.sensors === "object" ? json.sensors : {};
  const out = new Map();
  const size = bucketMinutes * 60_000;
  for (const [id, samples] of Object.entries(sensors)) {
    if (!Array.isArray(samples)) continue;
    const buckets = new Map();
    let newest = 0;
    for (const s of samples) {
      const at = Date.parse(s?.observed);
      const c = fahrenheitToC(s?.temperature);
      if (!Number.isFinite(at) || c === null) continue;
      newest = Math.max(newest, at);
      const key = Math.floor(at / size) * size;
      const b = buckets.get(key) ?? { c: 0, n: 0, h: 0, nh: 0 };
      b.c += c; b.n += 1;
      const h = percent(s?.humidity);
      if (h !== null) { b.h += h; b.nh += 1; }
      buckets.set(key, b);
    }
    const readings = [...buckets].sort(([a], [b]) => a - b).map(([key, b]) => ({
      readAt: new Date(key), temperatureC: Math.round((b.c / b.n) * 100) / 100, humidityPct: b.nh ? Math.round((b.h / b.nh) * 10) / 10 : null,
    }));
    out.set(id, { readings, newest: newest ? new Date(newest) : null });
  }
  return out;
}

/**
 * The next history window for one sensor: from where its history is filled to (or HISTORY_FIRST_DAYS back), at most
 * HISTORY_STEP_HOURS long, never past now. null when it is filled to within 15 minutes of now (live reads cover that).
 */
export function historyWindow(filledTo, now = Date.now()) {
  const from = Number.isFinite(Date.parse(filledTo)) ? Math.max(Date.parse(filledTo), now - HISTORY_FIRST_DAYS * 86_400_000) : now - HISTORY_FIRST_DAYS * 86_400_000;
  if (now - from < 15 * 60_000) return null;
  return { start: new Date(from), stop: new Date(Math.min(now, from + HISTORY_STEP_HOURS * 3_600_000)) };
}
