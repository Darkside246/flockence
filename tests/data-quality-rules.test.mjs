// Phase 12 / directive §31: the data-quality checks. Pure rules, plus checks that the farm's data-quality result and
// page carry what each issue affects, the records behind it and where to put it right.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DQ_VERSION, DQ_LIMITS, DQ_IMPACT, duplicateGroups, implausibleWeights, weighingGap, missingDays, staleSensors, openTransfers, sortIssues, withImpact } from "../lib/data-quality-rules.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const at = (iso) => new Date(iso);

test("the same entry saved twice within the window is one duplicate group; later or different entries are not", () => {
  const rows = [
    { id: "a", batchId: "f1", date: at("2026-12-01T00:00:00Z"), createdAt: at("2026-12-01T08:00:00Z"), qty: 3 },
    { id: "b", batchId: "f1", date: at("2026-12-01T00:00:00Z"), createdAt: at("2026-12-01T08:04:00Z"), qty: 3 },
    { id: "c", batchId: "f1", date: at("2026-12-01T00:00:00Z"), createdAt: at("2026-12-01T15:00:00Z"), qty: 3 },
    { id: "d", batchId: "f1", date: at("2026-12-01T00:00:00Z"), createdAt: at("2026-12-01T08:01:00Z"), qty: 4 },
    { id: "e", batchId: "f2", date: at("2026-12-01T00:00:00Z"), createdAt: at("2026-12-01T08:02:00Z"), qty: 3 },
  ];
  const groups = duplicateGroups(rows, (r) => String(r.qty));
  assert.deepEqual(groups.map((g) => g.map((r) => r.id)), [["a", "b"]]);
  assert.equal(DQ_LIMITS.duplicateWindowMinutes, 10);
});

test("broiler weights: grams typed as kg and sudden drops are flagged; normal growth is not", () => {
  const found = implausibleWeights([
    { id: "1", date: "2026-11-01", avgWeightKg: 0.5 },
    { id: "2", date: "2026-11-08", avgWeightKg: 1.1 },
    { id: "3", date: "2026-11-15", avgWeightKg: 0.7 },
    { id: "4", date: "2026-11-22", avgWeightKg: 2100 },
  ]);
  assert.deepEqual(found.map((f) => [f.id, f.kind]), [["3", "DROP"], ["4", "TOO_HEAVY"]]);
  assert.match(found[1].detail, /may be grams/);
});

test("weighing gap: young flocks are left alone, never-weighed and long gaps are raised", () => {
  const now = at("2026-12-04T12:00:00Z");
  assert.equal(weighingGap({ ageDays: 5, lastWeighed: null, now }), null);
  assert.equal(weighingGap({ ageDays: null, lastWeighed: null, now }), null, "unknown age is not guessed");
  assert.deepEqual(weighingGap({ ageDays: 20, lastWeighed: null, now }), { days: null, detail: "Day 20 and never weighed." });
  assert.equal(weighingGap({ ageDays: 20, lastWeighed: at("2026-11-30"), now }), null);
  assert.equal(weighingGap({ ageDays: 30, lastWeighed: at("2026-11-20"), now }).days, 14);
});

test("missing egg collection days are the days in the window with no record", () => {
  const days = missingDays({ recorded: [at("2026-12-01T07:00:00Z"), at("2026-12-03T18:00:00Z")], from: at("2026-12-01T09:00:00Z"), to: at("2026-12-04T10:00:00Z") });
  assert.deepEqual(days, ["2026-12-02", "2026-12-04"]);
});

test("a thermometer is stale after the limit, but long-retired ones are not raised", () => {
  const now = at("2026-12-04T12:00:00Z");
  const out = staleSensors([
    { sensor: "House 1", lastAt: at("2026-12-04T11:00:00Z") },
    { sensor: "House 2", lastAt: at("2026-12-02T12:00:00Z") },
    { sensor: "Old", lastAt: at("2026-10-01T12:00:00Z") },
  ], now);
  assert.deepEqual(out.map((s) => [s.sensor, s.hours]), [["House 2", 48]]);
});

test("only transfers this farm sent and nobody received after a few days are open", () => {
  const now = at("2026-12-04T12:00:00Z");
  const out = openTransfers([
    { ref: "T1", role: "SENDER", status: "PENDING", date: at("2026-11-28") },
    { ref: "T2", role: "SENDER", status: "PENDING", date: at("2026-12-03") },
    { ref: "T3", role: "RECEIVER", status: "PENDING", date: at("2026-11-20") },
    { ref: "T4", role: "SENDER", status: "RECEIVED", date: at("2026-11-20") },
  ], now);
  assert.deepEqual(out.map((t) => t.ref), ["T1"]);
});

test("issues to fix come first, then by area; every issue says what it affects", () => {
  const sorted = sortIssues([
    { area: "SENSOR", severity: "CHECK" }, { area: "WEIGHT", severity: "FIX" }, { area: "FLOCK", severity: "CHECK" }, { area: "FEED", severity: "FIX" },
  ]);
  assert.deepEqual(sorted.map((i) => i.severity + " " + i.area), ["FIX FEED", "FIX WEIGHT", "CHECK FLOCK", "CHECK SENSOR"]);
  for (const area of Object.keys(DQ_IMPACT)) assert.ok(withImpact({ area }).impact.length > 10, area);
  assert.equal(withImpact({ area: "X" }).impact, null, "an unknown area is not given a made-up impact");
  assert.equal(withImpact({ area: "FEED", impact: "Own text" }).impact, "Own text");
});

test("the farm's data-quality result runs the new checks, read-only, and returns version and limits", () => {
  const src = read("lib/farm-data.ts");
  for (const area of ["DUPLICATE", "WEIGHT", "EGGS", "SENSOR", "MOVEMENT"]) assert.match(src, new RegExp(`area: "${area}"`), area);
  assert.match(src, /feed store is below zero|below zero/i);
  assert.match(src, /version: DQ_VERSION,/);
  assert.match(src, /limits: DQ_LIMITS,/);
  assert.match(src, /issues: sortIssues\(issues\)\.map\(withImpact\)/);
  const body = src.slice(src.indexOf("export async function dataQuality"));
  assert.doesNotMatch(body.slice(0, body.indexOf("\nexport ", 10) > 0 ? body.indexOf("\nexport ", 10) : undefined), /\.(create|createMany|update|updateMany|upsert|delete|deleteMany)\(/, "checks never change records");
  assert.equal(DQ_VERSION, "data-quality-2");
});

test("the data-quality page shows the area, the records, what it affects and how the checks work", () => {
  const page = read("app/farm-data/page.tsx");
  assert.match(page, /Affects: \{i\.impact\}/);
  assert.match(page, /Records: \{i\.records\.join/);
  assert.match(page, /<summary>How these checks work<\/summary>/);
  assert.match(page, /aria-label=\{`Open: \$\{i\.title\}`\}/);
});
