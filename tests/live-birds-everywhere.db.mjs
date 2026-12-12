// Flockence 2.0 Phase 2a-2 (KI-01): the last places that worked out live birds from the latest bird count row now use
// the flock ledger. A flock that had birds added after placement can lose more birds than it was first placed with;
// a stale "Calculated after" projection moves nothing; a flock whose records do not add up shows "not known", never 0.
// Covers /api/mortality, /api/weights, batchSummary (reports), the performance summary and Farm Vision's flock context.
// Needs a disposable database (its name must end in _test), after `npx prisma db push`:
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/live-birds-everywhere.db.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const databaseUrl = new URL(process.env.DATABASE_URL ?? "postgresql://localhost");
if (!/^\/[A-Za-z0-9_]+_test$/.test(databaseUrl.pathname)) {
  console.error("Refusing: DATABASE_URL must name a disposable database ending in _test.");
  process.exit(2);
}
process.env.AUTH_SECRET ??= "t".repeat(40);

const { prisma } = await import("../lib/prisma.ts");
const { runAsFarm, runUnscoped } = await import("../lib/farm-scope.ts");
const { createSession, SESSION_COOKIE } = await import("../lib/auth.ts");
const { batchSummary } = await import("../lib/operations.ts");
const { getPoultryPerformance } = await import("../lib/poultry-performance.ts");
const { inspectionContext } = await import("../lib/vision-context.ts");
const mortality = await import("../app/api/mortality/route.ts");
const weights = await import("../app/api/weights/route.ts");

const A = "live-all-" + randomUUID().slice(0, 6);
const day = (s) => new Date(s + "T00:00:00.000Z");
let cookie = "", grown = "", broken = "";

const send = async (handler, path, body) => {
  const response = await handler(new Request("http://flockence.test" + path, { method: "POST", headers: { "Content-Type": "application/json", cookie }, body: JSON.stringify({ submissionId: randomUUID(), ...body }) }));
  return { status: response.status, data: await response.json() };
};
const inFarm = (fn) => runAsFarm(A, fn);

test.before(async () => {
  await runUnscoped(() => prisma.farm.create({ data: { id: A, name: "Live birds everywhere farm" } }));
  await inFarm(async () => {
    const user = await prisma.user.create({ data: { name: "Owner", email: `${A}@example.test`, role: "OWNER" } });
    cookie = `${SESSION_COOKIE}=${encodeURIComponent((await createSession(user.id)).token)}`;
    const flock = await prisma.batch.create({ data: { name: "Grown flock", startDate: day("2026-10-01"), initialChicks: 100, chickCostMinor: 0, status: "ACTIVE", productionType: "BROILER" } });
    grown = flock.id;
    // 50 more birds join on 5 October; a stale projection claims only 10 birds.
    await prisma.birdMovement.create({ data: { farmId: A, batchId: grown, date: day("2026-10-05"), type: "ADDITION", quantity: 50 } });
    await prisma.birdCount.create({ data: { batchId: grown, date: day("2026-10-06"), liveCount: 10, note: "Calculated after bird addition" } });
    const bad = await prisma.batch.create({ data: { name: "Broken flock", startDate: day("2026-10-01"), initialChicks: 10, chickCostMinor: 0, status: "ACTIVE", productionType: "BROILER" } });
    broken = bad.id;
    await prisma.mortalityEvent.create({ data: { batchId: broken, date: day("2026-10-03"), quantity: 15, kind: "DIED" } });
  });
});
test.after(async () => {
  await runUnscoped(() => prisma.farm.deleteMany({ where: { id: A } }));
  await prisma.$disconnect();
});

test("a loss bigger than the first placement but within the birds there is accepted; more than there is refused", async () => {
  const ok = await send(mortality.POST, "/api/mortality", { batchId: grown, date: "2026-10-10", quantity: 120, kind: "DIED" });
  assert.equal(ok.status, 201, JSON.stringify(ok.data));
  assert.equal(ok.data.liveBirdsNow, 30, "100 placed + 50 added − 120");
  const tooMany = await send(mortality.POST, "/api/mortality", { batchId: grown, date: "2026-10-11", quantity: 31, kind: "DIED" });
  assert.notEqual(tooMany.status, 201);
  assert.equal(await inFarm(() => prisma.mortalityEvent.count({ where: { batchId: grown } })), 1);
});

test("a live weight sample is checked against the ledger, not the stale projection", async () => {
  const ok = await send(weights.POST, "/api/weights", { batchId: grown, date: "2026-10-12", quantity: 25, avgWeightKg: 1.4, scope: "SAMPLE", liveOrDressed: "LIVE" });
  assert.ok(ok.status === 201 || ok.status === 200, JSON.stringify(ok.data));
  const tooMany = await send(weights.POST, "/api/weights", { batchId: grown, date: "2026-10-13", quantity: 31, avgWeightKg: 1.5, scope: "SAMPLE", liveOrDressed: "LIVE" });
  assert.equal(tooMany.status, 400);
});

test("reports, performance and Farm Vision show the ledger's live birds, and 'not known' for a flock that does not add up", async () => {
  await inFarm(async () => {
    assert.equal((await batchSummary(grown)).survival, 30);
    assert.equal((await batchSummary(broken)).survival, null, "not known, never 0");

    const perf = await getPoultryPerformance(A);
    const byName = Object.fromEntries(perf.broilers.map((row) => [row.name, row]));
    assert.equal(byName["Grown flock"].liveBirds, 30);
    assert.equal(byName["Broken flock"].liveBirds, null);
    assert.equal(perf.farm.liveBroilers, 30, "the broken flock is left out of the total");
    assert.deepEqual(perf.farm.liveBirdsUnavailable, ["Broken flock"]);

    const vision = await inspectionContext({ batchId: grown });
    assert.equal(vision.expectedLive, 30);
    assert.equal((await inspectionContext({ batchId: broken })).expectedLive, null);
  });
});
