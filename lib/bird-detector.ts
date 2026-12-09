import { prisma } from "@/lib/prisma";
import { currentFarmId } from "@/lib/operations";
import { detectorCutoff, roboflowBoxes, summariseDetections } from "@/lib/detector-rules.mjs";
import { eggsSeen } from "@/lib/egg-watch-rules.mjs";

/**
 * The bird counter (Vision Intelligence phase 2): a separate detector service (services/detector) that finds each bird
 * in a picture. Built to run on its own GPU machine, so it scales apart from the web app, and SWITCHED OFF until then.
 *
 * It runs only when all of these are set:
 *   VISION_DETECTOR=on, DETECTOR_URL (https, or http on this machine), DETECTOR_TOKEN (32+ characters)
 * and the farm's own switch is on (Setting VISION_DETECTOR = "on"). When it is off, slow or down, inspections carry on
 * exactly as before; the counter only adds facts.
 *
 * Or, until the farm's own detector is trained, a Roboflow workflow (owner, 28 Nov 2026), set only in the server
 * environment: VISION_DETECTOR=on, ROBOFLOW_API_KEY, ROBOFLOW_WORKSPACE, ROBOFLOW_WORKFLOW_ID, and optionally
 * ROBOFLOW_CLASSES (default "chicken"). The picture goes to Roboflow's servers (serverless.roboflow.com) and each
 * picture is one call on the Roboflow account. The farm's own detector, when set, is used instead.
 */
const FARM_KEY = "VISION_DETECTOR";
const TIMEOUT_MS = 12_000;
// Extra models make a check longer. Measured on the VPS's CPU, 9 Dec 2026, 3 pictures: birds only 3.8 s, all four
// models 13 s. Heat checks add the panting model and egg cameras add the egg and cracked-egg models, so they wait longer.
export function detectorTimeoutMs({ panting = false, eggs = false }: { panting?: boolean; eggs?: boolean } = {}) {
  return TIMEOUT_MS + (panting ? 6_000 : 0) + (eggs ? 10_000 : 0);
}
const MAX_IN_FLIGHT = 4;
let inFlight = 0;

const slug = /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/;
export function roboflowConfigured(env: Record<string, string | undefined> = process.env) {
  return env.VISION_DETECTOR === "on" && (env.ROBOFLOW_API_KEY ?? "").trim().length >= 8
    && slug.test(env.ROBOFLOW_WORKSPACE ?? "") && slug.test(env.ROBOFLOW_WORKFLOW_ID ?? "");
}
const roboflowClasses = () => (process.env.ROBOFLOW_CLASSES ?? "chicken").split(",").map((c) => c.trim()).filter(Boolean).slice(0, 10);

export function detectorConfigured() {
  return ownDetectorConfigured() || roboflowConfigured();
}

function ownDetectorConfigured() {
  if (process.env.VISION_DETECTOR !== "on") return false;
  const token = process.env.DETECTOR_TOKEN ?? "";
  try {
    const url = new URL(process.env.DETECTOR_URL ?? "");
    const local = url.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname);
    return (url.protocol === "https:" || local) && !url.username && !url.password && token.length >= 32;
  } catch {
    return false;
  }
}

export async function detectorOnForFarm() {
  if (!detectorConfigured()) return false;
  const row = await prisma.setting.findUnique({ where: { farmId_key: { farmId: currentFarmId(), key: FARM_KEY } }, select: { value: true } });
  return row?.value === "on";
}

export async function setDetectorForFarm(on: boolean) {
  const farmId = currentFarmId(), value = on ? "on" : "off";
  await prisma.setting.upsert({ where: { farmId_key: { farmId, key: FARM_KEY } }, create: { farmId, key: FARM_KEY, value }, update: { value } });
}

const isBox = (b: unknown): b is number[] => Array.isArray(b) && b.length >= 5 && b.slice(0, 5).every((v) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1.0001);

/** Count the birds in up to 3 pictures (JPEG). Returns null when the counter is off, busy, slow or gives a bad answer. */
export async function countBirds(frames: Buffer[], fetcher: typeof fetch = fetch, { panting = false, eggs = false }: { panting?: boolean; eggs?: boolean } = {}) {
  if (!frames.length || !(await detectorOnForFarm())) return null;
  if (inFlight >= MAX_IN_FLIGHT) return null;   // never queue behind a slow detector; the check goes on without it
  inFlight += 1;
  try {
    if (!ownDetectorConfigured()) return await countWithRoboflow(frames.slice(0, 3), fetcher);
    const response = await fetcher(new URL("/detect", process.env.DETECTOR_URL).href, {
      method: "POST", signal: AbortSignal.timeout(detectorTimeoutMs({ panting, eggs })), redirect: "error",
      headers: { authorization: `Bearer ${process.env.DETECTOR_TOKEN}`, "content-type": "application/json" },
      body: JSON.stringify({ images: frames.slice(0, 3).map((f) => f.toString("base64")), ...(panting ? { panting: true } : {}), ...(eggs ? { eggs: true } : {}) }),
    });
    if (!response.ok) return null;
    const data = await response.json() as { model?: unknown; minScore?: unknown; frames?: { boxes?: unknown[]; panting?: unknown[]; eggs?: unknown[]; cracked?: unknown[] }[] };
    if (!Array.isArray(data.frames) || data.frames.length !== Math.min(3, frames.length)) return null;
    const boxes = data.frames.map((f) => (Array.isArray(f?.boxes) ? f.boxes.filter(isBox).slice(0, 5000) : []));
    // Open-beak boxes from the panting model, only when the service ran it for every frame.
    const beaks = data.frames.every((f) => Array.isArray(f?.panting)) ? data.frames.map((f) => (f.panting as unknown[]).filter(isBox).slice(0, 5000)) : null;
    // Eggs in view, only when the service ran the egg model for every frame (cameras with "Watch for eggs").
    const eggFrames = data.frames.every((f) => Array.isArray(f?.eggs)) ? data.frames.map((f) => (f.eggs as unknown[]).filter(isBox).slice(0, 2000)) : null;
    const crackedFrames = eggFrames && data.frames.every((f) => Array.isArray(f?.cracked)) ? data.frames.map((f) => (f.cracked as unknown[]).filter(isBox).slice(0, 2000)) : null;
    // Birds are counted at the detector's own cut-off (DETECTOR_MIN_SCORE), not a second, higher one here.
    return { ...summariseDetections(boxes, typeof data.model === "string" ? data.model.slice(0, 80) : "detector", beaks, detectorCutoff(data.minScore)), eggs: eggsSeen(eggFrames), cracked: eggsSeen(crackedFrames, 0.5) };
  } catch {
    return null;
  } finally {
    inFlight -= 1;
  }
}

/** One Roboflow workflow call per picture (at most 3, side by side). Null when any answer is missing or unreadable. */
async function countWithRoboflow(frames: Buffer[], fetcher: typeof fetch) {
  const url = `https://serverless.roboflow.com/${process.env.ROBOFLOW_WORKSPACE}/workflows/${process.env.ROBOFLOW_WORKFLOW_ID}`;
  const classes = roboflowClasses();
  const boxes = await Promise.all(frames.map(async (frame) => {
    const response = await fetcher(url, {
      method: "POST", signal: AbortSignal.timeout(TIMEOUT_MS), redirect: "error",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        api_key: process.env.ROBOFLOW_API_KEY,
        inputs: { image: { type: "base64", value: frame.toString("base64") }, classes: classes.join(", ") },
        use_cache: true,
      }),
    });
    if (!response.ok) return null;
    return roboflowBoxes(await response.json(), classes);
  }));
  if (boxes.some((b) => b === null)) return null;
  return { ...summariseDetections(boxes as number[][][], `roboflow:${String(process.env.ROBOFLOW_WORKFLOW_ID).slice(0, 60)}`), eggs: null as number | null, cracked: null as number | null };
}
