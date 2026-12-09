import test from "node:test";
import assert from "node:assert/strict";
import { eggMessage, eggsSeen, nextEggWatch, normaliseEggWatch } from "../lib/egg-watch-rules.mjs";

const H = 3_600_000;
const run = (counts, step = 20 * 60_000, settings) => {
  let state = null; const out = [];
  counts.forEach((count, i) => { const r = nextEggWatch(state, { count, at: i * step }, settings); state = r.state; out.push(r.send ?? (r.pickedUp ? "PICKED" : "-")); });
  return out;
};

test("two checks in a row before a message, one message per lot, then picked up", () => {
  assert.deepEqual(run([8, 0, 8, 9, 10, 1, 7, 7]), ["-", "-", "-", "EGGS", "-", "PICKED", "-", "EGGS"]);
});

test("one reminder after the reminder time, never more", () => {
  const counts = Array.from({ length: 12 }, () => 9); // every 20 min for 4 hours
  const out = run(counts, 20 * 60_000, { minEggs: 6, remindHours: 2 });
  assert.equal(out.filter((s) => s === "EGGS").length, 1);
  assert.equal(out.filter((s) => s === "REMINDER").length, 1);
  assert.equal(out.indexOf("REMINDER"), 7, "2 hours after the first message");
});

test("a long gap starts the count again, and a middling count neither alerts nor clears", () => {
  let r = nextEggWatch(null, { count: 8, at: 0 });
  r = nextEggWatch(r.state, { count: 8, at: 7 * H });
  assert.equal(r.send, null, "old sighting does not join a new one");
  assert.deepEqual(run([8, 8, 4, 8]), ["-", "EGGS", "-", "-"], "4 eggs: not picked up, so no second message");
});

test("eggs in view, settings and messages", () => {
  assert.equal(eggsSeen([[[0, 0, 0.1, 0.1, 0.9], [0, 0, 0.1, 0.1, 0.3]], [[0, 0, 0.1, 0.1, 0.5], [0, 0, 0.1, 0.1, 0.6], [0, 0, 0.1, 0.1, 0.7]]]), 3);
  assert.equal(eggsSeen(null), null);
  assert.deepEqual(normaliseEggWatch(undefined), { ok: true, eggWatch: { minEggs: 6, remindHours: 2 } });
  assert.equal(normaliseEggWatch({ minEggs: 0 }).ok, false);
  assert.equal(normaliseEggWatch({ remindHours: 5 }).ok, false);
  assert.match(eggMessage("EGGS", { count: 12, penName: "Pen 2", cameraName: "Nest cam" }), /Eggs to pick up in Pen 2: about 12/);
  assert.match(eggMessage("REMINDER", { count: 12, penName: null, cameraName: "Nest cam" }), /still waiting in Nest cam/);
  assert.match(eggMessage("EGGS", { count: 12, penName: "Pen 2", cameraName: "Nest cam", cracked: 2 }), /2 may be cracked\.$/);
  assert.doesNotMatch(eggMessage("EGGS", { count: 12, penName: "Pen 2", cameraName: "Nest cam", cracked: 0 }), /cracked/);
});

test("the schedule keeps each camera's egg switch and the farm's egg watch settings", async () => {
  const { normaliseSchedule } = await import("../lib/vision-schedule-rules.mjs");
  const r = normaliseSchedule({ enabled: true, cameras: { "Nest cam": { everyHours: 2, mode: "still", category: "PEN", eggs: true }, "Pen cam": { everyHours: 2, mode: "still", category: "PEN" } }, eggWatch: { minEggs: 10, remindHours: 8 } });
  assert.equal(r.ok, true);
  assert.equal(r.schedule.cameras["Nest cam"].eggs, true);
  assert.equal(r.schedule.cameras["Pen cam"].eggs, undefined);
  assert.deepEqual(r.schedule.eggWatch, { minEggs: 10, remindHours: 8 });
});
