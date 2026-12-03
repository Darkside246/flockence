import test from "node:test";
import assert from "node:assert/strict";
import { memberRemovalRefusal, memberRowPrefix, memberSettingKeys } from "../lib/team-member-rules.mjs";

const owner = { id: "o1", role: "OWNER" };
const manager = { id: "m1", role: "MANAGER" };

test("owners remove anyone but themselves, and never the last owner", () => {
  assert.equal(memberRemovalRefusal(owner, { id: "w1", role: "WORKER" }, 1), null);
  assert.equal(memberRemovalRefusal(owner, { id: "m2", role: "MANAGER" }, 1), null);
  assert.equal(memberRemovalRefusal(owner, { id: "o2", role: "OWNER" }, 2), null);
  assert.equal(memberRemovalRefusal(owner, { id: "o2", role: "OWNER" }, 1), "LAST_OWNER");
  assert.equal(memberRemovalRefusal(owner, owner, 2), "SELF");
});

test("supervisors remove Farm Hands and Read Only people only", () => {
  assert.equal(memberRemovalRefusal(manager, { id: "w1", role: "WORKER" }, 1), null);
  assert.equal(memberRemovalRefusal(manager, { id: "r1", role: "READ_ONLY" }, 1), null);
  assert.equal(memberRemovalRefusal(manager, { id: "m2", role: "MANAGER" }, 1), "NOT_ALLOWED");
  assert.equal(memberRemovalRefusal(manager, owner, 2), "NOT_ALLOWED");
});

test("other roles and missing people are refused", () => {
  assert.equal(memberRemovalRefusal({ id: "w1", role: "WORKER" }, { id: "r1", role: "READ_ONLY" }, 1), "NOT_ALLOWED");
  assert.equal(memberRemovalRefusal(null, { id: "r1", role: "READ_ONLY" }, 1), "NOT_ALLOWED");
  assert.equal(memberRemovalRefusal(owner, null, 1), "NOT_FOUND");
});

test("the person's own settings and sign-in rows are matched exactly", () => {
  assert.deepEqual(memberSettingKeys("u1"), ["AUTH_PASSWORD::u1", "ACCOUNT_PREFERENCES_V1::u1", "TWO_FACTOR_V1::u1", "PEN_ASSIGN_V1::u1"]);
  const row = JSON.stringify({ userId: "u1", expiresAt: "2026-12-01T00:00:00.000Z" });
  assert.ok(row.startsWith(memberRowPrefix("u1")));
  assert.ok(!JSON.stringify({ userId: "u10", expiresAt: "x" }).startsWith(memberRowPrefix("u1")));
});
