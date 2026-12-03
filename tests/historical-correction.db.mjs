// Directive §69 (historical correction) against a real database, through the same API route the app uses. An owner
// corrects a loss recorded weeks ago. Live birds today and the bird count for the earlier period must both follow
// the correction; the original figure must still be readable in the audit trail with the reason, the time and who
// made it. A worker cannot correct, and a correction that would break the flock's records is refused and changes
// nothing.
// Needs a disposable database (its name must end in _test), after `npx prisma db push`:
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/historical-correction.db.mjs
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
const { loadFlockLedger } = await import("../lib/flock-ledger.ts");
const mortality = await import("../app/api/mortality/route.ts");

const A = "hist-fix-" + randomUUID().slice(0, 6);
const day = (s) => new Date(s + "T00:00:00.000Z");
let owner = { id: "", cookie: "" }, worker = { id: "", cookie: "" }, flockId = "", earlyLossId = "";

const inFarm = (fn) => runAsFarm(A, fn);
const correct = async (who, id, body) => {
  const response = await mortality.PATCH(new Request("http://flockence.test/api/mortality?id=" + encodeURIComponent(id), {
    method: "PATCH", headers: { "Content-Type": "application/json", cookie: who.cookie }, body: JSON.stringify(body),
  }));
  return { status: response.status, data: await response.json() };
};
const live = (asOf) => inFarm(() => prisma.$transaction(async (tx) => (await loadFlockLedger(tx, flockId, asOf)).balance.live));
const audits = () => inFarm(() => prisma.auditLog.findMany({ where: { farmId: A, entity: "MortalityEvent", entityId: earlyLossId }, orderBy: { createdAt: "asc" } }));

test.before(async () => {
  await runUnscoped(() => prisma.farm.create({ data: { id: A, name: "Historical correction farm" } }));
  await inFarm(async () => {
    for (const [who, role] of [[owner, "OWNER"], [worker, "WORKER"]]) {
      const user = await prisma.user.create({ data: { name: role, email: `${A}-${role.toLowerCase()}@example.test`, role } });
      who.id = user.id;
      who.cookie = `${SESSION_COOKIE}=${encodeURIComponent((await createSession(user.id)).token)}`;
    }
    const flock = await prisma.batch.create({ data: { name: "Layers A", startDate: day("2026-09-01"), initialChicks: 500, chickCostMinor: 0, status: "ACTIVE", productionType: "LAYER" } });
    flockId = flock.id;
    earlyLossId = (await prisma.mortalityEvent.create({ data: { batchId: flockId, date: day("2026-09-10"), quantity: 20, kind: "DIED", reason: "Heat" } })).id;
    await prisma.mortalityEvent.create({ data: { batchId: flockId, date: day("2026-10-05"), quantity: 5, kind: "CULLED" } });
  });
});
test.after(async () => {
  await runUnscoped(() => prisma.farm.deleteMany({ where: { id: A } }));
  await prisma.$disconnect();
});

test("§69: a worker cannot correct a past loss; nothing changes", async () => {
  const r = await correct(worker, earlyLossId, { quantity: 12, correctionReason: "Recounted" });
  assert.equal(r.status, 403);
  assert.equal(await live(), 475);
  assert.equal((await audits()).length, 0);
});

test("§69: a correction must say why", async () => {
  const r = await correct(owner, earlyLossId, { quantity: 12 });
  assert.equal(r.status, 400);
  assert.equal(await live(), 475);
});

test("§69: an owner corrects a September loss; today and September both reconcile; the original stays auditable", async () => {
  assert.equal(await live(day("2026-09-30")), 480, "September closed with 500 placed, 20 died");
  assert.equal(await live(), 475);
  const startedAt = Date.now();

  const r = await correct(owner, earlyLossId, { quantity: 12, correctionReason: "Eight were found alive in the next pen" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.liveBirdsBefore, 475);
  assert.equal(r.data.liveBirdsNow, 483);

  assert.equal(await live(day("2026-09-30")), 488, "the September period follows the correction");
  assert.equal(await live(), 483, "today follows the correction");

  const row = await inFarm(() => prisma.mortalityEvent.findUnique({ where: { id: earlyLossId } }));
  assert.equal(row.quantity, 12);
  assert.equal(row.date.toISOString().slice(0, 10), "2026-09-10", "the loss keeps its original date");
  assert.ok(row.correctedAt && row.correctedAt.getTime() >= startedAt - 1000, "the correction time is recorded");

  const [log, ...more] = await audits();
  assert.equal(more.length, 0, "one audit entry");
  assert.equal(log.action, "CORRECT");
  assert.equal(log.userId, owner.id, "the owner who corrected it is recorded");
  const before = JSON.parse(log.beforeJson), after = JSON.parse(log.afterJson);
  assert.deepEqual([before.quantity, before.kind, before.reason, before.liveBirds], [20, "DIED", "Heat", 475], "the original record is kept");
  assert.deepEqual([after.quantity, after.liveBirds], [12, 483]);
  assert.equal(after.why, "Eight were found alive in the next pen");
});

test("§69: a correction that would leave fewer than zero birds is refused and changes nothing", async () => {
  const r = await correct(owner, earlyLossId, { quantity: 600, correctionReason: "Typo" });
  assert.equal(r.status, 409);
  const row = await inFarm(() => prisma.mortalityEvent.findUnique({ where: { id: earlyLossId } }));
  assert.equal(row.quantity, 12);
  assert.equal(await live(), 483);
  assert.equal((await audits()).length, 1, "no audit entry for a refused correction");
});
