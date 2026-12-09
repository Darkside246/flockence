// Inventory fix 2 against a real database, through the routes the app uses: every save that records a farm event needs
// a retry key; the same save sent again returns the first record instead of making a second; the same key with
// different details is refused; two copies sent at once make one record.
// Needs a disposable database (its name must end in _test), after `npx prisma db push` (or ops/postgres/add-submission-receipts.sql):
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/retry-keys.db.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const databaseUrl = new URL(process.env.DATABASE_URL ?? "postgresql://localhost");
if (!/^\/[A-Za-z0-9_]+_test$/.test(databaseUrl.pathname)) {
  console.error("Refusing: DATABASE_URL must name a disposable database ending in _test.");
  process.exit(2);
}
process.env.AUTH_SECRET ??= "t".repeat(40);
process.env.AGRIDATA_ENABLED = "on";
process.env.APP_URL = "https://flockence.test";

const { prisma } = await import("../lib/prisma.ts");
const { runAsFarm, runUnscoped } = await import("../lib/farm-scope.ts");
const { createSession, SESSION_COOKIE } = await import("../lib/auth.ts");
const routes = {
  mortality: await import("../app/api/mortality/route.ts"),
  feedUsage: await import("../app/api/feed-usage/route.ts"),
  water: await import("../app/api/water-readings/route.ts"),
  movements: await import("../app/api/bird-movements/route.ts"),
  check: await import("../app/api/daily-flock-check/route.ts"),
  household: await import("../app/api/household/route.ts"),
  manure: await import("../app/api/manure/route.ts"),
  transport: await import("../app/api/transport/route.ts"),
  observations: await import("../app/api/health/observations/route.ts"),
  cases: await import("../app/api/health/cases/route.ts"),
  feedStock: await import("../app/api/feed-stock/route.ts"),
};
const { keepAlerts } = await import("../lib/oriya.ts");

const A = "retrykeys-" + randomUUID().slice(0, 6);
const B = "retrykeys-b-" + randomUUID().slice(0, 6);
const day = (s) => new Date(s + "T00:00:00.000Z");
let cookie = "", cookieB = "", flock = "", flockB = "";

const call = async (route, body, as = cookie) => {
  const response = await route.POST(new Request("https://flockence.test/api/x", { method: "POST", headers: { "Content-Type": "application/json", origin: "https://flockence.test", cookie: as }, body: JSON.stringify(body) }));
  return { status: response.status, data: await response.json() };
};
const count = (model, where = {}) => runAsFarm(A, () => prisma[model].count({ where }));

test.before(async () => {
  for (const [id, name] of [[A, "Retry keys farm"], [B, "Other farm"]]) await runUnscoped(() => prisma.farm.create({ data: { id, name } }));
  await runAsFarm(A, async () => {
    const user = await prisma.user.create({ data: { name: "Owner", email: `${A}@example.test`, role: "OWNER" } });
    cookie = `${SESSION_COOKIE}=${encodeURIComponent((await createSession(user.id)).token)}`;
    flock = (await prisma.batch.create({ data: { name: "Broilers", startDate: day("2026-11-01"), initialChicks: 1000, chickCostMinor: 0, status: "ACTIVE" } })).id;
  });
  await runAsFarm(B, async () => {
    const user = await prisma.user.create({ data: { name: "Owner B", email: `${B}@example.test`, role: "OWNER" } });
    cookieB = `${SESSION_COOKIE}=${encodeURIComponent((await createSession(user.id)).token)}`;
    flockB = (await prisma.batch.create({ data: { name: "Broilers B", startDate: day("2026-11-01"), initialChicks: 500, chickCostMinor: 0, status: "ACTIVE" } })).id;
  });
});
test.after(async () => {
  await runUnscoped(async () => { await prisma.farm.deleteMany({ where: { id: { in: [A, B] } } }); });
  await prisma.$disconnect();
});

test("a save with no retry key is refused and nothing is recorded, on every event route", async () => {
  const bodies = [
    [routes.mortality, { batchId: flock, date: "2026-11-20", quantity: 2, kind: "DIED" }, "mortalityEvent"],
    [routes.feedUsage, { batchId: flock, date: "2026-11-20", amount: 50, unit: "KG" }, "feedUsage"],
    [routes.movements, { batchId: flock, date: "2026-11-20", quantity: 5, type: "ADDITION" }, "birdMovement"],
    [routes.check, { batchId: flock, date: "2026-11-20", diedCount: 1 }, "dailyFlockCheck"],
    [routes.household, { batchId: flock, date: "2026-11-20", product: "Live bird", quantity: 1, liveBirds: true }, "householdConsumption"],
    [routes.manure, { date: "2026-11-20", quantity: 100 }, "manureRecord"],
    [routes.transport, { date: "2026-11-20", purpose: "Feed run" }, "transportationExpense"],
    [routes.observations, { symptom: "Panting", observedAt: "2026-11-20T10:00:00Z" }, "healthObservation"],
    [routes.cases, { title: "Coughing in house 2" }, "healthCase"],
    [routes.feedStock, { feedType: "Grower", quantity: 10, unit: "KG", countedAt: "2026-11-20T08:00:00Z" }, "feedStockCount"],
  ];
  for (const [route, body, model] of bodies) {
    const r = await call(route, body);
    assert.equal(r.status, 400, `${model}: ${JSON.stringify(r.data)}`);
    assert.equal(r.data.code, "SUBMISSION_KEY_REQUIRED", model);
    assert.equal(await count(model), 0, `${model}: nothing saved`);
  }
});

test("a resend of the same save returns the first record; nothing is counted twice", async () => {
  const cases = [
    [routes.household, { batchId: flock, date: "2026-11-21", product: "Live bird", quantity: 2, liveBirds: true }, "householdConsumption"],
    [routes.manure, { date: "2026-11-21", quantity: 120, unit: "kg" }, "manureRecord"],
    [routes.transport, { date: "2026-11-21", purpose: "Feed run", actualCashMinor: 4000 }, "transportationExpense"],
    [routes.observations, { batchId: flock, symptom: "Panting", observedAt: "2026-11-21T10:00:00Z", affectedCount: 30 }, "healthObservation"],
    [routes.cases, { batchId: flock, title: "Coughing in house 2", affectedCount: 12 }, "healthCase"],
    [routes.feedStock, { feedType: "Grower", quantity: 10, unit: "KG", countedAt: "2026-11-21T08:00:00Z" }, "feedStockCount"],
  ];
  for (const [route, body, model] of cases) {
    const key = randomUUID();
    const first = await call(route, { ...body, submissionId: key });
    assert.ok(first.status === 201, `${model}: ${JSON.stringify(first.data)}`);
    const again = await call(route, { ...body, submissionId: key });
    assert.equal(again.status, 200, `${model}: ${JSON.stringify(again.data)}`);
    assert.equal(again.data.repeated, true);
    assert.equal(await count(model), 1, `${model}: one record`);
  }
  const left = await runAsFarm(A, () => prisma.birdMovement.aggregate({ where: { batchId: flock, referenceType: "HOUSEHOLD" }, _sum: { quantity: true } }));
  assert.equal(Math.abs(left._sum.quantity), 2, "the household birds left the flock once");
});

test("the same key with different details is refused, never saved as a second record", async () => {
  const key = randomUUID();
  assert.equal((await call(routes.manure, { date: "2026-11-22", quantity: 50, submissionId: key })).status, 201);
  const changed = await call(routes.manure, { date: "2026-11-22", quantity: 80, submissionId: key });
  assert.equal(changed.status, 409);
  assert.equal(changed.data.code, "SUBMISSION_KEY_REUSED");
  assert.equal(await count("manureRecord", { date: day("2026-11-22") }), 1);
  const otherKind = await call(routes.transport, { date: "2026-11-22", purpose: "Feed run", submissionId: key });
  assert.equal(otherKind.status, 409, "a key belongs to one record, whatever the route");
});

test("two copies of the same save sent at the same moment make one record", async () => {
  const key = randomUUID();
  const body = { batchId: flock, symptom: "Wet litter", observedAt: "2026-11-23T09:00:00Z", submissionId: key };
  const results = await Promise.all([1, 2, 3, 4].map(() => call(routes.observations, body)));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 200, 200, 201]);
  assert.equal(await count("healthObservation", { symptom: "Wet litter" }), 1);
});

test("keys are per farm: another farm using the same key saves its own record", async () => {
  const key = randomUUID();
  assert.equal((await call(routes.manure, { date: "2026-11-24", quantity: 10, submissionId: key })).status, 201);
  const other = await call(routes.manure, { date: "2026-11-24", quantity: 10, submissionId: key }, cookieB);
  assert.equal(other.status, 201, JSON.stringify(other.data));
  assert.equal(await runAsFarm(B, () => prisma.manureRecord.count()), 1);
  assert.equal(await runAsFarm(B, () => prisma.submissionReceipt.count()), 1, "farm B sees only its own receipt");
});

test("keyed routes that already had optional keys keep returning the first record", async () => {
  const key = randomUUID();
  const body = { batchId: flock, date: "2026-11-25", quantity: 3, kind: "DIED", submissionId: key };
  assert.equal((await call(routes.mortality, body)).status, 201);
  assert.ok([200, 201].includes((await call(routes.mortality, body)).status));
  const deaths = await runAsFarm(A, () => prisma.mortalityEvent.aggregate({ where: { batchId: flock, date: day("2026-11-25") }, _sum: { quantity: true } }));
  assert.equal(deaths._sum.quantity, 3);
});

test("the same Oriya alert handled twice in one check is kept once", async () => {
  const answer = { alertDetails: [{ kind: "HEAT_STRESS", urgent: true, text: "Birds panting in house 1" }] };
  await runAsFarm(A, async () => { await keepAlerts(answer, "farm numbers"); await keepAlerts(answer, "farm numbers"); });
  assert.equal(await count("healthObservation", { category: "ORIYA:HEAT_STRESS" }), 1);
});
