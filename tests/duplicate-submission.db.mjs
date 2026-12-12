// Directive §68 (duplicate submission) against a real database, through the same API routes the app uses. Each kind
// of identifiable entry is sent twice, as a phone on a poor connection would: a loss (submissionId), feed used
// (submissionId), a sale (externalId) and an offline expense (offline id). Each must have one effect only: one row,
// one change to live birds, feed and stock, and a calm "saved" answer to the retry. A retry with different details
// is refused, never silently merged.
// Needs a disposable database (its name must end in _test), after `npx prisma db push`:
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/duplicate-submission.db.mjs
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
// Offline expenses are accepted only from the app's own origin.
process.env.APP_URL = "http://flockence.test";

const { prisma } = await import("../lib/prisma.ts");
const { runAsFarm, runUnscoped } = await import("../lib/farm-scope.ts");
const { createSession, SESSION_COOKIE } = await import("../lib/auth.ts");
const { loadFlockLedger } = await import("../lib/flock-ledger.ts");
const mortality = await import("../app/api/mortality/route.ts");
const feedUsage = await import("../app/api/feed-usage/route.ts");
const sales = await import("../app/api/sales/route.ts");
const expenses = await import("../app/api/expenses/route.ts");
const weights = await import("../app/api/weights/route.ts");

const A = "dup-sub-" + randomUUID().slice(0, 6);
// The farm's calendar date (America/Barbados), as the routes use: a UTC date is "tomorrow" there after 8 pm.
const today = calendarDateInTimeZone(new Date());
let cookie = "", userId = "", flockId = "", itemId = "";

const send = async (handler, path, body) => {
  const response = await handler(new Request("http://flockence.test" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", origin: "http://flockence.test", cookie },
    body: JSON.stringify(body),
  }));
  return { status: response.status, data: await response.json() };
};
const ok = async (handler, path, body) => {
  const r = await send(handler, path, body);
  assert.ok(r.status >= 200 && r.status < 300, `${path} ${r.status}: ${JSON.stringify(r.data)}`);
  return r.data;
};
const inFarm = (fn) => runAsFarm(A, fn);
const liveBirds = () => inFarm(() => prisma.$transaction(async (tx) => (await loadFlockLedger(tx, flockId)).balance.live));

test.before(async () => {
  await runUnscoped(() => prisma.farm.create({ data: { id: A, name: "Duplicate submission farm" } }));
  await inFarm(async () => {
    const user = await prisma.user.create({ data: { name: "Owner", email: `${A}@example.test`, role: "OWNER" } });
    userId = user.id;
    const flock = await prisma.batch.create({ data: { name: "Broilers A", startDate: new Date("2026-06-01T00:00:00Z"), initialChicks: 1000, chickCostMinor: 0, status: "ACTIVE", productionType: "BROILER" } });
    flockId = flock.id;
    const product = await prisma.product.create({ data: { name: "Eggs, tray", unit: "tray" } });
    itemId = (await prisma.inventoryItem.create({ data: { productId: product.id, quantity: 50 } })).id;
    cookie = `${SESSION_COOKIE}=${encodeURIComponent((await createSession(user.id)).token)}`;
  });
});
test.after(async () => {
  await runUnscoped(async () => {
    await prisma.inventoryItem.deleteMany({ where: { product: { farmId: A } } });
    await prisma.farm.deleteMany({ where: { id: A } });
  });
  await prisma.$disconnect();
});

test("§68: a loss sent twice is one loss; live birds drop once; changed details are refused", async () => {
  const entry = { batchId: flockId, date: today, quantity: 7, kind: "DIED", reason: "Heat", submissionId: "accept68-" + randomUUID() };
  const first = await ok(mortality.POST, "/api/mortality", entry);
  const again = await ok(mortality.POST, "/api/mortality", entry);
  assert.equal(again.id, first.id, "the retry answers with the saved entry");
  assert.equal(await inFarm(() => prisma.mortalityEvent.count({ where: { batchId: flockId } })), 1);
  assert.equal(await liveBirds(), 993, "1000 placed, 7 died once");

  const changed = await send(mortality.POST, "/api/mortality", { ...entry, quantity: 9 });
  // Online entries answer a conflict with 400 and the reason; offline sync uses 409 so the device stops retrying.
  assert.equal(changed.status, 400, "the same entry with a different number is refused");
  assert.match(changed.data.error, /different details/);
  assert.equal(await liveBirds(), 993);
});

test("§68: feed used, sent twice, is one feed entry", async () => {
  const entry = { batchId: flockId, date: today, amount: 25, unit: "KG", submissionId: "accept68-" + randomUUID() };
  const first = await ok(feedUsage.POST, "/api/feed-usage", entry);
  const again = await ok(feedUsage.POST, "/api/feed-usage", entry);
  assert.equal(again.id, first.id);
  assert.equal(again.repeated, true, "the retry is reported as already saved");
  const rows = await inFarm(() => prisma.feedUsage.findMany({ where: { batchId: flockId } }));
  assert.equal(rows.length, 1);
  assert.equal(Number(rows[0].quantityKg), 25);
});

test("§68: a sale sent twice is one sale; stock and revenue change once", async () => {
  const sale = { date: today, currency: "BBD", customerName: "Shop", externalId: "accept68-" + randomUUID(), amountPaidMinor: 6000,
    items: [{ inventoryItemId: itemId, description: "Eggs, tray", quantity: 4, unitPriceMinor: 1500 }] };
  const first = await ok(sales.POST, "/api/sales", sale);
  const again = await ok(sales.POST, "/api/sales", sale);
  assert.equal(again.id, first.id);
  const saved = await inFarm(() => prisma.sale.findMany({ where: { farmId: A }, include: { items: true } }));
  assert.equal(saved.length, 1);
  assert.equal(saved[0].items.length, 1);
  assert.equal(saved[0].items.reduce((s, i) => s + i.totalMinor, 0), 6000, "revenue counted once");
  const item = await inFarm(() => prisma.inventoryItem.findUnique({ where: { id: itemId } }));
  assert.equal(Number(item.quantity), 46, "50 trays, 4 sold once");
});

test("§68: an offline expense synced twice is one expense; changed details are refused", async () => {
  const offline = { id: randomUUID(), farmId: A, userId };
  const expense = { date: today, category: "Repairs", description: "Feeder hinge", amountMinor: 2500, currency: "BBD", offline };
  const first = await ok(expenses.POST, "/api/expenses", expense);
  const again = await ok(expenses.POST, "/api/expenses", expense);
  assert.equal(again.id, first.id);
  assert.equal(await inFarm(() => prisma.expense.count({ where: { farmId: A } })), 1);

  const changed = await send(expenses.POST, "/api/expenses", { ...expense, amountMinor: 9900 });
  assert.equal(changed.status, 409);
  const kept = await inFarm(() => prisma.expense.findMany({ where: { farmId: A } }));
  assert.deepEqual(kept.map((e) => e.amountMinor), [2500], "the saved expense is unchanged");
});

test("§68 (KI-12): an expense entered online and sent twice is one expense; changed details are refused", async () => {
  const before = await inFarm(() => prisma.expense.count({ where: { farmId: A } }));
  const expense = { date: today, category: "Utilities", description: "Electricity", amountMinor: 18000, submissionId: "accept68-" + randomUUID() };
  const first = await ok(expenses.POST, "/api/expenses", expense);
  const again = await send(expenses.POST, "/api/expenses", expense);
  assert.equal(again.status, 200, "the retry answers with the saved expense");
  assert.equal(again.data.id, first.id);
  assert.equal(again.data.repeated, true);
  assert.equal(await inFarm(() => prisma.expense.count({ where: { farmId: A } })), before + 1);

  const changed = await send(expenses.POST, "/api/expenses", { ...expense, amountMinor: 81000 });
  assert.equal(changed.status, 409);
  const saved = await inFarm(() => prisma.expense.findUnique({ where: { id: first.id } }));
  assert.equal(saved.amountMinor, 18000, "the saved expense is unchanged");
  assert.equal(await inFarm(() => prisma.expense.count({ where: { farmId: A } })), before + 1);

  // Without a key (a page opened before the update), the expense is refused with a "reload" message, never saved
  // without protection (inventory fix 2).
  const keyless = await send(expenses.POST, "/api/expenses", { date: today, category: "Utilities", description: "Water", amountMinor: 4000 });
  assert.equal(keyless.status, 400);
  assert.equal(keyless.data.code, "SUBMISSION_KEY_REQUIRED");
  assert.equal(await inFarm(() => prisma.expense.count({ where: { farmId: A } })), before + 1);
});

test("§68: a weight sample sent twice is one record (one per flock, date and measurement)", async () => {
  const sample = { batchId: flockId, date: today, quantity: 20, avgWeightKg: 1.85, scope: "SAMPLE", liveOrDressed: "LIVE" };
  const first = await ok(weights.POST, "/api/weights", sample);
  const again = await ok(weights.POST, "/api/weights", sample);
  assert.equal(again.id, first.id);
  const rows = await inFarm(() => prisma.weightRecord.findMany({ where: { batchId: flockId } }));
  assert.equal(rows.length, 1);
  assert.equal(Number(rows[0].avgWeightKg), 1.85);
});
