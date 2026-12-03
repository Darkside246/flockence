// Flockence 2.0 Phase 2a (KI-01): the dashboard's live birds come from the flock ledger, not from the latest bird count
// row. A stale "Calculated after" projection must not move the dashboard; a real head count must; a flock whose
// records do not add up is left out of the total and named, never counted as zero.
// Needs a disposable database (its name must end in _test), after `npx prisma db push`:
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/dashboard-ledger.db.mjs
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
const { loadFlockLedger } = await import("../lib/flock-ledger.ts");
const { dashboardData } = await import("../lib/operations.ts");

const run = randomUUID().slice(0, 6);
const A = "dash-a-" + run, B = "dash-b-" + run;
const day = (s) => new Date(s + "T00:00:00.000Z");

test.before(async () => {
  await runUnscoped(async () => {
    for (const [id, name] of [[A, "Dashboard farm A"], [B, "Dashboard farm B"]]) await prisma.farm.create({ data: { id, name } });
  });
});
test.after(async () => {
  await runUnscoped(() => prisma.farm.deleteMany({ where: { id: { in: [A, B] } } }));
  await prisma.$disconnect();
});

const flock = (name, birds, productionType = "BROILER") =>
  prisma.batch.create({ data: { name, startDate: day("2026-10-01"), initialChicks: birds, chickCostMinor: 0, status: "ACTIVE", productionType } });
const ledgerLive = (batchId) => prisma.$transaction(async (tx) => (await loadFlockLedger(tx, batchId)).balance.live);

test("dashboard live birds equal the flock ledger after a correction; projections are ignored", async () => {
  await runAsFarm(A, async () => {
    const b = await flock("Broilers", 100);
    const l = await flock("Layers", 50, "LAYER");
    await prisma.mortalityEvent.create({ data: { batchId: b.id, date: day("2026-10-05"), quantity: 5, kind: "DIED" } });
    // A stale projection (what the old snapshot path started from) and a real head count taken later.
    await prisma.birdCount.create({ data: { batchId: b.id, date: day("2026-10-20"), liveCount: 999, note: "Calculated after bird addition" } });
    await prisma.birdCount.create({ data: { batchId: b.id, date: day("2026-10-10"), liveCount: 90, note: "Counted in the house" } });
    await prisma.mortalityEvent.create({ data: { batchId: b.id, date: day("2026-10-12"), quantity: 2, kind: "CULLED" } });
    await prisma.mortalityEvent.create({ data: { batchId: l.id, date: day("2026-10-06"), quantity: 1, kind: "MISSING" } });

    const d = await dashboardData();
    const [bl, ll] = [await ledgerLive(b.id), await ledgerLive(l.id)];
    assert.equal(bl, 88, "head count 90 then 2 culled");
    assert.equal(ll, 49);
    assert.equal(d.liveBroilerBirds, bl);
    assert.equal(d.liveLayerBirds, ll);
    assert.equal(d.liveBirds, bl + ll);
    assert.deepEqual(d.liveBirdsUnavailable, []);
  });
});

test("a flock whose records do not add up is named and left out, not counted as zero; other farms are not read", async () => {
  await runAsFarm(B, async () => {
    const ok = await flock("Good flock", 40);
    const bad = await flock("Broken flock", 10);
    await prisma.mortalityEvent.create({ data: { batchId: bad.id, date: day("2026-10-03"), quantity: 15, kind: "DIED" } });
    const d = await dashboardData();
    assert.equal(d.liveBirds, 40);
    assert.deepEqual(d.liveBirdsUnavailable, ["Broken flock"]);
    assert.equal(await ledgerLive(ok.id), 40);
  });
});
