// Inventory fix 3 against a real database: every new core record says who saved it and how (createdByUserId, channel),
// and provenance says when a checked AI reading proposed it. Nothing is guessed where nobody signed in.
// Needs a disposable database (its name must end in _test), after `npx prisma db push` (or ops/postgres/add-record-source.sql):
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/record-source.db.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const databaseUrl = new URL(process.env.DATABASE_URL ?? "postgresql://localhost");
if (!/^\/[A-Za-z0-9_]+_test$/.test(databaseUrl.pathname)) {
  console.error("Refusing: DATABASE_URL must name a disposable database ending in _test.");
  process.exit(2);
}
process.env.AUTH_SECRET ??= "t".repeat(40);
process.env.APP_URL = "https://flockence.test";

const { prisma } = await import("../lib/prisma.ts");
const { runAsFarm, runUnscoped } = await import("../lib/farm-scope.ts");
const { createSession, SESSION_COOKIE } = await import("../lib/auth.ts");
const mortality = await import("../app/api/mortality/route.ts");
const feedUsage = await import("../app/api/feed-usage/route.ts");
const checks = await import("../app/api/daily-flock-check/route.ts");
const expenses = await import("../app/api/expenses/route.ts");
const { keepAlerts } = await import("../lib/oriya.ts");
const { voidRecord, restoreRecord } = await import("../lib/record-void.ts");

const A = "source-" + randomUUID().slice(0, 6);
const day = (s) => new Date(s + "T00:00:00.000Z");
let cookie = "", owner = "", worker = "", workerCookie = "", flock = "";

const call = async (route, body, { as = cookie, entry } = {}) => {
  const headers = { "Content-Type": "application/json", origin: "https://flockence.test", cookie: as, ...(entry ? { "x-flockence-entry": entry } : {}) };
  const response = await route.POST(new Request("https://flockence.test/api/x", { method: "POST", headers, body: JSON.stringify(body) }));
  return { status: response.status, data: await response.json() };
};
const inFarm = (fn) => runAsFarm(A, fn);

test.before(async () => {
  await runUnscoped(() => prisma.farm.create({ data: { id: A, name: "Record source farm", currency: "BBD" } }));
  await inFarm(async () => {
    owner = (await prisma.user.create({ data: { name: "Owner", email: `${A}@example.test`, role: "OWNER" } })).id;
    worker = (await prisma.user.create({ data: { name: "Worker", email: `w-${A}@example.test`, role: "WORKER" } })).id;
    cookie = `${SESSION_COOKIE}=${encodeURIComponent((await createSession(owner)).token)}`;
    workerCookie = `${SESSION_COOKIE}=${encodeURIComponent((await createSession(worker)).token)}`;
    flock = (await prisma.batch.create({ data: { name: "Broilers", startDate: day("2026-11-01"), initialChicks: 1000, chickCostMinor: 0, status: "ACTIVE" } })).id;
  });
});
test.after(async () => {
  await runUnscoped(async () => { await prisma.farm.deleteMany({ where: { id: A } }); });
  await prisma.$disconnect();
});

test("a form entry records the person who saved it and WEB", async () => {
  const r = await call(mortality, { batchId: flock, date: "2026-11-10", quantity: 2, kind: "DIED", submissionId: randomUUID() }, { as: workerCookie });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const row = await inFarm(() => prisma.mortalityEvent.findUnique({ where: { id: r.data.id } }));
  assert.equal(row.createdByUserId, worker);
  assert.equal(row.channel, "WEB");
  assert.equal(row.provenance, "SELF_REPORTED");
});

test("a Quick log entry from a checked AI reading is QUICK_LOG and AI_PROPOSED_CONFIRMED; from typed rules, QUICK_LOG only", async () => {
  const ai = await call(feedUsage, { batchId: flock, date: "2026-11-10", amount: 50, unit: "KG", submissionId: randomUUID() }, { entry: "quick-log-ai" });
  assert.equal(ai.status, 201, JSON.stringify(ai.data));
  const aiRow = await inFarm(() => prisma.feedUsage.findFirst({ where: { batchId: flock }, orderBy: { createdAt: "desc" } }));
  assert.deepEqual([aiRow.createdByUserId, aiRow.channel, aiRow.provenance], [owner, "QUICK_LOG", "AI_PROPOSED_CONFIRMED"]);
  const rules = await call(mortality, { batchId: flock, date: "2026-11-11", quantity: 1, kind: "DIED", submissionId: randomUUID() }, { entry: "quick-log" });
  const rulesRow = await inFarm(() => prisma.mortalityEvent.findUnique({ where: { id: rules.data.id } }));
  assert.deepEqual([rulesRow.channel, rulesRow.provenance], ["QUICK_LOG", "SELF_REPORTED"]);
});

test("a page cannot claim any other channel", async () => {
  const r = await call(mortality, { batchId: flock, date: "2026-11-12", quantity: 1, kind: "DIED", submissionId: randomUUID() }, { entry: "OPERATOR_WHATSAPP" });
  const row = await inFarm(() => prisma.mortalityEvent.findUnique({ where: { id: r.data.id } }));
  assert.equal(row.channel, "WEB");
});

test("the daily check and the losses and feed it saves are DAILY_CHECK, with the person", async () => {
  const r = await call(checks, { batchId: flock, date: "2026-11-13", diedCount: 3, feedKg: 40, temperatureC: 31, submissionId: randomUUID() });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const check = await inFarm(() => prisma.dailyFlockCheck.findFirst({ where: { batchId: flock, date: day("2026-11-13") } }));
  assert.deepEqual([check.createdByUserId, check.channel], [owner, "DAILY_CHECK"]);
  const loss = await inFarm(() => prisma.mortalityEvent.findFirst({ where: { batchId: flock, date: day("2026-11-13") } }));
  assert.deepEqual([loss.createdByUserId, loss.channel], [owner, "DAILY_CHECK"]);
  const feed = await inFarm(() => prisma.feedUsage.findFirst({ where: { batchId: flock, date: day("2026-11-13") } }));
  if (feed) assert.equal(feed.channel, "DAILY_CHECK");
});

test("an entry synced from the offline queue is OFFLINE, with the person who made it", async () => {
  const r = await call(expenses, { date: "2026-11-14", category: "Repairs", description: "Feeder hinge", amountMinor: 2500, currency: "BBD", offline: { id: randomUUID(), farmId: A, userId: owner } });
  assert.ok(r.status < 300, JSON.stringify(r.data));
  const row = await inFarm(() => prisma.expense.findFirst({ where: { description: "Feeder hinge" } }));
  assert.deepEqual([row.createdByUserId, row.channel], [owner, "OFFLINE"]);
});

test("Oriya's alerts are ORIYA with no person; a script with nobody signed in records nothing rather than a guess", async () => {
  await inFarm(() => keepAlerts({ alertDetails: [{ kind: "HEAT_STRESS", urgent: true, text: "Panting in house 1" }] }, "farm numbers"));
  const alert = await inFarm(() => prisma.healthObservation.findFirst({ where: { category: "ORIYA:HEAT_STRESS" } }));
  assert.deepEqual([alert.createdByUserId, alert.channel], [null, "ORIYA"]);
  const scripted = await inFarm(() => prisma.mortalityEvent.create({ data: { batchId: flock, date: day("2026-11-15"), quantity: 1, kind: "DIED" } }));
  assert.deepEqual([scripted.createdByUserId, scripted.channel], [null, null]);
});

test("a cancelled record put back keeps who first saved it, not who restored it", async () => {
  const r = await call(mortality, { batchId: flock, date: "2026-11-16", quantity: 4, kind: "DIED", submissionId: randomUUID() }, { as: workerCookie });
  await inFarm(() => voidRecord("MortalityEvent", r.data.id, "Entered on the wrong flock", owner));
  const tomb = await inFarm(() => prisma.voidedRecord.findFirst({ where: { entityId: r.data.id } }));
  await inFarm(() => restoreRecord(tomb.id, owner));
  const back = await inFarm(() => prisma.mortalityEvent.findUnique({ where: { id: r.data.id } }));
  assert.deepEqual([back.createdByUserId, back.channel], [worker, "WEB"]);
});
