// Directive §70 (offline synchronization), §72 (security and role isolation, through the API routes themselves) and
// §75 (concurrent transactions), against a real database, calling the app's own route handlers with real sessions.
// Needs a disposable database (its name must end in _test), after `npx prisma db push`:
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/offline-security-concurrency.db.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { calendarDateInTimeZone } from "../lib/poultry-metrics.mjs";

const databaseUrl = new URL(process.env.DATABASE_URL ?? "postgresql://localhost");
if (!/^\/[A-Za-z0-9_]+_test$/.test(databaseUrl.pathname)) {
  console.error("Refusing: DATABASE_URL must name a disposable database ending in _test.");
  process.exit(2);
}
process.env.AUTH_SECRET ??= "t".repeat(40);
// Offline sync is accepted only from the app's own origin.
process.env.APP_URL = "http://flockence.test";

const { prisma } = await import("../lib/prisma.ts");
const { runAsFarm, runUnscoped } = await import("../lib/farm-scope.ts");
const { createSession, SESSION_COOKIE } = await import("../lib/auth.ts");
const { loadFlockLedger } = await import("../lib/flock-ledger.ts");
const mortality = await import("../app/api/mortality/route.ts");
const feedUsage = await import("../app/api/feed-usage/route.ts");
const flockLedger = await import("../app/api/flock-ledger/route.ts");
const expenses = await import("../app/api/expenses/route.ts");
const sales = await import("../app/api/sales/route.ts");

const run = randomUUID().slice(0, 6);
const A = "osc-a-" + run, B = "osc-b-" + run;
// The farm's calendar date (America/Barbados), as the routes use: a UTC date is "tomorrow" there after 8 pm.
const today = calendarDateInTimeZone(new Date());
const people = {};
let flockA = "", smallFlock = "", itemA = "", lossA = "";

const call = async (handler, who, method, path, body) => {
  const response = await handler(new Request("http://flockence.test" + path, {
    method, headers: { "Content-Type": "application/json", origin: "http://flockence.test", cookie: people[who].cookie },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }));
  return { status: response.status, data: await response.json().catch(() => null) };
};
const live = (farm, batchId) => runAsFarm(farm, () => prisma.$transaction(async (tx) => (await loadFlockLedger(tx, batchId)).balance.live));

test.before(async () => {
  await runUnscoped(async () => {
    for (const [id, name] of [[A, "Farm A"], [B, "Farm B"]]) await prisma.farm.create({ data: { id, name } });
  });
  for (const [key, farm, role] of [["ownerA", A, "OWNER"], ["workerA", A, "WORKER"], ["viewerA", A, "READ_ONLY"], ["ownerB", B, "OWNER"]]) {
    await runAsFarm(farm, async () => {
      const user = await prisma.user.create({ data: { name: key, email: `${key}-${run}@example.test`, role } });
      people[key] = { id: user.id, farm, cookie: `${SESSION_COOKIE}=${encodeURIComponent((await createSession(user.id)).token)}` };
    });
  }
  await runAsFarm(A, async () => {
    flockA = (await prisma.batch.create({ data: { name: "Flock A", startDate: new Date("2026-06-01T00:00:00Z"), initialChicks: 500, chickCostMinor: 0, status: "ACTIVE", productionType: "BROILER" } })).id;
    smallFlock = (await prisma.batch.create({ data: { name: "Small flock", startDate: new Date("2026-06-01T00:00:00Z"), initialChicks: 10, chickCostMinor: 0, status: "ACTIVE", productionType: "BROILER" } })).id;
    lossA = (await prisma.mortalityEvent.create({ data: { batchId: flockA, date: new Date("2026-07-01T00:00:00Z"), quantity: 2, kind: "DIED" } })).id;
    const product = await prisma.product.create({ data: { name: "Whole bird", unit: "bird" } });
    itemA = (await prisma.inventoryItem.create({ data: { productId: product.id, quantity: 5 } })).id;
  });
});
test.after(async () => {
  await runUnscoped(async () => {
    await prisma.inventoryItem.deleteMany({ where: { product: { farmId: { in: [A, B] } } } });
    await prisma.farm.deleteMany({ where: { id: { in: [A, B] } } });
  });
  await prisma.$disconnect();
});

// ---------------------------------------------------------------- §70 offline synchronization
test("§70: a loss recorded offline syncs once, the flock updates, a replay is not a second loss, and a conflict is refused", async () => {
  const offline = { id: randomUUID(), farmId: A, userId: people.workerA.id };
  const entry = { batchId: flockA, date: today, quantity: 3, kind: "DIED", reason: "Found in the morning", offline };
  const before = await live(A, flockA);
  const first = await call(mortality.POST, "workerA", "POST", "/api/mortality", entry);
  assert.equal(first.status, 201, JSON.stringify(first.data));
  const replay = await call(mortality.POST, "workerA", "POST", "/api/mortality", entry);
  assert.ok(replay.status < 300, "a replay of the same queued entry is answered with the saved one");
  assert.equal(replay.data.id, first.data.id);
  assert.equal(await live(A, flockA), before - 3, "the flock ledger (every workspace's source) dropped once");

  const conflict = await call(mortality.POST, "workerA", "POST", "/api/mortality", { ...entry, quantity: 4 });
  assert.equal(conflict.status, 409, "the same queued entry with different details is a conflict for a person to review");
  assert.equal(await live(A, flockA), before - 3);
});

test("§70: an offline entry from another person's device, or from outside the app, is not accepted", async () => {
  const forged = await call(mortality.POST, "workerA", "POST", "/api/mortality", { batchId: flockA, date: today, quantity: 1, kind: "DIED", offline: { id: randomUUID(), farmId: A, userId: people.ownerA.id } });
  assert.equal(forged.status, 403);
  const response = await mortality.POST(new Request("http://flockence.test/api/mortality", {
    method: "POST", headers: { "Content-Type": "application/json", origin: "http://elsewhere.test", cookie: people.workerA.cookie },
    body: JSON.stringify({ batchId: flockA, date: today, quantity: 1, kind: "DIED", offline: { id: randomUUID(), farmId: A, userId: people.workerA.id } }),
  }));
  assert.equal(response.status, 403);
});

// ---------------------------------------------------------------- §72 security and role isolation
test("§72: another farm's owner cannot read, change or record against farm A's records through the routes", async () => {
  const ledger = await call(flockLedger.GET, "ownerB", "GET", `/api/flock-ledger?batchId=${flockA}`);
  assert.equal(ledger.status, 404);
  const correct = await call(mortality.PATCH, "ownerB", "PATCH", `/api/mortality?id=${lossA}`, { quantity: 1, correctionReason: "Not my farm" });
  assert.equal(correct.status, 404);
  const feed = await call(feedUsage.POST, "ownerB", "POST", "/api/feed-usage", { batchId: flockA, date: today, amount: 10, unit: "KG", submissionId: "osc72-" + randomUUID() });
  assert.equal(feed.status, 404);
  const loss = await call(mortality.POST, "ownerB", "POST", "/api/mortality", { batchId: flockA, date: today, quantity: 1, kind: "DIED", submissionId: "osc72-" + randomUUID() });
  assert.equal(loss.status, 404);
  const unchanged = await runAsFarm(A, () => prisma.mortalityEvent.findUnique({ where: { id: lossA } }));
  assert.equal(unchanged.quantity, 2);
  await runAsFarm(A, () => prisma.expense.create({ data: { farmId: A, date: new Date(), category: "Utilities", description: "A's bill", amountMinor: 100 } }));
  const list = await call(expenses.GET, "ownerB", "GET", "/api/expenses");
  assert.equal(list.status, 200);
  assert.ok(list.data.every((e) => e.farmId === B), "farm B sees none of farm A's expenses");
});

test("§72: role limits hold on the routes themselves, not only in the menus", async () => {
  const workerExpense = await call(expenses.POST, "workerA", "POST", "/api/expenses", { date: today, category: "Utilities", description: "Power", amountMinor: 500 });
  assert.equal(workerExpense.status, 403);
  const workerCorrect = await call(mortality.PATCH, "workerA", "PATCH", `/api/mortality?id=${lossA}`, { quantity: 1, correctionReason: "Recount" });
  assert.equal(workerCorrect.status, 403);
  const viewerLoss = await call(mortality.POST, "viewerA", "POST", "/api/mortality", { batchId: flockA, date: today, quantity: 1, kind: "DIED" });
  assert.equal(viewerLoss.status, 403);
  const viewerRead = await call(flockLedger.GET, "viewerA", "GET", `/api/flock-ledger?batchId=${flockA}`);
  assert.equal(viewerRead.status, 200, "a read-only member can still read");
  const anonymous = await mortality.POST(new Request("http://flockence.test/api/mortality", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ batchId: flockA, date: today, quantity: 1 }) }));
  assert.equal(anonymous.status, 401);
});

// ---------------------------------------------------------------- §75 concurrent transactions
test("§75: two losses sent at the same moment for a 10-bird flock cannot take it below zero", async () => {
  const [one, two] = await Promise.all([6, 6].map((quantity) =>
    call(mortality.POST, "ownerA", "POST", "/api/mortality", { batchId: smallFlock, date: today, quantity, kind: "DIED", submissionId: "osc75-" + randomUUID() })));
  const saved = [one, two].filter((r) => r.status === 201);
  assert.equal(saved.length, 1, `exactly one is saved (${one.status}, ${two.status})`);
  assert.equal(await live(A, smallFlock), 4);
  assert.equal(await runAsFarm(A, () => prisma.mortalityEvent.count({ where: { batchId: smallFlock } })), 1);
});

test("§75: two sales sent at the same moment for the last 5 birds in stock cannot oversell", async () => {
  const sale = () => ({ date: today, currency: "BBD", customerName: "Shop", externalId: "osc75-" + randomUUID(), amountPaidMinor: 4000,
    items: [{ inventoryItemId: itemA, description: "Whole bird", quantity: 4, unitPriceMinor: 1000 }] });
  const results = await Promise.all([sale(), sale()].map((body) => call(sales.POST, "ownerA", "POST", "/api/sales", body)));
  const saved = results.filter((r) => r.status === 201 || r.status === 200);
  assert.equal(saved.length, 1, `exactly one sale is saved (${results.map((r) => r.status).join(", ")})`);
  const item = await runAsFarm(A, () => prisma.inventoryItem.findUnique({ where: { id: itemA } }));
  assert.equal(Number(item.quantity), 1, "5 in stock, 4 sold once, never negative");
  assert.equal(await runAsFarm(A, () => prisma.sale.count({ where: { farmId: A } })), 1);
});
