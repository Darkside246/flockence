// The bird counter (Vision Intelligence phase 2, 2026-11-27): pure rules, so they can be tested. The counter is a
// separate detector service (services/detector) that returns one box per bird it finds in each picture. It is switched
// off until there is a machine to run it (lib/bird-detector.ts). These rules turn its boxes into what Vision uses.

/** Overlap of two boxes [x1, y1, x2, y2] (intersection over union, 0 to 1). */
export function iou(a, b) {
  const w = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]));
  const h = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const inter = w * h;
  const union = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter;
  return union > 0 ? inter / union : 0;
}

/** Boxes the detector is at least `minScore` sure of. Box: [x1, y1, x2, y2, score], coordinates 0..1 of the picture. */
export function confident(boxes, minScore = 0.35) {
  return (boxes ?? []).filter((b) => Array.isArray(b) && b.length >= 5 && b[4] >= minScore && b[2] > b[0] && b[3] > b[1]);
}

/**
 * Birds that did not move: in every frame a box overlaps the first frame's box almost exactly, while other birds moved.
 * Only meaningful when frames are a few seconds or more apart (video samples, recordings). Returns boxes from frame 1.
 */
export function stillBirds(frames, { sameIou = 0.85, minMovedShare = 0.2, minScore = 0.35 } = {}) {
  if (!Array.isArray(frames) || frames.length < 2) return [];
  const [first, ...rest] = frames.map((f) => confident(f, minScore));
  if (!first.length) return [];
  const stays = (box) => rest.every((boxes) => boxes.some((b) => iou(box, b) >= sameIou));
  const still = first.filter(stays);
  // If almost nothing moved (a still picture repeated, or all birds resting), stillness says nothing.
  if (first.length - still.length < Math.max(1, Math.round(first.length * minMovedShare))) return [];
  return still;
}

/** Where in the picture a box is, in words the farmer can find ("lower left", "middle"). */
export function whereInPicture(box) {
  const cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2;
  const col = cx < 1 / 3 ? "left" : cx > 2 / 3 ? "right" : "centre";
  const row = cy < 1 / 3 ? "upper" : cy > 2 / 3 ? "lower" : "middle";
  return row === "middle" && col === "centre" ? "middle" : `${row} ${col}`;
}

/**
 * The cut-off the app uses on the farm's own detector: whatever the detector says it used (DETECTOR_MIN_SCORE), so the
 * cut-off is set in one place. Older detectors do not say; then 0.35, as before. Kept between 0.1 and 0.9.
 */
export function detectorCutoff(reported) {
  return typeof reported === "number" && Number.isFinite(reported) && reported >= 0.1 && reported <= 0.9 ? reported : 0.35;
}

/** What the counter adds to an inspection: the count in the clearest frame and the still birds. */
export function summariseDetections(frames, model, pantingFrames = null, minScore = 0.35) {
  const counts = frames.map((f) => confident(f, minScore).length);
  const still = stillBirds(frames, { minScore });
  const clearest = counts.length ? counts.indexOf(Math.max(...counts)) : -1;
  // The clearest frame's boxes, kept with the camera's last snaps (lib/vision-snap-rules.mjs) to compare over hours.
  const boxes = clearest >= 0 ? confident(frames[clearest], minScore) : [];
  // Panting in the same clearest frame, when the panting model ran (heat checks only).
  const panting = clearest >= 0 && Array.isArray(pantingFrames?.[clearest]) ? pantingShare(frames[clearest], pantingFrames[clearest]) : null;
  return { model, counts, count: counts.length ? Math.max(...counts) : 0, still: still.map((b) => ({ where: whereInPicture(b), box: b.slice(0, 4).map((v) => Math.round(v * 1000) / 1000) })), boxes, firstFrameBoxes: confident(frames[0], minScore), panting };
}

/**
 * Roboflow Workflows answer (owner, 28 Nov 2026): the farm's own Roboflow workflow can be the bird counter. Its outputs
 * are named by whoever built the workflow, so the predictions are found wherever they are: any object holding
 * `image: { width, height }` and `predictions: [{ x, y, width, height, confidence }]` (x and y are the box centre in
 * pixels). Returns boxes [x1, y1, x2, y2, score] as fractions of the picture, or null when there are none to read.
 * `classes` limits which predictions count (for example "chicken"); empty means every prediction.
 */
export function roboflowBoxes(answer, classes = []) {
  const wanted = new Set(classes.map((c) => String(c).trim().toLowerCase()).filter(Boolean));
  const found = [];
  let sawPredictions = false;
  const visit = (node, depth) => {
    if (!node || typeof node !== "object" || depth > 8 || found.length > 5000) return;
    if (Array.isArray(node)) { for (const item of node.slice(0, 200)) visit(item, depth + 1); return; }
    const w = Number(node.image?.width), h = Number(node.image?.height);
    if (Array.isArray(node.predictions) && w > 0 && h > 0) {
      sawPredictions = true;
      for (const p of node.predictions.slice(0, 5000)) {
        const x = Number(p?.x), y = Number(p?.y), bw = Number(p?.width), bh = Number(p?.height), score = Number(p?.confidence);
        if (![x, y, bw, bh, score].every(Number.isFinite) || bw <= 0 || bh <= 0) continue;
        if (wanted.size && !wanted.has(String(p?.class ?? "").trim().toLowerCase())) continue;
        const box = [(x - bw / 2) / w, (y - bh / 2) / h, (x + bw / 2) / w, (y + bh / 2) / h].map((v) => Math.min(1, Math.max(0, v)));
        if (box[2] > box[0] && box[3] > box[1]) found.push([...box.map((v) => Math.round(v * 10000) / 10000), Math.round(Math.min(1, Math.max(0, score)) * 1000) / 1000]);
      }
      return;
    }
    for (const value of Object.values(node)) visit(value, depth + 1);
  };
  visit(answer, 0);
  return sawPredictions ? found : null;
}

/** Fewest birds in view for a panting share to mean anything. */
export const PANTING_MIN_BIRDS = 10;

/**
 * Share of the birds in view that are panting: open beaks (the panting model, owner's heat watch, Dec 2026) against
 * the birds counted in the same picture. Returns { panting, birds, share } or null when too few birds are in view.
 */
export function pantingShare(birdBoxes, beakBoxes, minScore = 0.35) {
  const birds = confident(birdBoxes, minScore).length;
  if (birds < PANTING_MIN_BIRDS) return null;
  const panting = Math.min(birds, confident(beakBoxes, minScore).length);
  return { panting, birds, share: Math.round((panting / birds) * 100) / 100 };
}
