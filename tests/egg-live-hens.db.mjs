// Owner decision D-17 (KI-15): POST /api/egg-collections stores the flock ledger's live hens on the collection date,
// whatever the form sends, and refuses a collection when the flock's records do not add up (never 0, never a guess).
// Needs a disposable database (its name must end in _test), after `npx prisma db push`:
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/egg-live-hens.db.mjs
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
const eggCollections = await import("../app/api/egg-collections/route.ts");

const A = "egghens-" + randomUUID().slice(0, 6);
const day = (s) => new Date(s + "T00:00:00.000Z");
let cookie = "", hens = "", broken = "";

const collect = async (batchId, date, extra = {}) => {
  const response = await eggCollections.POST(new Request("http://flockence.test/api/egg-collections", {
    method: "POST", headers: { "Content-Type": "application/json", cookie },
    body: JSON.stringify({
      batchId, date, totalEggs: 400, saleableEggs: 400, rejectedEggs: 0, dirtyEggs: 0, crackedEggs: 0, floorEggs: 0,
      brokenEggs: 0, householdEggs: 0, hatchingEggs: 0, averageEggWeightG: null, notes: null, grades: [{ grade: "UNGRADED", quantity: 400 }], ...extra,
    }),
  }));
  return { status: response.status, data: await response.json() };
};
const stored = (batchId, date) => runAsFarm(A, () => prisma.eggCollection.findUnique({ where: { batchId_date: { batchId, date: day(date) } } }));

test.before(async () => {
  await runUnscoped(() => prisma.farm.create({ data: { id: A, name: "Egg hens farm" } }));
  await runAsFarm(A, async () => {
    const user = await prisma.user.create({ data: { name: "Owner", email: `${A}@example.test`, role: "OWNER" } });
    cookie = `${SESSION_COOKIE}=${encodeURIComponent((await createSession(user.id)).token)}`;
    hens = (await prisma.batch.create({ data: { name: "Layers", startDate: day("2026-06-01"), initialChicks: 500, chickCostMinor: 0, status: "ACTIVE", productionType: "LAYER", layerStage: "LAYING" } })).id;
    await prisma.mortalityEvent.create({ data: { batchId: hens, date: day("2026-11-10"), quantity: 20, kind: "DIED" } });
    broken = (await prisma.batch.create({ data: { name: "Broken layers", startDate: day("2026-06-01"), initialChicks: 10, chickCostMinor: 0, status: "ACTIVE", productionType: "LAYER", layerStage: "LAYING" } })).id;
    await prisma.mortalityEvent.create({ data: { batchId: broken, date: day("2026-11-10"), quantity: 15, kind: "DIED" } });
  });
});
test.after(async () => {
  await runUnscoped(async () => {
    await prisma.inventoryItem.deleteMany({ where: { product: { farmId: A } } });
    await prisma.farm.deleteMany({ where: { id: A } });
  });
  await prisma.$disconnect();
});

test("the collection stores the ledger's hens on its date, not the number the form sent", async () => {
  const typed = await collect(hens, "2026-11-20", { liveHens: 9999 });
  assert.equal(typed.status, 200, JSON.stringify(typed.data));
  assert.equal((await stored(hens, "2026-11-20")).liveHens, 480, "500 placed − 20 died");
  const before = await collect(hens, "2026-11-05");
  assert.equal(before.status, 200, JSON.stringify(before.data));
  assert.equal((await stored(hens, "2026-11-05")).liveHens, 500, "before the losses");
});

test("a loss recorded later changes the hens on the next save of that day", async () => {
  await runAsFarm(A, () => prisma.mortalityEvent.create({ data: { batchId: hens, date: day("2026-11-19"), quantity: 5, kind: "DIED" } }));
  // Saving the day again is an explicit edit of the figures the person saw (never a silent overwrite).
  const seen = (await stored(hens, "2026-11-20")).updatedAt.toISOString();
  const again = await collect(hens, "2026-11-20", { mode: "EDIT", expectedUpdatedAt: seen });
  assert.equal(again.status, 200, JSON.stringify(again.data));
  assert.equal((await stored(hens, "2026-11-20")).liveHens, 475);
});

test("records that do not add up: refused with what to fix, nothing saved", async () => {
  const r = await collect(broken, "2026-11-20", { liveHens: 10 });
  assert.equal(r.status, 409);
  assert.match(r.data.error, /Correct the flock's records/);
  assert.equal(await stored(broken, "2026-11-20"), null);
});
