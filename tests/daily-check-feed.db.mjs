// Owner decision D-18 (KI-16): the daily flock check adds its own feed record and never overwrites feed recorded
// elsewhere; a resend of the same check (same submissionId) is not counted twice.
// Needs a disposable database (its name must end in _test), after `npx prisma db push`:
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/daily-check-feed.db.mjs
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
const dailyCheck = await import("../app/api/daily-flock-check/route.ts");

const A = "dailyfeed-" + randomUUID().slice(0, 6);
const day = (s) => new Date(s + "T00:00:00.000Z");
const DATE = "2026-11-20";
let cookie = "", flock = "", morning = "";

const check = async (body) => {
  const response = await dailyCheck.POST(new Request("http://flockence.test/api/daily-flock-check", {
    method: "POST", headers: { "Content-Type": "application/json", cookie }, body: JSON.stringify({ batchId: flock, date: DATE, ...body }),
  }));
  return { status: response.status, data: await response.json() };
};
const feedRows = () => runAsFarm(A, () => prisma.feedUsage.findMany({ where: { batchId: flock, date: day(DATE) }, orderBy: { createdAt: "asc" } }));
const totalKg = (rows) => rows.reduce((s, r) => s + Number(r.quantityKg), 0);

test.before(async () => {
  await runUnscoped(() => prisma.farm.create({ data: { id: A, name: "Daily feed farm" } }));
  await runAsFarm(A, async () => {
    const user = await prisma.user.create({ data: { name: "Owner", email: `${A}@example.test`, role: "OWNER" } });
    cookie = `${SESSION_COOKIE}=${encodeURIComponent((await createSession(user.id)).token)}`;
    flock = (await prisma.batch.create({ data: { name: "Daily feed flock", startDate: day("2026-11-01"), initialChicks: 1000, chickCostMinor: 0, status: "ACTIVE", productionType: "BROILER" } })).id;
    await prisma.feedPurchase.create({ data: { farmId: A, date: day("2026-11-01"), feedType: "Starter", bagSizeKg: 25, quantityBags: 40, unitCostMinor: 5000 } });
    // Feed put out in the morning from the Feed used form.
    morning = (await prisma.feedUsage.create({ data: { batchId: flock, date: day(DATE), feedType: "Starter", quantityKg: 30, costMinor: 6000, note: "Feed used" } })).id;
  });
});
test.after(async () => {
  await runUnscoped(() => prisma.farm.deleteMany({ where: { id: A } }));
  await prisma.$disconnect();
});

test("the evening check adds its feed; the morning's feed is untouched", async () => {
  const submissionId = "dfc-" + randomUUID();
  const r = await check({ feedKg: 20, submissionId });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const rows = await feedRows();
  assert.equal(rows.length, 2);
  assert.equal(totalKg(rows), 50, "30 kg in the morning + 20 kg at the check");
  const kept = rows.find((x) => x.id === morning);
  assert.equal(Number(kept.quantityKg), 30);
  assert.equal(kept.note, "Feed used", "the morning record is not rewritten");

  const resend = await check({ feedKg: 20, submissionId });
  assert.ok(resend.status < 300, JSON.stringify(resend.data));
  assert.equal((await feedRows()).length, 2, "a resend of the same check is not a second feed record");
});

test("a second check the same day adds again, never replaces", async () => {
  const r = await check({ feedKg: 10, submissionId: "dfc-" + randomUUID() });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const rows = await feedRows();
  assert.equal(rows.length, 3);
  assert.equal(totalKg(rows), 60);
});
