import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const form = readFileSync(new URL("../components/daily-flock-check-form.tsx", import.meta.url), "utf8");

test("the daily check is grouped in the directive §41 sections, in order", () => {
  const legends = [...form.matchAll(/<fieldset className="check-section">\s*<legend>([^<]+)<\/legend>/g)].map((m) => m[1]);
  assert.deepEqual(legends, ["Flock and date", "Mortality", "Feed and water", "Weight", "Environment", "Welfare observations", "Notes"]);
  assert.match(form, /<div className="check-submit">[\s\S]*Save today's flock check/, "submission comes last");
  assert.ok(form.indexOf('className="check-submit"') > form.lastIndexOf("<legend>Notes</legend>"));
});

test("every field of the check is still there", () => {
  for (const label of [
    "<label>Batch<select", "<label>Date<input value={date}", "Birds that died (count these first)", "How the dead birds were disposed of",
    "Cause, if known", "Birds culled (optional)", "Live birds (only if you counted them)", "Feed put in the feeders", "Which measure",
    "Left in the feeders kg (if weighed)", "Spilt or spoiled kg", "Taken back to the store kg", "Water meter or tank", "Reading litres",
    "Refilled since the last reading litres", "Water used litres", "Average weight kg", "Birds weighed", "House temperature °C",
    "House humidity %", "Ammonia ppm", "Litter condition", "Panting observed", "Wing spreading observed", "Notes for today",
  ]) assert.ok(form.includes(label), label);
});

test("known context is filled in, never typed: live birds, the house and today's records", () => {
  assert.match(form, /<LiveBirdsPanel ledger=\{ledger\} date=\{date\}\/>/);
  assert.match(form, /<DayRecordsNotice batchId=\{batchId\} date=\{date\} type="DAILY_CHECK"/);
  assert.match(form, /House: <strong>\{selectedBatch\.placementHouse \|\| "not set on the flock"\}<\/strong>/);
  assert.match(form, /placementHouse\?: string \| null/);
});

test("offline capture and blank-means-not-recorded are unchanged", () => {
  assert.match(form, /enqueue\(payload\)/);
  assert.match(form, /A queued record is not authoritative until Flockence accepts it/);
  assert.match(form, /temperatureC: numberOrNull\(temperatureC\)/);
  assert.match(form, /never as 0/);
});
