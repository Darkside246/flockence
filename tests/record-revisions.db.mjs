// Inventory fix 1 against a real database, through the routes the app uses: a second daily check or weighing for the
// same day never silently replaces what was recorded, and every version is kept in RecordRevision.
// Needs a disposable database (its name must end in _test), after `npx prisma db push` (or ops/postgres/add-record-revisions.sql):
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/record-revisions.db.mjs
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
const checks = await import("../app/api/daily-flock-check/route.ts");
const weights = await import("../app/api/weights/route.ts");
const eggs = await import("../app/api/egg-collections/route.ts");

const A = "revisions-" + randomUUID().slice(0, 6);
const DATE = "2026-11-20";
const day = (s) => new Date(s + "T00:00:00.000Z");
let cookie = "", flock = "", layers = "";

const call = async (route, body) => {
  const response = await route.POST(new Request("http://flockence.test/api/x", { method: "POST", headers: { "Content-Type": "application/json", cookie }, body: JSON.stringify(body) }));
  return { status: response.status, data: await response.json() };
};
const check = (body) => call(checks, { batchId: flock, date: DATE, submissionId: randomUUID(), ...body });
const weigh = (body) => call(weights, { batchId: flock, date: DATE, scope: "SAMPLE", liveOrDressed: "LIVE", submissionId: randomUUID(), ...body });
const stored = () => runAsFarm(A, () => prisma.dailyFlockCheck.findUnique({ where: { batchId_date: { batchId: flock, date: day(DATE) } } }));
const history = (entity, entityId) => runAsFarm(A, () => prisma.recordRevision.findMany({ where: { entity, entityId }, orderBy: { revision: "asc" } }));
const dayWeight = () => runAsFarm(A, () => prisma.weightRecord.findFirst({ where: { batchId: flock, date: day(DATE), scope: "SAMPLE", liveOrDressed: "LIVE" } }));

test.before(async () => {
  await runUnscoped(() => prisma.farm.create({ data: { id: A, name: "Record revisions farm" } }));
  await runAsFarm(A, async () => {
    const user = await prisma.user.create({ data: { name: "Owner", email: `${A}@example.test`, role: "OWNER" } });
    cookie = `${SESSION_COOKIE}=${encodeURIComponent((await createSession(user.id)).token)}`;
    flock = (await prisma.batch.create({ data: { name: "Broilers", startDate: day("2026-11-01"), initialChicks: 1000, chickCostMinor: 0, status: "ACTIVE" } })).id;
    layers = (await prisma.batch.create({ data: { name: "Layers", startDate: day("2026-06-01"), initialChicks: 500, chickCostMinor: 0, status: "ACTIVE", productionType: "LAYER", layerStage: "LAYING" } })).id;
  });
});
test.after(async () => {
  await runUnscoped(async () => {
    await prisma.inventoryItem.deleteMany({ where: { product: { farmId: A } } });
    await prisma.farm.deleteMany({ where: { id: A } });
  });
  await prisma.$disconnect();
});

test("the morning check is saved and kept as revision 1 (CREATE)", async () => {
  const r = await check({ temperatureC: 31, humidityPercent: 80, litterCondition: "Dry", notes: "Morning", diedCount: 2 });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const row = await stored();
  const revs = await history("DailyFlockCheck", row.id);
  assert.deepEqual(revs.map((x) => [x.revision, x.action, x.channel]), [[1, "CREATE", "WEB"]]);
  assert.equal(Number(revs[0].snapshot.temperatureC), 31);
});

test("an afternoon save with blanks adds deaths and fills gaps, and wipes nothing", async () => {
  const r = await check({ diedCount: 3, ammoniaPpm: 12, notes: "Afternoon" });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const row = await stored();
  assert.equal(Number(row.temperatureC), 31, "the morning temperature is still there");
  assert.equal(Number(row.humidityPercent), 80);
  assert.equal(Number(row.ammoniaPpm), 12);
  assert.equal(row.litterCondition, "Dry");
  assert.equal(row.notes, "Morning\nAfternoon");
  const deaths = await runAsFarm(A, () => prisma.mortalityEvent.aggregate({ where: { batchId: flock }, _sum: { quantity: true } }));
  assert.equal(deaths._sum.quantity, 5);
  const revs = await history("DailyFlockCheck", row.id);
  assert.deepEqual(revs.map((x) => x.action), ["CREATE", "ADD"]);
  assert.deepEqual(revs[1].changes.ammoniaPpm, [null, "12"]);
});

test("a different reading with no choice is refused before anything is saved, deaths included", async () => {
  const r = await check({ temperatureC: 35, diedCount: 4 });
  assert.equal(r.status, 409);
  assert.equal(r.data.code, "DAILY_CHECK_CONFLICT");
  assert.deepEqual(r.data.conflicts.map((c) => c.field), ["temperatureC"]);
  assert.equal(Number((await stored()).temperatureC), 31);
  const deaths = await runAsFarm(A, () => prisma.mortalityEvent.aggregate({ where: { batchId: flock }, _sum: { quantity: true } }));
  assert.equal(deaths._sum.quantity, 5, "the refused save recorded no deaths");
});

test("Add keeps the recorded reading and keeps what was typed in the history", async () => {
  const r = await check({ mode: "ADD", temperatureC: 35 });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const row = await stored();
  assert.equal(Number(row.temperatureC), 31);
  const last = (await history("DailyFlockCheck", row.id)).at(-1);
  assert.equal(last.action, "ADD");
  assert.equal(last.entered.keptOut.temperatureC, 35);
});

test("Edit needs the version opened; a stale one is refused; the current one replaces the reading", async () => {
  const stale = await check({ mode: "EDIT", expectedUpdatedAt: "2026-01-01T00:00:00.000Z", temperatureC: 33 });
  assert.equal(stale.status, 409);
  const row = await stored();
  const r = await check({ mode: "EDIT", expectedUpdatedAt: row.updatedAt.toISOString(), temperatureC: 33 });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal(Number((await stored()).temperatureC), 33);
  const revs = await history("DailyFlockCheck", row.id);
  assert.deepEqual(revs.at(-1).changes.temperatureC, ["31", "33"]);
  assert.equal(Number(revs[0].snapshot.temperatureC), 31, "what was first recorded is still there");
});

test("weights: a second weighing is a choice; Add combines it once even when retried; Edit replaces it", async () => {
  assert.equal((await weigh({ quantity: 50, avgWeightKg: 1.0 })).status, 201);
  const second = await weigh({ quantity: 50, avgWeightKg: 1.2 });
  assert.equal(second.status, 409);
  assert.equal(second.data.code, "WEIGHT_EXISTS");
  const key = randomUUID();
  assert.equal((await weigh({ quantity: 50, avgWeightKg: 1.2, mode: "ADD", submissionId: key })).status, 200);
  assert.equal((await weigh({ quantity: 50, avgWeightKg: 1.2, mode: "ADD", submissionId: key })).status, 200, "a retry of the same Add");
  let w = await dayWeight();
  assert.equal(w.quantity, 100);
  assert.equal(Number(w.avgWeightKg), 1.1);
  const edit = await weigh({ quantity: 40, avgWeightKg: 1.3, mode: "EDIT", expectedUpdatedAt: w.updatedAt.toISOString() });
  assert.equal(edit.status, 200, JSON.stringify(edit.data));
  w = await dayWeight();
  assert.equal(w.quantity, 40);
  const revs = await history("WeightRecord", w.id);
  assert.deepEqual(revs.map((x) => x.action), ["CREATE", "ADD", "EDIT"]);
  assert.equal(revs[0].snapshot.avgWeightKg, "1");
});

test("a weighing typed on the daily check does not silently replace the day's weight", async () => {
  const r = await check({ avgWeightKg: 1.5, weightSampleQuantity: 20 });
  assert.equal(r.status, 409);
  assert.ok(r.data.conflicts.some((c) => c.field === "avgWeightKg"));
  assert.equal((await dayWeight()).quantity, 40);
  const add = await check({ mode: "ADD", avgWeightKg: 1.5, weightSampleQuantity: 20 });
  assert.equal(add.status, 201, JSON.stringify(add.data));
  const w = await dayWeight();
  assert.equal(w.quantity, 60);
  assert.equal(Number(w.avgWeightKg), Math.round((40 * 1.3 + 20 * 1.5) / 60 * 1000) / 1000);
  assert.equal((await history("WeightRecord", w.id)).at(-1).reason, "From the daily flock check.");
});

test("eggs: every version is kept, with the size split", async () => {
  const save = (body) => call(eggs, { batchId: layers, date: DATE, dirtyEggs: 0, crackedEggs: 0, floorEggs: 0, rejectedEggs: 0, brokenEggs: 0, householdEggs: 0, hatchingEggs: 0, averageEggWeightG: null, notes: null, ...body });
  assert.equal((await save({ totalEggs: 100, saleableEggs: 100, grades: [{ grade: "LARGE", quantity: 100 }] })).status, 200);
  const add = await save({ mode: "ADD", submissionId: randomUUID(), totalEggs: 20, saleableEggs: 20, grades: [{ grade: "UNGRADED", quantity: 20 }] });
  assert.equal(add.status, 200, JSON.stringify(add.data));
  const revs = await history("EggCollection", add.data.id);
  assert.deepEqual(revs.map((x) => x.action), ["CREATE", "ADD"]);
  assert.equal(revs[0].snapshot.totalEggs, 100);
  assert.equal(revs[1].snapshot.totalEggs, 120);
  assert.deepEqual(revs[1].snapshot.grades.filter((g) => g.quantity > 0).map((g) => g.grade).sort(), ["LARGE", "UNGRADED"]);
});

test("a record saved before history began gets its old version kept first (BASELINE)", async () => {
  const old = await runAsFarm(A, () => prisma.weightRecord.create({ data: { batchId: flock, date: day("2026-11-15"), scope: "SAMPLE", quantity: 30, avgWeightKg: 0.8, liveOrDressed: "LIVE" } }));
  const r = await call(weights, { batchId: flock, date: "2026-11-15", scope: "SAMPLE", liveOrDressed: "LIVE", quantity: 30, avgWeightKg: 0.9, mode: "ADD", submissionId: randomUUID() });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const revs = await history("WeightRecord", old.id);
  assert.deepEqual(revs.map((x) => [x.revision, x.action]), [[1, "BASELINE"], [2, "ADD"]]);
  assert.equal(revs[0].snapshot.avgWeightKg, "0.8");
});

test("the same weighing sent again is already saved: no choice asked, no new version", async () => {
  const w = await dayWeight();
  const before = (await history("WeightRecord", w.id)).length;
  const r = await weigh({ quantity: w.quantity, avgWeightKg: Number(w.avgWeightKg) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal((await history("WeightRecord", w.id)).length, before);
});

test("the same daily check sent again (lost reply, queued copy) adds nothing a second time", async () => {
  const body = { batchId: flock, date: "2026-11-21", submissionId: randomUUID(), feedKg: 50, temperatureC: 30, avgWeightKg: 1.4, weightSampleQuantity: 10, diedCount: 1 };
  const first = await call(checks, body);
  assert.equal(first.status, 201, JSON.stringify(first.data));
  const again = await call(checks, body);
  assert.equal(again.status, 201, JSON.stringify(again.data));
  assert.equal(again.data.repeated, true);
  // The queued copy answers a conflict by resending as ADD: still recognised as the same save.
  const asAdd = await call(checks, { ...body, mode: "ADD" });
  assert.equal(asAdd.status, 201, JSON.stringify(asAdd.data));
  const row = await runAsFarm(A, () => prisma.dailyFlockCheck.findUnique({ where: { batchId_date: { batchId: flock, date: day("2026-11-21") } } }));
  assert.equal(Number(row.feedKg), 50, "feed is not added twice");
  const w = await runAsFarm(A, () => prisma.weightRecord.findFirst({ where: { batchId: flock, date: day("2026-11-21"), scope: "SAMPLE", liveOrDressed: "LIVE" } }));
  assert.equal(w.quantity, 10, "the weighing is not combined with itself");
  assert.equal((await history("DailyFlockCheck", row.id)).length, 1);
  const deaths = await runAsFarm(A, () => prisma.mortalityEvent.count({ where: { batchId: flock, date: day("2026-11-21") } }));
  assert.equal(deaths, 1);
});

test("a daily check with the same weighing as the day's weight is no conflict and no new version", async () => {
  const w = await dayWeight();
  const before = (await history("WeightRecord", w.id)).length;
  const r = await check({ avgWeightKg: Number(w.avgWeightKg), weightSampleQuantity: w.quantity });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal((await history("WeightRecord", w.id)).length, before);
  assert.equal((await dayWeight()).quantity, w.quantity);
});

test("a weighing added on the daily check cannot take the day's sample past the live birds", async () => {
  const w = await dayWeight();
  const r = await check({ mode: "ADD", liveCount: w.quantity + 5, avgWeightKg: 1.5, weightSampleQuantity: 10 });
  assert.equal(r.status, 400, JSON.stringify(r.data));
  assert.match(r.data.error, /cannot exceed the live bird count/);
  assert.equal((await dayWeight()).quantity, w.quantity);
});
