import test from "node:test";
import assert from "node:assert/strict";
import { PROVENANCE, VOIDABLE, madeByDailyCheck, snapshotOf, voidReason, voidRefusal } from "../lib/record-integrity-rules.mjs";

test("only losses, feed purchases and feed use can be cancelled here", () => {
  assert.deepEqual(VOIDABLE, ["MortalityEvent", "FeedPurchase", "FeedUsage"]);
  assert.equal(voidRefusal("SlaughterEvent", "abc", "wrong flock"), "NOT_VOIDABLE");
  assert.equal(voidRefusal("FeedUsage", "abc", "entered twice"), null);
});

test("records written by a daily flock check are changed on the check", () => {
  assert.equal(madeByDailyCheck("FeedUsage", "daily:123"), true);
  assert.equal(madeByDailyCheck("MortalityEvent", "daily-died:abc"), true);
  assert.equal(madeByDailyCheck("MortalityEvent", "daily-culled:abc"), true);
  assert.equal(madeByDailyCheck("MortalityEvent", "cm1xyz"), false);
  assert.equal(voidRefusal("FeedUsage", "daily:123", "entered twice"), "DAILY_CHECK");
});

test("a reason is required, and ids are checked", () => {
  assert.equal(voidRefusal("FeedPurchase", "feed:abc-123", ""), "REASON");
  assert.equal(voidRefusal("FeedPurchase", "feed:abc-123", "  x "), "REASON");
  assert.equal(voidReason("  typed   the wrong   flock "), "typed the wrong flock");
  assert.equal(voidReason("y".repeat(400)).length, 300);
  assert.equal(voidRefusal("FeedPurchase", "bad id with spaces", "entered twice"), "BAD_ID");
  assert.equal(voidRefusal("FeedPurchase", 42, "entered twice"), "BAD_ID");
});

test("the snapshot keeps the record exactly: decimals as text, dates as ISO", () => {
  const decimal = { toFixed: () => "12.500", toString: () => "12.5" };
  const row = { id: "f1", date: new Date("2026-11-30T00:00:00.000Z"), quantityKg: decimal, costMinor: 1250, note: null, leftoverKg: undefined };
  assert.deepEqual(snapshotOf(row), { id: "f1", date: "2026-11-30T00:00:00.000Z", quantityKg: "12.5", costMinor: 1250, note: null, leftoverKg: null });
});

test("provenance classes: self-reported is the default and never 'verified'", () => {
  assert.equal(PROVENANCE[0], "SELF_REPORTED");
  assert.ok(!PROVENANCE.some((p) => /VERIFIED/.test(p)));
});
