// Phase 7b (directive §13, KI-10): what is already recorded for a flock on a day is shown as information on every form
// that could record it again, and is never turned into a prefilled count.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dayRecordsNotice, summarizeDay } from "../lib/day-records.mjs";

test("summarizeDay adds up losses by kind, feed in kg, the egg collection and weights", () => {
  const day = summarizeDay({
    losses: [{ quantity: 3, kind: "DIED" }, { quantity: 2, kind: "CULLED" }, { quantity: 1, kind: null }],
    feed: [{ quantityKg: "25.5" }, { quantityKg: 12.25 }],
    eggs: [{ totalEggs: 410 }],
    weights: [{}],
  });
  assert.deepEqual(day, { losses: { died: 4, culled: 2, entries: 3 }, feed: { kg: 37.75, entries: 2 }, eggs: { total: 410, entries: 1 }, weights: { entries: 1 } });
  assert.deepEqual(summarizeDay(), { losses: { died: 0, culled: 0, entries: 0 }, feed: { kg: 0, entries: 0 }, eggs: { total: null, entries: 0 }, weights: { entries: 0 } });
});

test("a loss form warns about losses already recorded that day, and only about losses", () => {
  const day = summarizeDay({ losses: [{ quantity: 3, kind: "DIED" }], feed: [{ quantityKg: 25 }] });
  const notice = dayRecordsNotice(day, "MORTALITY", "2026-12-03");
  assert.match(notice, /Already recorded for this flock on 2026-12-03: 3 birds died \(1 record\)/);
  assert.match(notice, /only birds not already counted/);
  assert.doesNotMatch(notice, /feed/);
});

test("the daily flock check lists every kind of record it could repeat", () => {
  const day = summarizeDay({ losses: [{ quantity: 1, kind: "CULLED" }], feed: [{ quantityKg: 50 }], weights: [{}, {}] });
  const notice = dayRecordsNotice(day, "DAILY_CHECK", "2026-12-03");
  assert.match(notice, /1 bird culled/);
  assert.match(notice, /50 kg of feed put out/);
  assert.match(notice, /2 weight records/);
  assert.match(notice, /Enter only what is not recorded yet/);
});

test("nothing recorded, or nothing that this activity would repeat, means no notice", () => {
  assert.equal(dayRecordsNotice(summarizeDay(), "DAILY_CHECK"), null);
  assert.equal(dayRecordsNotice(summarizeDay({ feed: [{ quantityKg: 5 }] }), "MORTALITY"), null);
  assert.equal(dayRecordsNotice(null, "FEED"), null);
  assert.equal(dayRecordsNotice(summarizeDay({ losses: [{ quantity: 1 }] }), "EXPENSE"), null);
});

test("eggs and weights say that saving again replaces or updates, since those routes keep one record", () => {
  assert.match(dayRecordsNotice(summarizeDay({ eggs: [{ totalEggs: 300 }] }), "EGGS"), /egg collection of 300 eggs.*replaces/);
  assert.match(dayRecordsNotice(summarizeDay({ weights: [{}] }), "WEIGHT"), /1 weight record.*updates/);
});

test("the forms that can repeat a loss or feed show the notice, and never prefill a count from it", () => {
  for (const [file, type] of [["components/daily-flock-check-form.tsx", "DAILY_CHECK"], ["components/feed-used.tsx", "FEED"], ["components/record-activity.tsx", "e.type"]]) {
    const source = readFileSync(new URL("../" + file, import.meta.url), "utf8");
    assert.match(source, /<DayRecordsNotice /, file);
    assert.ok(source.includes(type === "e.type" ? "type={e.type}" : `type="${type}"`), file);
  }
  const notice = readFileSync(new URL("../components/day-records-notice.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(notice, /set(Quantity|Amount|DiedCount|FeedKg)/, "the notice only displays; it sets no form field");
});
