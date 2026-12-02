import test from "node:test";
import assert from "node:assert/strict";
import { checkChoices, dashboardCameras, readList, validCameraName, MAX_CAMERAS } from "../lib/dashboard-choices.mjs";

const sections = new Set(["cameras", "kpis"]);
const cams = [{ name: "Backyard" }, { name: "Side Door" }, { name: "Mini" }, { name: "Door" }, { name: "Outdoor 4 - E5A" }];

test("the dashboard shows every camera except the unticked ones, in the camera service's order", () => {
  assert.deepEqual(dashboardCameras(cams, ["Backyard", "Mini"]).map((c) => c.name), ["Side Door", "Door", "Outdoor 4 - E5A"]);
  assert.equal(dashboardCameras(cams, undefined).length, 5, "nothing saved: all shown");
  assert.equal(dashboardCameras(cams, ["Gone camera"]).length, 5, "a removed camera's name changes nothing");
});

test("saves: either list, refused when wrong rather than silently dropped", () => {
  assert.deepEqual(checkChoices({ hiddenCameras: ["Backyard", "Backyard", "Mini"] }, sections).choices, { hiddenCameras: ["Backyard", "Mini"] });
  assert.deepEqual(checkChoices({ hiddenSections: ["kpis"] }, sections).choices, { hiddenSections: ["kpis"] });
  assert.deepEqual(checkChoices({ hiddenCameras: [] }, sections).choices, { hiddenCameras: [] }, "ticking all again");
  assert.match(checkChoices({ hiddenSections: ["nope"] }, sections).error, /Unknown/);
  assert.match(checkChoices({ hiddenCameras: ["../etc"] }, sections).error, /camera names/);
  assert.match(checkChoices({ hiddenCameras: Array.from({ length: MAX_CAMERAS + 1 }, (_, i) => "c" + i) }, sections).error, /camera names/);
  assert.match(checkChoices({}, sections).error, /Nothing/);
  assert.match(checkChoices(null, sections).error, /Nothing/);
});

test("stored lists are read leniently: a bad value shows everything", () => {
  assert.deepEqual(readList('["Mini","Mini",3,""]', validCameraName), ["Mini"]);
  assert.deepEqual(readList("not json", validCameraName), []);
  assert.deepEqual(readList(null, validCameraName), []);
  assert.deepEqual(readList('{"a":1}', validCameraName), []);
});
