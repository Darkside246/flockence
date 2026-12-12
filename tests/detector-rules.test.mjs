import test from "node:test";
import assert from "node:assert/strict";
import { iou, confident, stillBirds, whereInPicture, summariseDetections } from "../lib/detector-rules.mjs";

test("box overlap", () => {
  assert.equal(iou([0, 0, 1, 1], [0, 0, 1, 1]), 1);
  assert.equal(iou([0, 0, 0.5, 0.5], [0.5, 0.5, 1, 1]), 0);
  assert.ok(Math.abs(iou([0, 0, 0.2, 0.2], [0.1, 0, 0.3, 0.2]) - 1 / 3) < 1e-9);
});

test("low-confidence and broken boxes are ignored", () => {
  assert.equal(confident([[0, 0, 0.1, 0.1, 0.9], [0, 0, 0.1, 0.1, 0.1], [0.2, 0.2, 0.1, 0.3, 0.9], "x"]).length, 1);
});

const bird = (x, y, s = 0.9) => [x, y, x + 0.05, y + 0.05, s];

test("a bird that stays put while others move is a still bird", () => {
  const frames = [
    [bird(0.1, 0.8), bird(0.5, 0.5), bird(0.7, 0.2)],
    [bird(0.1, 0.8), bird(0.55, 0.45), bird(0.75, 0.3)],
    [bird(0.1, 0.8), bird(0.6, 0.4), bird(0.8, 0.35)],
  ];
  const still = stillBirds(frames);
  assert.equal(still.length, 1);
  assert.equal(whereInPicture(still[0]), "lower left");
});

test("when nothing moved (all resting, or the same picture), stillness proves nothing", () => {
  const same = [bird(0.1, 0.8), bird(0.5, 0.5)];
  assert.deepEqual(stillBirds([same, same, same]), []);
  assert.deepEqual(stillBirds([same]), [], "one frame cannot show stillness");
});

test("the summary: the count in the clearest frame, and where the still birds are", () => {
  const s = summariseDetections([[bird(0.1, 0.8), bird(0.5, 0.5)], [bird(0.1, 0.8), bird(0.6, 0.4), bird(0.2, 0.2)]], "birds-v1");
  assert.equal(s.count, 3);
  assert.deepEqual(s.counts, [2, 3]);
  assert.equal(s.firstFrameBoxes.length, 2);
  assert.equal(s.boxes.length, 3);
  assert.equal(s.still.length, 1);
  assert.equal(s.still[0].where, "lower left");
  assert.equal(s.model, "birds-v1");
});

test("panting share: open beaks against the birds in the same clearest frame, only with enough birds", async () => {
  const { pantingShare, summariseDetections } = await import("../lib/detector-rules.mjs");
  const b = (i) => [0.01 * i, 0.5, 0.01 * i + 0.008, 0.52, 0.9];
  const birds = Array.from({ length: 40 }, (_, i) => b(i));
  const beaks = Array.from({ length: 10 }, (_, i) => b(i));
  assert.deepEqual(pantingShare(birds, beaks), { panting: 10, birds: 40, share: 0.25 });
  assert.equal(pantingShare(birds.slice(0, 5), beaks), null, "too few birds to say");
  const s = summariseDetections([birds.slice(0, 30), birds], "birds", [beaks.slice(0, 2), beaks]);
  assert.deepEqual(s.panting, { panting: 10, birds: 40, share: 0.25 }, "from the frame with the most birds");
  assert.equal(summariseDetections([birds], "birds").panting, null, "no panting model, no share");
});

test("birds are counted at the detector's own cut-off", async () => {
  const { detectorCutoff } = await import("../lib/detector-rules.mjs");
  assert.equal(detectorCutoff(0.25), 0.25);
  assert.equal(detectorCutoff(undefined), 0.35, "older detectors that do not say keep 0.35");
  assert.equal(detectorCutoff(0.01), 0.35, "nonsense is ignored");
  assert.equal(detectorCutoff("0.25"), 0.35);
  const frame = [bird(0.1, 0.1, 0.9), bird(0.3, 0.3, 0.3), bird(0.5, 0.5, 0.27), bird(0.7, 0.7, 0.2)];
  assert.equal(summariseDetections([frame], "birds").count, 1, "default stays 0.35");
  const s = summariseDetections([frame], "birds", null, 0.25);
  assert.equal(s.count, 3);
  assert.equal(s.boxes.length, 3);
});
