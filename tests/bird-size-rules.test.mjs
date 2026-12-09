import test from "node:test";
import assert from "node:assert/strict";
import { cleanBoxes, cellOf, checkSizes, addCheck, daySize, DAYS_KEPT } from "../lib/bird-size-rules.mjs";

const box = (x, y, w = 0.04, s = 0.9) => [x, y, x + w, y + w, s];

test("only sure, whole, separate birds are measured", () => {
  const a = box(0.2, 0.2), touching = box(0.21, 0.21), edge = [0, 0.5, 0.05, 0.55, 0.9], unsure = box(0.6, 0.6, 0.04, 0.3), alone = box(0.5, 0.5);
  assert.deepEqual(cleanBoxes([a, touching, edge, unsure, alone]), [alone], "overlapping pair, edge and unsure dropped");
});

test("grid parts of the picture", () => {
  assert.equal(cellOf(box(0.05, 0.05)), 0);
  assert.equal(cellOf(box(0.45, 0.45)), 4);
  assert.equal(cellOf([0.9, 0.9, 1, 1, 0.9]), 8);
});

test("a part needs three clean birds; its size is the median", () => {
  const three = [box(0.05, 0.05, 0.02), box(0.15, 0.05, 0.04), box(0.25, 0.05, 0.06)];
  const sizes = checkSizes([...three, box(0.5, 0.5), box(0.6, 0.5)]);
  assert.equal(sizes[0].n, 3);
  assert.ok(Math.abs(sizes[0].logArea - Math.log(0.04 * 0.04)) < 1e-9);
  assert.equal(sizes[4], null, "two birds are not enough");
});

test("daytime checks add up per day; night checks and old days are dropped", () => {
  const birds = [box(0.05, 0.05, 0.04), box(0.15, 0.05, 0.04), box(0.25, 0.05, 0.04)];
  let h = addCheck(null, { day: "2026-12-09", hour: 9, boxes: birds });
  h = addCheck(h, { day: "2026-12-09", hour: 13, boxes: birds });
  assert.deepEqual(addCheck(h, { day: "2026-12-09", hour: 22, boxes: birds }), h, "night check ignored");
  const d = daySize(h.days["2026-12-09"], 0);
  assert.equal(d.checks, 2);
  assert.equal(d.birds, 6);
  assert.ok(Math.abs(d.area - 0.0016) < 1e-6);
  assert.equal(daySize(h.days["2026-12-09"], 4), null);
  const later = new Date(Date.parse("2026-12-09") + (DAYS_KEPT + 1) * 86_400_000).toISOString().slice(0, 10);
  h = addCheck(h, { day: later, hour: 10, boxes: birds });
  assert.equal(h.days["2026-12-09"], undefined, "older than the days kept");
  assert.deepEqual(addCheck(null, { day: "2026-12-09", hour: 10, boxes: [] }), { days: {} }, "nothing measured, nothing stored");
});
