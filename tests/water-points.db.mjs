// Water points against a real database, through the routes the app uses: set up founts, a hand-filled tank and a
// tank that refills itself with an inlet meter in cubic metres; readings are stored in litres with what was read.
// Needs a disposable database (its name must end in _test), after `npx prisma db push`:
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/water-points.db.mjs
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
const points = await import("../app/api/water-points/route.ts");
const readings = await import("../app/api/water-readings/route.ts");

const A = "waterpts-" + randomUUID().slice(0, 6);
let owner = "", worker = "";
const call = async (handler, path, body, cookie = owner) => {
  const response = await handler(new Request("http://flockence.test" + path, { method: "POST", headers: { "Content-Type": "application/json", cookie }, body: JSON.stringify(body) }));
  return { status: response.status, data: await response.json() };
};

test.before(async () => {
  await runUnscoped(() => prisma.farm.create({ data: { id: A, name: "Water points farm" } }));
  await runAsFarm(A, async () => {
    const o = await prisma.user.create({ data: { name: "Owner", email: `${A}-o@example.test`, role: "OWNER" } });
    const w = await prisma.user.create({ data: { name: "Worker", email: `${A}-w@example.test`, role: "WORKER" } });
    owner = `${SESSION_COOKIE}=${encodeURIComponent((await createSession(o.id)).token)}`;
    worker = `${SESSION_COOKIE}=${encodeURIComponent((await createSession(w.id)).token)}`;
  });
});
test.after(async () => {
  await runUnscoped(() => prisma.farm.deleteMany({ where: { id: A } }));
  await prisma.$disconnect();
});

test("only an owner or manager sets up water points; bad set-ups are refused", async () => {
  assert.equal((await call(points.POST, "/api/water-points", { name: "Founts", method: "DRINKERS", capacity: 1.5, capacityUnit: "US_GAL", count: 6 }, worker)).status, 403);
  assert.equal((await call(points.POST, "/api/water-points", { name: "Header tank", method: "TANK" })).status, 400);
  for (const p of [
    { name: "Founts", method: "DRINKERS", capacity: 1.5, capacityUnit: "US_GAL", count: 6 },
    { name: "Header tank", method: "TANK", shape: { type: "UPRIGHT_ROUND", diameterCm: 100, heightCm: 100 } },
    { name: "Roof tank", method: "AUTO_FILL_TANK", unit: "M3" },
  ]) assert.equal((await call(points.POST, "/api/water-points", p)).status, 200);
  const list = await call(points.POST, "/api/water-points", { name: "Founts", method: "DRINKERS", capacity: 1.5, capacityUnit: "US_GAL", count: 8 });
  assert.equal(list.data.points.length, 3, "saving by the same name changes it, not a second one");
  assert.equal(list.data.points.find((p) => p.name === "Founts").count, 8);
});

test("a worker records fount visits; litres are worked out and the raw answers kept", async () => {
  const visit = (entry) => call(readings.POST, "/api/water-readings", { waterPoint: "founts", entry, submissionId: randomUUID() }, worker);
  const evening = await visit({ before: "EMPTY", emptied: false, after: "FULL" });
  assert.equal(evening.status, 201, JSON.stringify(evening.data));
  const morning = await visit({ before: "QUARTER", emptied: true, after: "FULL" });
  assert.equal(morning.status, 201);
  // 8 founts × 5.678 L = 45.425 L; drunk overnight = three quarters = 34.069 L.
  assert.ok(Math.abs(morning.data.usedSinceLast.litres - 34.069) < 0.01, JSON.stringify(morning.data.usedSinceLast));
  assert.match(morning.data.reading.notes, /before quarter, emptied, after full/);
});

test("a tank that refills itself: level readings refused, inlet meter in m³ stored in litres", async () => {
  const level = await call(readings.POST, "/api/water-readings", { waterPoint: "Roof tank", entry: { depthCm: 80 } }, worker);
  assert.equal(level.status, 400);
  assert.match(level.data.error, /refills itself/);
  const at = (h) => new Date(Date.now() - h * 3600000).toISOString();
  assert.equal((await call(readings.POST, "/api/water-readings", { waterPoint: "Roof tank", entry: { meter: "1203.250" }, readAt: at(24), submissionId: randomUUID() }, worker)).status, 201);
  const second = await call(readings.POST, "/api/water-readings", { waterPoint: "Roof tank", entry: { meter: "1203.730" }, readAt: at(0), submissionId: randomUUID() }, worker);
  assert.equal(second.data.usedSinceLast.litres, 480);
  assert.equal(Number(second.data.reading.readingL), 1203730);
});

test("an unknown water point is refused; the old litres form still works", async () => {
  assert.equal((await call(readings.POST, "/api/water-readings", { waterPoint: "Nowhere", entry: {} }, worker)).status, 404);
  const old = await call(readings.POST, "/api/water-readings", { source: "House 1 meter", kind: "METER", readingL: 500, submissionId: randomUUID() }, worker);
  assert.equal(old.status, 201);
});


test("concurrent water submissions with the same key save only once", async () => {
  const data = { source: "Concurrent meter", kind: "METER", readingL: 500, submissionId: randomUUID() };
  const send = (body) => call(readings.POST, "/api/water-readings", body, worker);
  const result = await Promise.all([send(data), send(data)]);
  assert.deepEqual(result.map(r => r.status).sort(), [200, 201]);
  assert.equal(result.find(r => r.status === 200).data.repeated, true);
  assert.equal((await send({ ...data, readingL: 501 })).status, 409);
});
