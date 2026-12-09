import test from "node:test";
import assert from "node:assert/strict";
import { SNAPS_KEPT, addSnap, countDrop, snapNote, stillAcrossSnaps } from "../lib/vision-snap-rules.mjs";

const bird = (x, y, s = 0.9) => [x, y, x + 0.05, y + 0.04, s];
const at = (minutes) => new Date(Date.UTC(2026, 11, 9, 13, 0) + minutes * 60_000).toISOString();
// A pen where one bird (lower left) never moves and the others move every 20 minutes.
const snapAt = (i, { deadToo = true, movers = 8 } = {}) => {
  const boxes = Array.from({ length: movers }, (_, k) => bird(0.3 + ((k * 0.07 + i * 0.031) % 0.6), 0.1 + ((k * 0.05 + i * 0.043) % 0.5)));
  if (deadToo) boxes.push(bird(0.1, 0.8));
  return { at: at(i * 20), boxes, count: boxes.length };
};

test("only the last 10 snaps are kept, oldest dropped, and stale snaps fall away", () => {
  let h = [];
  for (let i = 0; i < 14; i++) h = addSnap(h, snapAt(i));
  assert.equal(h.length, SNAPS_KEPT);
  assert.equal(h[0].at, at(4 * 20), "the four oldest are gone");
  const later = addSnap(h, { ...snapAt(0), at: at(14 * 20 + 13 * 60) });
  assert.equal(later.length, 1, "after a 13-hour gap only the new snap is kept");
});

test("a bird in the same place for an hour or more while others move is flagged", () => {
  let h = [];
  for (let i = 0; i < 5; i++) h = addSnap(h, snapAt(i));
  const still = stillAcrossSnaps(h);
  assert.equal(still.length, 1);
  assert.equal(still[0].where, "lower left");
  assert.equal(still[0].snaps, 5);
  assert.equal(still[0].minutes, 80);
  assert.match(snapNote(h), /stayed in exactly the same place/);
});

test("too short a time, or a whole pen resting, flags nothing", () => {
  let h = [];
  for (let i = 0; i < 3; i++) h = addSnap(h, snapAt(i));
  assert.deepEqual(stillAcrossSnaps(h), [], "40 minutes is not long enough");
  let resting = [];
  for (let i = 0; i < 6; i++) resting = addSnap(resting, { at: at(i * 20), boxes: [bird(0.1, 0.8), bird(0.5, 0.5), bird(0.7, 0.2)], count: 3 });
  assert.deepEqual(stillAcrossSnaps(resting), [], "nobody moved: resting in the heat or the same picture again");
});

test("fewer birds in view than in the earlier snaps is pointed out", () => {
  let h = [];
  for (let i = 0; i < 5; i++) h = addSnap(h, snapAt(i, { deadToo: false, movers: 30 }));
  assert.equal(countDrop(h), null);
  h = addSnap(h, snapAt(5, { deadToo: false, movers: 18 }));
  assert.deepEqual(countDrop(h), { now: 18, before: 30 });
  assert.match(snapNote(h), /Fewer birds are in view/);
});
