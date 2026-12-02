// Pen sensors against a real database: saving the layout (pens checked against the farm's own), the dashboard board
// honouring the display ticks, and a hot pen being recorded once per cooldown. Cameras are off in tests, so the trigger
// is recorded with that reason and no camera is woken. Run in normal and restricted modes.
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/sensor-triggers.db.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const databaseUrl = new URL(process.env.DATABASE_URL ?? "postgresql://localhost");
if (!/^\/[A-Za-z0-9_]+_test$/.test(databaseUrl.pathname)) {
  console.error("Refusing: DATABASE_URL must name a disposable database ending in _test.");
  process.exit(2);
}
process.env.AUTH_SECRET ??= "t".repeat(40);
delete process.env.FLOCKENCE_CAMERA_VISION; // never wake a camera from a test

const { prisma } = await import("../lib/prisma.ts");
const { runAsFarm, runUnscoped } = await import("../lib/farm-scope.ts");
const triggers = await import("../lib/sensor-triggers.ts");

const run = randomUUID().slice(0, 6);
const farmA = "sens-a-" + run, farmB = "sens-b-" + run;
let penA, penB, userA;

test.before(async () => {
  await runUnscoped(async () => { for (const id of [farmA, farmB]) await prisma.farm.create({ data: { id, name: "Sensors " + id } }); });
  await runAsFarm(farmA, async () => {
    userA = (await prisma.user.create({ data: { farmId: farmA, name: "Owner", email: `sens-${run}@example.test`, role: "OWNER" } })).id;
    penA = (await prisma.setting.create({ data: { farmId: farmA, key: `PEN::${run}::a`, value: JSON.stringify({ name: "Pen A" }) } })).id;
    const now = Date.now();
    await prisma.thermometerReading.createMany({ data: [
      { farmId: farmA, sensor: "House 1", readAt: new Date(now - 4 * 60_000), temperatureC: 34.2, humidityPercent: 61, source: "test" },
      { farmId: farmA, sensor: "House 1", readAt: new Date(now - 60 * 60_000), temperatureC: 29, humidityPercent: 55, source: "test" },
      { farmId: farmA, sensor: "Store", readAt: new Date(now - 4 * 60_000), temperatureC: 25, humidityPercent: 40, source: "test" },
    ] });
  });
  await runAsFarm(farmB, async () => {
    penB = (await prisma.setting.create({ data: { farmId: farmB, key: `PEN::${run}::b`, value: JSON.stringify({ name: "Pen B" }) } })).id;
  });
});

test.after(async () => {
  await runUnscoped(() => prisma.farm.deleteMany({ where: { id: { in: [farmA, farmB] } } }));
  await prisma.$disconnect();
});

test("the layout accepts only the farm's own pens, and limits need a pen", async () => {
  await runAsFarm(farmA, async () => {
    assert.match((await triggers.saveLayout({ sensors: { "House 1": { highC: 32 } } }, userA)).error, /choose its pen/);
    const other = await triggers.saveLayout({ sensors: { "House 1": { penId: penB, show: true } } }, userA);
    assert.equal(other.layout.sensors["House 1"].penId, null, "another farm's pen is dropped");
    const saved = await triggers.saveLayout({ show: { temperature: true, humidity: false }, sensors: { "House 1": { penId: penA, highC: 32, record: true }, Store: { show: false } } }, userA);
    assert.ok(saved.layout, JSON.stringify(saved));
    const settings = await triggers.sensorSettings();
    const house = settings.sensors.find((s) => s.name === "House 1");
    assert.equal(house.penId, penA);
    assert.equal(house.status, "HIGH");
    assert.equal(house.latest.temperatureC, 34.2, "the latest reading, not an older one");
    assert.deepEqual(settings.pens.map((p) => p.name), ["Pen A"], "only this farm's pens");
  });
});

test("the dashboard shows only ticked sensors and only the chosen measures", async () => {
  await runAsFarm(farmA, async () => {
    const board = await triggers.sensorBoard();
    assert.deepEqual(board.sensors.map((s) => s.name), ["House 1"], "Store is unticked");
    assert.equal(board.sensors[0].pen, "Pen A");
    assert.equal(board.sensors[0].humidityPercent, null, "humidity is not shown");
    assert.equal(board.sensors[0].temperatureC, 34.2);
  });
  await runAsFarm(farmB, async () => assert.deepEqual((await triggers.sensorBoard()).sensors, [], "another farm sees none of these readings"));
});

test("a camera capture is told its own pen's readings, and nothing for a pen without sensors", async () => {
  await runAsFarm(farmA, async () => {
    const text = await triggers.penConditions(penA);
    assert.match(text, /House 1 34\.2 °C, 61% humidity/);
    assert.doesNotMatch(text, /Store/, "Store is not in this pen");
    assert.equal(await triggers.penConditions("no-such-pen"), null);
  });
});

test("a hot pen is recorded once per cooldown; with cameras off, nothing is woken and the reason is kept", async () => {
  const now = new Date();
  const first = await runAsFarm(farmA, () => triggers.runSensorTriggers(now));
  assert.equal(first.fired, 1);
  const again = await runAsFarm(farmA, () => triggers.runSensorTriggers(new Date(now.getTime() + 5 * 60_000)));
  assert.equal(again.fired, 0, "inside the cooldown");
  const events = (await runAsFarm(farmA, () => triggers.sensorSettings())).events;
  assert.equal(events.length, 1);
  assert.equal(events[0].penName, "Pen A");
  assert.equal(events[0].status, "HIGH");
  assert.equal(events[0].checked, 0);
  assert.match(events[0].note, /Cameras are switched off/);
  assert.equal((await runAsFarm(farmB, () => triggers.runSensorTriggers(now))).fired, 0, "a farm without limits does nothing");
});
