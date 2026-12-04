// §48 environmental readings against a real database: the latest reading per thermometer, this farm only, within
// the window. Needs a disposable database (its name must end in _test), after `npx prisma db push`:
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/environment-readings.db.mjs
import test from "node:test";
import assert from "node:assert/strict";

const databaseUrl = new URL(process.env.DATABASE_URL ?? "postgresql://localhost");
if (!/^\/[A-Za-z0-9_]+_test$/.test(databaseUrl.pathname)) {
  console.error("Refusing: DATABASE_URL must name a disposable database ending in _test.");
  process.exit(2);
}
process.env.AUTH_SECRET ??= "t".repeat(40);

const { prisma } = await import("../lib/prisma.ts");
const { runAsFarm, runUnscoped } = await import("../lib/farm-scope.ts");
const { latestEnvironmentReadings } = await import("../lib/environment-readings.ts");

const A = "environment-farm-a", B = "environment-farm-b";
const NOW = new Date("2026-12-04T12:00:00.000Z");
const ago = (minutes) => new Date(NOW.getTime() - minutes * 60_000);

// ThermometerReading cascades with its farm, so deleting the farms clears everything this file made.
const clear = () => prisma.farm.deleteMany({ where: { id: { in: [A, B] } } });

test.before(async () => {
  await runUnscoped(async () => {
    await clear();
    await prisma.farm.create({ data: { id: A, name: "Environment farm A" } });
    await prisma.farm.create({ data: { id: B, name: "Environment farm B" } });
  });
  const reading = (farmId, sensor, minutes, temperatureC, humidityPercent = null) =>
    prisma.thermometerReading.create({ data: { farmId, sensor, readAt: ago(minutes), temperatureC, humidityPercent, source: "test" } });
  await runAsFarm(A, async () => {
    await reading(A, "Brooder", 30, 31.5, 60);
    await reading(A, "Brooder", 5, 32.25, 58);
    await reading(A, "Barn", 90, 28);
    await reading(A, "Old shed", 8 * 24 * 60, 25, 70);
  });
  await runAsFarm(B, () => reading(B, "Brooder", 1, 99, 99));
});
test.after(async () => { await runUnscoped(clear); await prisma.$disconnect(); });

test("the latest reading per thermometer, from this farm only, within seven days", async () => {
  const rows = await runAsFarm(A, () => latestEnvironmentReadings(NOW));
  assert.deepEqual(rows, [
    { sensor: "Barn", readAt: ago(90).toISOString(), temperatureC: 28, humidityPercent: null },
    { sensor: "Brooder", readAt: ago(5).toISOString(), temperatureC: 32.25, humidityPercent: 58 },
  ]);
});

test("a farm with no recent readings gets an empty list", async () => {
  await runUnscoped(() => prisma.farm.upsert({ where: { id: "environment-farm-c" }, create: { id: "environment-farm-c", name: "Environment farm C" }, update: {} }));
  try {
    assert.deepEqual(await runAsFarm("environment-farm-c", () => latestEnvironmentReadings(NOW)), []);
  } finally {
    await runUnscoped(() => prisma.farm.deleteMany({ where: { id: "environment-farm-c" } }));
  }
});
