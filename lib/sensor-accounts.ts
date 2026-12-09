import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { currentFarmId } from "@/lib/operations";
import { runAsFarm, runUnscoped } from "@/lib/farm-scope";
import { storeHistory, storeReadings } from "@/lib/thermometers";
import {
  GOVEE_API, HISTORY_LIMIT, SENSORPUSH_API, goveeReading, historyWindow, sensorPushHistory, goveeSensors, goveeStateRequest, maskEmail, pollDue, readingNames, seal,
  sensorPushReadings, sensorPushSensors, unseal, validEmail, validGoveeKey, type AccountSensor, type Provider,
} from "@/lib/sensor-account-rules.mjs";

/**
 * A farm's own sensor accounts (Settings → Devices). The owner connects Govee with their API key or SensorPush with
 * their email and password; Flockence lists the account's sensors, the owner ticks which to use, and the server reads
 * them every few minutes into ThermometerReading, where flock insights, Farm Vision and Oriya already look.
 * Credentials are kept encrypted per farm and never sent back to the browser. Only the two official API hosts are called.
 */

const PREFIX = "SENSOR_ACCOUNT_V1::";
type Sensor = AccountSensor & { on: boolean };
type Connection = {
  provider: Provider;
  connectedAt: string;
  sensors: Sensor[];
  lastPollAt?: string;
  lastError?: string;
  apiKey?: string;                       // Govee
  email?: string; password?: string;     // SensorPush
  token?: { access: string; expiresAt: number };
  /** SensorPush: each sensor's history is filled up to this time (ISO), by sensor id. */
  history?: Record<string, string>;
};

export class SensorAccountError extends Error {}

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET is not set");
  return s;
}

async function read(provider: Provider): Promise<Connection | null> {
  const row = await prisma.setting.findUnique({ where: { farmId_key: { farmId: currentFarmId(), key: PREFIX + provider } }, select: { value: true } });
  return row ? (unseal(row.value, secret()) as Connection | null) : null;
}
async function write(connection: Connection) {
  const farmId = currentFarmId(), key = PREFIX + connection.provider, value = seal(connection, secret());
  await prisma.setting.upsert({ where: { farmId_key: { farmId, key } }, create: { farmId, key, value }, update: { value } });
}

async function call(url: string, init: RequestInit): Promise<{ status: number; json: unknown }> {
  try {
    const response = await fetch(url, { ...init, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(10_000) });
    const text = (await response.text()).slice(0, 200_000);
    let json: unknown = null;
    try { json = JSON.parse(text); } catch { /* not JSON */ }
    return { status: response.status, json };
  } catch {
    return { status: 0, json: null };
  }
}

// ---- Govee ----
const goveeHeaders = (apiKey: string) => ({ "Govee-API-Key": apiKey, "Content-Type": "application/json", Accept: "application/json" });

async function goveeList(apiKey: string) {
  const r = await call(`${GOVEE_API}/router/api/v1/user/devices`, { headers: goveeHeaders(apiKey) });
  if (r.status === 401 || r.status === 403) throw new SensorAccountError("Govee did not accept that API key. Copy it again from Govee's email.");
  if (r.status === 429) throw new SensorAccountError("Govee is busy. Try again in a minute.");
  if (r.status !== 200) throw new SensorAccountError("Govee's cloud did not answer. Try again shortly.");
  return goveeSensors(r.json);
}

async function goveeRead(apiKey: string, sensor: Sensor) {
  const r = await call(`${GOVEE_API}/router/api/v1/device/state`, {
    method: "POST", headers: goveeHeaders(apiKey), body: JSON.stringify(goveeStateRequest(sensor, randomUUID())),
  });
  return r.status === 200 ? goveeReading(r.json) : null;
}

// ---- SensorPush ----
async function sensorPushToken(connection: Connection): Promise<string> {
  if (connection.token && connection.token.expiresAt > Date.now() + 60_000) return connection.token.access;
  const auth = await call(`${SENSORPUSH_API}/api/v1/oauth/authorize`, {
    method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ email: connection.email, password: connection.password }),
  });
  const authorization = (auth.json as { authorization?: string } | null)?.authorization;
  if (auth.status === 400 || auth.status === 401 || auth.status === 403 || (auth.status === 200 && !authorization)) {
    throw new SensorAccountError("SensorPush did not accept that email and password. If they are right, sign in once at dashboard.sensorpush.com and accept SensorPush's terms.");
  }
  if (auth.status !== 200 || !authorization) throw new SensorAccountError("SensorPush's cloud did not answer. Try again shortly.");
  const token = await call(`${SENSORPUSH_API}/api/v1/oauth/accesstoken`, {
    method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ authorization }),
  });
  const access = (token.json as { accesstoken?: string } | null)?.accesstoken;
  if (token.status !== 200 || !access) throw new SensorAccountError("SensorPush's cloud did not answer. Try again shortly.");
  connection.token = { access, expiresAt: Date.now() + 11 * 3600_000 }; // tokens last 12 hours
  return access;
}

async function sensorPushPost(connection: Connection, path: string, body: unknown) {
  const access = await sensorPushToken(connection);
  return call(`${SENSORPUSH_API}/api/v1${path}`, { method: "POST", headers: { Authorization: access, "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body) });
}

// ---- Connecting and choosing ----

/** Checks the credentials by listing the account's sensors, then saves them. Every sensor starts ticked. */
export async function connectSensorAccount(provider: Provider, input: { apiKey?: unknown; email?: unknown; password?: unknown }) {
  let connection: Connection;
  let found: AccountSensor[];
  if (provider === "GOVEE") {
    if (!validGoveeKey(input.apiKey)) throw new SensorAccountError("Paste the API key from Govee's email. It looks like 1a2b3c4d-....");
    const apiKey = input.apiKey.trim();
    found = await goveeList(apiKey);
    connection = { provider, apiKey, connectedAt: new Date().toISOString(), sensors: [] };
  } else {
    if (!validEmail(input.email) || typeof input.password !== "string" || !input.password || input.password.length > 200) {
      throw new SensorAccountError("Enter your SensorPush email and password.");
    }
    connection = { provider, email: input.email.trim(), password: input.password, connectedAt: new Date().toISOString(), sensors: [] };
    const r = await sensorPushPost(connection, "/devices/sensors", {});
    if (r.status !== 200) throw new SensorAccountError("SensorPush's cloud did not answer. Try again shortly.");
    found = sensorPushSensors(r.json);
  }
  const other = await read(provider === "GOVEE" ? "SENSORPUSH" : "GOVEE");
  connection.sensors = readingNames(found, provider === "GOVEE" ? "Govee" : "SensorPush", other?.sensors.map((s) => s.name) ?? []).map((s) => ({ ...s, on: true }));
  await write(connection);
  return connection.sensors.length;
}

export async function disconnectSensorAccount(provider: Provider) {
  await prisma.setting.deleteMany({ where: { farmId: currentFarmId(), key: PREFIX + provider } });
}

/** Ticks or unticks sensors. Ids that are not in the account are ignored. */
export async function chooseSensors(provider: Provider, on: string[]) {
  const connection = await read(provider);
  if (!connection) return false;
  const wanted = new Set(on);
  connection.sensors = connection.sensors.map((s) => ({ ...s, on: wanted.has(s.id) }));
  await write(connection);
  return true;
}

/** What the Settings card shows: never the key or password. */
export async function sensorAccountsStatus() {
  const farmId = currentFarmId();
  const out = [];
  for (const provider of ["GOVEE", "SENSORPUSH"] as Provider[]) {
    const c = await read(provider);
    if (!c) { out.push({ provider, connected: false as const }); continue; }
    const latest = c.sensors.length ? await prisma.thermometerReading.findMany({
      where: { farmId, source: provider, sensor: { in: c.sensors.map((s) => s.name) } },
      orderBy: { readAt: "desc" }, distinct: ["sensor"], select: { sensor: true, readAt: true, temperatureC: true, humidityPercent: true },
    }) : [];
    const byName = new Map(latest.map((r) => [r.sensor, r]));
    out.push({
      provider, connected: true as const, connectedAt: c.connectedAt, lastPollAt: c.lastPollAt ?? null, lastError: c.lastError ?? null,
      account: c.email ? maskEmail(c.email) : "API key saved",
      sensors: c.sensors.map((s) => {
        const r = byName.get(s.name);
        return { id: s.id, name: s.name, on: s.on, historyTo: provider === "SENSORPUSH" ? historyFilledTo(c, s.id) : null, reading: r ? { readAt: r.readAt.toISOString(), temperatureC: Number(r.temperatureC), humidityPercent: r.humidityPercent == null ? null : Number(r.humidityPercent) } : null };
      }),
    });
  }
  return out;
}

// ---- Reading ----

/**
 * Reads this farm's ticked sensors: on the 10-minute round, again just before each camera capture if the last read is
 * over a minute old (minMinutes 1), or now when forced (the Read now button). Failures are recorded, never thrown.
 */
export async function pollSensorAccounts(force = false, now = new Date(), minMinutes?: number) {
  let stored = 0;
  for (const provider of ["GOVEE", "SENSORPUSH"] as Provider[]) {
    const c = await read(provider);
    if (!c || (!force && !pollDue(c.lastPollAt, now.getTime(), minMinutes))) continue;
    const ticked = c.sensors.filter((s) => s.on);
    c.lastPollAt = now.toISOString();
    try {
      const readings: Array<{ sensor: string; readAt: Date; temperatureC: number; humidityPct: number | null }> = [];
      if (provider === "GOVEE" && c.apiKey) {
        for (const s of ticked) {
          const r = await goveeRead(c.apiKey, s);
          // Govee gives no reading time, so the reading is stamped when it was read.
          if (r) readings.push({ sensor: s.name, readAt: now, ...r });
        }
      } else if (provider === "SENSORPUSH" && ticked.length) {
        const r = await sensorPushPost(c, "/samples", { limit: 1, sensors: ticked.map((s) => s.id) });
        if (r.status === 200) {
          const latest = sensorPushReadings(r.json);
          for (const s of ticked) { const x = latest.get(s.id); if (x) readings.push({ sensor: s.name, ...x }); }
        }
      }
      stored += await storeReadings(readings, provider);
      // History in the background (SensorPush only: Govee's API gives no history). It reads SensorPush's cloud, where the
      // gateway already sent every minute's sample, so the thermometers are never woken and their batteries are not used.
      if (provider === "SENSORPUSH") stored += await fillSensorPushHistory(c, ticked, now);
      c.lastError = ticked.length && !readings.length ? "No sensor answered. Check the sensors are online in their own app." : undefined;
    } catch (error) {
      c.lastError = error instanceof SensorAccountError ? error.message : "The sensor cloud did not answer.";
    }
    await write(c);
  }
  return stored;
}

const HISTORY_CALLS_PER_ROUND = 2;

/**
 * Fills SensorPush history a step at a time: the last 30 days after connecting, then any gap (the server was down, the
 * gateway was offline and caught up later). At most 2 calls of 48 hours per 5-minute round, so a month takes about
 * 75 minutes for a few sensors and the account's API is never hammered. Readings are 5-minute averages labelled
 * SENSORPUSH_HISTORY; slots that already have a live reading are left alone.
 */
async function fillSensorPushHistory(c: Connection, ticked: Sensor[], now: Date) {
  let stored = 0, calls = 0;
  c.history = Object.fromEntries(Object.entries(c.history ?? {}).filter(([id]) => ticked.some((s) => s.id === id)));
  for (const s of ticked) {
    if (calls >= HISTORY_CALLS_PER_ROUND) break;
    const win = historyWindow(c.history[s.id], now.getTime());
    if (!win) continue;
    calls += 1;
    const r = await sensorPushPost(c, "/samples", { sensors: [s.id], startTime: win.start.toISOString(), stopTime: win.stop.toISOString(), limit: HISTORY_LIMIT });
    if (r.status !== 200) break;
    const got = sensorPushHistory(r.json).get(s.id);
    stored += await storeHistory(s.name, got?.readings ?? [], "SENSORPUSH_HISTORY");
    // Cut short (more samples than asked for): carry on from the newest sample; otherwise the whole window is done.
    const truncated = Boolean((r.json as { truncated?: unknown } | null)?.truncated);
    const next = truncated && got?.newest && got.newest > win.start ? got.newest : win.stop;
    c.history[s.id] = next.toISOString();
  }
  return stored;
}

/** How far back each ticked SensorPush sensor's history is filled (for Settings). */
export function historyFilledTo(c: { history?: Record<string, string> } | null, id: string) {
  return c?.history?.[id] ?? null;
}

/** Every farm with a sensor account, from the server's timer (app/api/internal/vision-rounds). */
export async function runAllSensorPolls(now = new Date()) {
  const rows = await runUnscoped(() => prisma.setting.findMany({ where: { key: { startsWith: PREFIX } }, select: { farmId: true }, distinct: ["farmId"] }));
  let stored = 0;
  for (const { farmId } of rows) stored += await runAsFarm(farmId, () => pollSensorAccounts(false, now)).catch(() => 0);
  return { farms: rows.length, stored };
}
