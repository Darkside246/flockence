import test from "node:test";
import assert from "node:assert/strict";
import { birdBalance } from "../lib/farm-engine.mjs";
import {
  countNeedsReason, feedToKg, lineageCheck, newTransferReference, slaughterOutcome, storeReconciliation, transferReceipt, validTransferReference,
} from "../lib/ledger-gap-rules.mjs";

const d = (s) => new Date(s + "T00:00:00.000Z");

test("live sales, household use, splits, merges and farm transfers each move the flock once, by their own kind", () => {
  const b = birdBalance({ initialBirds: 100, events: [
    { type: "MORTALITY", quantity: 2, date: d("2026-10-02") },
    { type: "LIVE_SALE", quantity: 10, date: d("2026-10-03") },
    { type: "HOUSEHOLD", quantity: 3, date: d("2026-10-04") },
    { type: "LINEAGE_OUT", quantity: 20, date: d("2026-10-05") },
    { type: "LINEAGE_IN", quantity: 5, date: d("2026-10-06") },
    { type: "FARM_TRANSFER_OUT", quantity: 15, date: d("2026-10-07") },
    { type: "FARM_TRANSFER_IN", quantity: 4, date: d("2026-10-08") },
    { type: "FARM_TRANSFER_RETURN", quantity: 1, date: d("2026-10-09") },
    { type: "SLAUGHTER", quantity: 30, date: d("2026-10-10") },
    { type: "SLAUGHTER_RETURN", quantity: 2, date: d("2026-10-10") },
  ] });
  assert.equal(b.ok, true);
  assert.equal(b.live, 100 - 2 - 10 - 3 - 20 + 5 - 15 + 4 + 1 - 30 + 2);
  assert.equal(b.liveSales, 10);
  assert.equal(b.household, 3);
  assert.equal(b.mortality, 2);
  assert.equal(b.lineageOut, 20);
  assert.equal(b.farmTransfersIn, 4);
  assert.equal(b.slaughterReturns, 2);
});

test("as-of counts before a later split are unchanged by it", () => {
  const events = [{ type: "LINEAGE_OUT", quantity: 40, date: d("2026-10-20") }];
  assert.equal(birdBalance({ initialBirds: 100, events, asOf: d("2026-10-19") }).live, 100);
  assert.equal(birdBalance({ initialBirds: 100, events, asOf: d("2026-10-20") }).live, 60);
});

test("more birds leaving than the flock had is refused, whatever the kind", () => {
  assert.equal(birdBalance({ initialBirds: 5, events: [{ type: "LIVE_SALE", quantity: 6, date: d("2026-10-02") }] }).ok, false);
});

test("feed entries normalise to kilograms; every bag size is stated, never assumed", () => {
  assert.deepEqual(feedToKg(4, "BAG:22.68"), { kg: 90.72, enteredQuantity: 4, enteredUnit: "BAG:22.68" });
  assert.deepEqual(feedToKg(2.5, "BAG:30"), { kg: 75, enteredQuantity: 2.5, enteredUnit: "BAG:30" });
  assert.equal(feedToKg(100, "LB").kg, 45.359);
  assert.equal(feedToKg(12.5, "kg").kg, 12.5);
  assert.equal(feedToKg(3, "BAG"), null);
  assert.equal(feedToKg(-1, "KG"), null);
});

test("slaughter: every bird sent is slaughtered, condemned, dead on arrival or rejected, exactly once", () => {
  assert.deepEqual(slaughterOutcome({ sent: 100, slaughtered: 90, condemned: 4, deadOnArrival: 2, rejected: 4, rejectionReason: "TOO_SMALL", rejectedDisposition: "RETURNED_TO_FARM" }),
    { ok: true, accepted: 90, unaccounted: 0, returnedToFarm: 4 });
  assert.equal(slaughterOutcome({ sent: 100, slaughtered: 95, condemned: 5 }).ok, true);
  assert.equal(slaughterOutcome({ sent: 100, slaughtered: 95, condemned: 4 }).ok, false);
  assert.equal(slaughterOutcome({ sent: 100, slaughtered: 96, condemned: 0, rejected: 4 }).ok, false, "rejected needs a reason");
  assert.equal(slaughterOutcome({ sent: 100, slaughtered: 96, rejected: 4, rejectionReason: "PAPERWORK", rejectedDisposition: "DESTROYED_AT_FACILITY" }).returnedToFarm, 0);
  assert.equal(slaughterOutcome({ sent: 10, slaughtered: 10, rejectionReason: "OTHER" }).ok, false);
});

test("transfer receipts: short needs a reason; deaths on the road are dead on arrival, returned birds go back, the rest stays unresolved", () => {
  assert.deepEqual(transferReceipt({ sent: 10, received: 10 }), { ok: true, status: "RECEIVED", short: 0, deadOnArrival: 0, returnedToSender: 0, unresolved: 0 });
  assert.equal(transferReceipt({ sent: 10, received: 8 }).ok, false);
  assert.deepEqual(transferReceipt({ sent: 10, received: 8, reason: "DIED_IN_TRANSIT" }), { ok: true, status: "PARTIAL", short: 2, deadOnArrival: 2, returnedToSender: 0, unresolved: 0 });
  assert.deepEqual(transferReceipt({ sent: 10, received: 7, reason: "REJECTED_RETURNED" }), { ok: true, status: "PARTIAL", short: 3, deadOnArrival: 0, returnedToSender: 3, unresolved: 0 });
  assert.equal(transferReceipt({ sent: 10, received: 0, reason: "REJECTED_RETURNED" }).status, "REJECTED");
  assert.equal(transferReceipt({ sent: 10, received: 8, reason: "MISCOUNT" }).unresolved, 2, "a miscount stays unresolved");
  assert.equal(transferReceipt({ sent: 10, received: 11 }).ok, false);
  assert.equal(transferReceipt({ sent: 10, received: 9.5 }).ok, false, "birds are whole");
  assert.deepEqual(transferReceipt({ sent: 50, received: 49.75, reason: "SPOILED", kind: "FEED" }), { ok: true, status: "PARTIAL", short: 0.25, deadOnArrival: 0, returnedToSender: 0, unresolved: 0.25 });
});

test("transfer references are readable and checked", () => {
  const ref = newTransferReference(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]));
  assert.equal(ref, "TR-2345-6789");
  assert.equal(validTransferReference(newTransferReference()), true);
  assert.equal(validTransferReference("tr-2345-6789"), true);
  assert.equal(validTransferReference("TR-0000-1111"), false);
});

test("store reconciliation: counts, purchases, transfers, issues and returns; spillage never touches the store", () => {
  const r = storeReconciliation({
    opening: { kg: 100, at: "2026-11-01T08:00:00Z" },
    closing: { kg: 120, at: "2026-11-04T08:00:00Z" },
    movements: [
      { kind: "PURCHASE", kg: 50, at: "2026-11-02T10:00:00Z" },
      { kind: "TRANSFER_IN", kg: 10, at: "2026-11-02T11:00:00Z" },
      { kind: "ISSUED", kg: 30, at: "2026-11-03T07:00:00Z" },
      { kind: "RETURNED", kg: 5, at: "2026-11-03T18:00:00Z" },
      { kind: "TRANSFER_OUT", kg: 8, at: "2026-11-03T19:00:00Z" },
      { kind: "PURCHASE", kg: 999, at: "2026-11-05T10:00:00Z" },
      { kind: "PURCHASE", kg: 999, at: "2026-10-30T10:00:00Z" },
    ],
  });
  assert.equal(r.status, "RECONCILED");
  assert.equal(r.bookKg, 100 + 50 + 10 - 30 + 5 - 8);
  assert.equal(r.varianceKg, 120 - 127);
  assert.equal(r.issuedKg, 30);
  assert.equal(r.returnedKg, 5);
});

test("without an opening count the period is not reconciled: no figure, never zero", () => {
  const r = storeReconciliation({ opening: null, closing: { kg: 80, at: "2026-11-04" }, movements: [{ kind: "PURCHASE", kg: 50, at: "2026-11-02" }] });
  assert.equal(r.status, "NOT_RECONCILED");
  assert.equal(r.bookKg, null);
  assert.equal(r.varianceKg, null);
  assert.equal(storeReconciliation({ opening: { kg: 80, at: "2026-11-04" }, closing: null }).status, "NOT_RECONCILED");
});

test("a count that differs from the books needs a reason", () => {
  assert.equal(countNeedsReason(127, 120), true);
  assert.equal(countNeedsReason(127, 126.8), false);
  assert.equal(countNeedsReason(null, 50), false);
});

test("split and merge legs are checked before anything is written", () => {
  assert.equal(lineageCheck({ kind: "SPLIT", sources: [{ batchId: "a", quantity: 0 }], targets: [{ quantity: 30 }, { existingBatchId: "b", quantity: 20 }] }).total, 50);
  assert.equal(lineageCheck({ kind: "SPLIT", sources: [{ batchId: "a" }, { batchId: "b" }], targets: [{ quantity: 3 }] }).ok, false);
  assert.equal(lineageCheck({ kind: "MERGE", sources: [{ batchId: "a", quantity: 10 }, { batchId: "b", quantity: 15 }], targets: [{ quantity: 0 }] }).total, 25);
  assert.equal(lineageCheck({ kind: "MERGE", sources: [{ batchId: "a", quantity: 10 }], targets: [{ existingBatchId: "a", quantity: 0 }] }).ok, false);
  assert.equal(lineageCheck({ kind: "SPLIT", sources: [{ batchId: "a" }], targets: [{ quantity: 2.5 }] }).ok, false);
});
