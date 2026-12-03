// Phase 7b: GET /api/day-records reports what is already recorded for one of the farm's flocks on one day, and nothing
// for another farm's flock. Needs a disposable database (its name must end in _test), after `npx prisma db push`:
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/day-records.db.mjs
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
const dayRecords = await import("../app/api/day-records/route.ts");

const run = randomUUID().slice(0, 6);
const A = "dayrec-a-" + run, B = "dayrec-b-" + run;
const day = (s) => new Date(s + "T00:00:00.000Z");
const cookies = {};
let flock = "";

const get = async (who, query) => {
  const response = await dayRecords.GET(new Request("http://flockence.test/api/day-records?" + new URLSearchParams(query), { headers: { cookie: cookies[who] } }));
  return { status: response.status, data: await response.json() };
};

test.before(async () => {
  await runUnscoped(async () => { for (const id of [A, B]) await prisma.farm.create({ data: { id, name: id } }); });
  for (const farm of [A, B]) await runAsFarm(farm, async () => {
    const user = await prisma.user.create({ data: { name: "Owner", email: `${farm}@example.test`, role: "OWNER" } });
    cookies[farm] = `${SESSION_COOKIE}=${encodeURIComponent((await createSession(user.id)).token)}`;
  });
  await runAsFarm(A, async () => {
    flock = (await prisma.batch.create({ data: { name: "Day flock", startDate: day("2026-11-01"), initialChicks: 200, chickCostMinor: 0, status: "ACTIVE", productionType: "BROILER" } })).id;
    await prisma.mortalityEvent.create({ data: { batchId: flock, date: day("2026-11-20"), quantity: 3, kind: "DIED" } });
    await prisma.mortalityEvent.create({ data: { batchId: flock, date: day("2026-11-20"), quantity: 1, kind: "CULLED" } });
    await prisma.mortalityEvent.create({ data: { batchId: flock, date: day("2026-11-21"), quantity: 9, kind: "DIED" } });
    await prisma.feedUsage.create({ data: { batchId: flock, date: day("2026-11-20"), feedType: "Starter", quantityKg: 25, costMinor: 0 } });
    await prisma.weightRecord.create({ data: { batchId: flock, date: day("2026-11-20"), quantity: 10, avgWeightKg: 0.8, scope: "SAMPLE", liveOrDressed: "LIVE" } });
  });
});
test.after(async () => {
  await runUnscoped(() => prisma.farm.deleteMany({ where: { id: { in: [A, B] } } }));
  await prisma.$disconnect();
});

test("the farm sees that day's losses, feed and weights, and not the next day's", async () => {
  const { status, data } = await get(A, { batchId: flock, date: "2026-11-20" });
  assert.equal(status, 200, JSON.stringify(data));
  assert.deepEqual(data.losses, { died: 3, culled: 1, entries: 2 });
  assert.deepEqual(data.feed, { kg: 25, entries: 1 });
  assert.equal(data.weights.entries, 1);
  assert.equal(data.eggs.entries, 0);
  const empty = await get(A, { batchId: flock, date: "2026-11-22" });
  assert.equal(empty.data.losses.entries, 0);
});

test("another farm cannot read the flock's day, and bad input is refused", async () => {
  assert.equal((await get(B, { batchId: flock, date: "2026-11-20" })).status, 404);
  assert.equal((await get(A, { batchId: flock, date: "20-11-2026" })).status, 400);
  assert.equal((await get(A, { date: "2026-11-20" })).status, 400);
  const anonymous = await dayRecords.GET(new Request("http://flockence.test/api/day-records?batchId=" + flock + "&date=2026-11-20"));
  assert.equal(anonymous.status, 401);
});
