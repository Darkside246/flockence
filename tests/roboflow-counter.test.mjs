import test from "node:test";
import assert from "node:assert/strict";
import { roboflowBoxes, summariseDetections } from "../lib/detector-rules.mjs";

const answer = { outputs: [{
  model_predictions: {
    image: { width: 1000, height: 500 },
    predictions: [
      { x: 100, y: 50, width: 40, height: 20, confidence: 0.91, class: "chicken" },
      { x: 990, y: 495, width: 40, height: 20, confidence: 0.55, class: "Chicken" },
      { x: 500, y: 250, width: 30, height: 30, confidence: 0.8, class: "feeder" },
      { x: 500, y: 250, width: 0, height: 30, confidence: 0.8, class: "chicken" },
      { x: "bad", y: 1, width: 1, height: 1, confidence: 0.9, class: "chicken" },
    ],
  },
  count_objects: 2,
}] };

test("roboflow: predictions are found wherever the workflow names them, as fractions of the picture", () => {
  const boxes = roboflowBoxes(answer, ["chicken"]);
  assert.deepEqual(boxes, [
    [0.08, 0.08, 0.12, 0.12, 0.91],
    [0.97, 0.97, 1, 1, 0.55],
  ]);
  assert.equal(roboflowBoxes(answer, []).length, 3, "no class filter keeps every valid prediction");
});

test("roboflow: an answer with no predictions block is unreadable, an empty one is zero birds", () => {
  assert.equal(roboflowBoxes({ outputs: [{ count: 3 }] }, ["chicken"]), null);
  assert.equal(roboflowBoxes(null, ["chicken"]), null);
  assert.deepEqual(roboflowBoxes({ outputs: [{ p: { image: { width: 10, height: 10 }, predictions: [] } }] }, ["chicken"]), []);
});

test("roboflow: its boxes feed the same bird count as the farm's own detector", () => {
  const summary = summariseDetections([roboflowBoxes(answer, ["chicken"])], "roboflow:test");
  assert.equal(summary.count, 2);
  assert.equal(summary.model, "roboflow:test");
});
