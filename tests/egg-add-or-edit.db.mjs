// One egg collection per flock per day, against a real database through the route the app uses: a second save
// without a choice is refused with the day's figures; ADD sums the day under the flock lock (two phones at once both
// count, a retry does not count twice) and keeps the size split and stock; EDIT needs the version the person saw.
// Needs a disposable database (its name must end in _test), after `npx prisma db push`:
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/egg-add-or-edit.db.mjs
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

const A = "eggaddedit-" + randomUUID().slice(0, 6);
const DATE = "2026-11-20";
const day = (s) => new Date(s + "T00:00:00.000Z");
let cookie = "", hens = "";

const save = async (body) => {
  const response = await eggCollections.POST(new Request("http://flockence.test/api/egg-collections", {
    method: "POST", headers: { "Content-Type": "application/json", cookie },
    body: JSON.stringify({ batchId: hens, date: DATE, dirtyEggs: 0, crackedEggs: 0, floorEggs: 0, rejectedEggs: 0, brokenEggs: 0, householdEggs: 0, hatchingEggs: 0, averageEggWeightG: null, notes: null, ...body }),
  }));
  return { status: response.status, data: await response.json() };
};
const stored = () => runAsFarm(A, () => prisma.eggCollection.findUnique({
  where: { batchId_date: { batchId: hens, date: day(DATE) } },
  include: { grades: { include: { inventoryItem: true } } },
}));
const grade = (row, g) => row.grades.find((x) => x.grade === g);

test.before(async () => {
  await runUnscoped(() => prisma.farm.create({ data: { id: A, name: "Egg add or edit farm" } }));
  await runAsFarm(A, async () => {
    const user = await prisma.user.create({ data: { name: "Owner", email: `${A}@example.test`, role: "OWNER" } });
    cookie = `${SESSION_COOKIE}=${encodeURIComponent((await createSession(user.id)).token)}`;
    hens = (await prisma.batch.create({ data: { name: "Layers", startDate: day("2026-06-01"), initialChicks: 500, chickCostMinor: 0, status: "ACTIVE", productionType: "LAYER", layerStage: "LAYING" } })).id;
  });
});
test.after(async () => {
  await runUnscoped(async () => {
    await prisma.inventoryItem.deleteMany({ where: { product: { farmId: A } } });
    await prisma.farm.deleteMany({ where: { id: A } });
  });
  await prisma.$disconnect();
});

test("the morning round, sized, is saved as the day's collection", async () => {
  const r = await save({ totalEggs: 180, saleableEggs: 170, dirtyEggs: 6, crackedEggs: 4, grades: [{ grade: "LARGE", quantity: 100 }, { grade: "MEDIUM", quantity: 70 }] });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const row = await stored();
  assert.equal(row.totalEggs, 180);
  assert.equal(Number(grade(row, "LARGE").inventoryItem.quantity), 100);
});

test("a second save with no choice is refused with the day's figures; nothing changes", async () => {
  const r = await save({ totalEggs: 120, saleableEggs: 120, grades: [{ grade: "UNGRADED", quantity: 120 }] });
  assert.equal(r.status, 409);
  assert.equal(r.data.code, "EGG_COLLECTION_EXISTS");
  assert.equal(r.data.existing.totalEggs, 180);
  assert.deepEqual(r.data.existing.grades.filter((g) => g.quantity > 0).map((g) => g.grade).sort(), ["LARGE", "MEDIUM"]);
  const row = await stored();
  assert.equal(row.totalEggs, 180);
  assert.equal(grade(row, "LARGE").quantity, 100, "the size split is untouched");
});

test("ADD without a retry key is refused", async () => {
  const r = await save({ mode: "ADD", totalEggs: 10, saleableEggs: 10, grades: [{ grade: "UNGRADED", quantity: 10 }] });
  assert.equal(r.status, 400);
});

test("ADD sums the day, keeps the sizes, adds the new eggs to stock, and a retry adds nothing more", async () => {
  const key = "eggadd-" + randomUUID();
  const body = { mode: "ADD", submissionId: key, totalEggs: 120, saleableEggs: 116, crackedEggs: 2, floorEggs: 2, grades: [{ grade: "UNGRADED", quantity: 116 }] };
  const r = await save(body);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  let row = await stored();
  assert.equal(row.totalEggs, 300);
  assert.equal(row.saleableEggs, 286);
  assert.equal(row.crackedEggs, 6);
  assert.equal(grade(row, "LARGE").quantity, 100);
  assert.equal(grade(row, "MEDIUM").quantity, 70);
  assert.equal(grade(row, "UNGRADED").quantity, 116);
  assert.equal(Number(grade(row, "UNGRADED").inventoryItem.quantity), 116);
  const retry = await save(body);
  assert.equal(retry.status, 200);
  row = await stored();
  assert.equal(row.totalEggs, 300, "the same retry key is one addition");
  assert.equal(Number(grade(row, "UNGRADED").inventoryItem.quantity), 116);
  const audit = await runAsFarm(A, () => prisma.auditLog.findFirst({ where: { action: "EGG_COLLECTION_ADDED_TO", entityId: row.id } }));
  assert.equal(JSON.parse(audit.beforeJson).totalEggs, 180);
});

test("two phones adding at the same moment are both counted", async () => {
  const add = (n) => save({ mode: "ADD", submissionId: "eggadd-" + randomUUID(), totalEggs: n, saleableEggs: n, grades: [{ grade: "UNGRADED", quantity: n }] });
  const [a, b] = await Promise.all([add(30), add(20)]);
  assert.equal(a.status, 200, JSON.stringify(a.data));
  assert.equal(b.status, 200, JSON.stringify(b.data));
  const row = await stored();
  assert.equal(row.totalEggs, 350);
  assert.equal(grade(row, "UNGRADED").quantity, 166);
  assert.equal(Number(grade(row, "UNGRADED").inventoryItem.quantity), 166);
});

test("EDIT needs the version the person saw: an old one is refused, the current one saves and keeps the old figures", async () => {
  const before = await stored();
  const stale = await save({ mode: "EDIT", expectedUpdatedAt: new Date(before.updatedAt.getTime() - 60000).toISOString(), totalEggs: 340, saleableEggs: 330, crackedEggs: 10, grades: [{ grade: "LARGE", quantity: 100 }, { grade: "MEDIUM", quantity: 70 }, { grade: "UNGRADED", quantity: 160 }] });
  assert.equal(stale.status, 409);
  assert.match(stale.data.error, /changed this day's eggs/);
  assert.equal((await stored()).totalEggs, 350);
  const ok = await save({ mode: "EDIT", expectedUpdatedAt: before.updatedAt.toISOString(), totalEggs: 340, saleableEggs: 330, crackedEggs: 10, grades: [{ grade: "LARGE", quantity: 100 }, { grade: "MEDIUM", quantity: 70 }, { grade: "UNGRADED", quantity: 160 }] });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  const row = await stored();
  assert.equal(row.totalEggs, 340);
  assert.equal(Number(grade(row, "UNGRADED").inventoryItem.quantity), 160, "stock follows the correction");
  const audit = await runAsFarm(A, () => prisma.auditLog.findFirst({ where: { action: "EGG_COLLECTION_EDITED", entityId: row.id } }));
  assert.equal(JSON.parse(audit.beforeJson).totalEggs, 350);
});

test("an edit cannot take back eggs that were already sold", async () => {
  const row = await stored();
  await runAsFarm(A, () => prisma.inventoryItem.update({ where: { id: grade(row, "LARGE").inventoryItem.id }, data: { quantity: { decrement: 90 } } }));
  const r = await save({ mode: "EDIT", expectedUpdatedAt: row.updatedAt.toISOString(), totalEggs: 250, saleableEggs: 240, crackedEggs: 10, grades: [{ grade: "LARGE", quantity: 10 }, { grade: "MEDIUM", quantity: 70 }, { grade: "UNGRADED", quantity: 160 }] });
  assert.equal(r.status, 409);
  assert.match(r.data.error, /already been sold or used/);
  assert.equal((await stored()).totalEggs, 340);
});
