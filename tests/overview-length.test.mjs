// Directive §50 (standardized layouts): the overview does not grow with the farm's history. Finished flocks are folded
// into one row under the active flock tracks; nothing is hidden for good and the lifecycle API is unchanged.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("finished flocks are folded into one row; active and planned flocks keep their tracks", () => {
  const t = read("components/flock-timeline.tsx");
  assert.match(t, /export const isFinishedFlock = \(status: string\) => status === "SLAUGHTERED" \|\| status === "CLOSED";/);
  assert.match(t, /const rows = all\.filter\(\(r\) => !isFinishedFlock\(r\.batch\.status\)\);/);
  assert.match(t, /<details className="card cx-timeline-finished">/);
  assert.match(t, /<summary>Finished flocks \(\{finished\.length\}\)/);
  assert.doesNotMatch(t.match(/<summary>[^]*?<\/summary>/)[0], /<Link/, "no link inside the summary (it would toggle the row)");
  assert.match(t, /href="\/batches">Flocks page<\/Link>/);
});

test("the lifecycle API still returns every broiler flock, for the other cards that use it", () => {
  const api = read("app/api/lifecycle/route.ts");
  assert.doesNotMatch(api, /status: \{ in:|status: "ACTIVE" \}/);
});
