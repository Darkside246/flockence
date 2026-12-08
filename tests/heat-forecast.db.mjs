// The pen heat forecast against a real database (lib/heat-forecast.ts): it learns a pen's difference from outside from
// that pen's thermometer, uses the thermometer for the current hour, raises the level for a crowded pen, and never reads
// another farm's pens, sensors or weather.
// Needs a disposable database (its name must end in _test), after `npx prisma db push`:
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/heat-forecast.db.mjs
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
const { heatForecast, heatBriefing } = await import("../lib/heat-forecast.ts");

const A = "heatA-" + randomUUID().slice(0, 6), B = "heatB-" + randomUUID().slice(0, 6);
const H = 3_600_000, now = new Date();
const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Barbados", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });
const local = (d) => { const p = Object.fromEntries(fmt.formatToParts(d).map((x) => [x.type, x.value])); return { text: `${p.year}-${p.month}-${p.day} ${p.hour}:00`, hour: Number(p.hour) }; };
const outsideAt = (hour) => (hour >= 11 && hour <= 15 ? 36 : 27);
const startOfHour = new Date(Math.floor(now.getTime() / H) * H);

async function seedFarm(id, penOffsetC) {
  await runUnscoped(() => prisma.farm.create({ data: { id, name: `Heat farm ${id}` } }));
  return runAsFarm(id, async () => {
    const pen = await prisma.setting.create({ data: { farmId: id, key: `PEN::u1::${id}`, value: JSON.stringify({ name: "Pen 1", housingMode: "OPEN_SIDED_HOT", lengthM: 10, widthM: 10, active: true }) } });
    await prisma.setting.create({ data: { farmId: id, key: "SENSOR_LAYOUT_V1", value: JSON.stringify({ sensors: { "Pen 1 thermometer": { penId: pen.id, show: true } } }) } });
    const snapshot = (observedAt, c, forecast = []) => ({
      farmId: id, provider: "WeatherAPI.com", observedAt, fetchedAt: observedAt, latitude: 13.1, longitude: -59.6, tempC: c, feelsLikeC: c,
      humidityPercent: 65, windKph: 10, precipitationMm: 0, condition: "Sunny", heatRisk: "LOW", heatAdvice: "", forecastJson: JSON.stringify(forecast),
    });
    // 72 hours of outside weather on the hour, and the pen thermometer 5 minutes later, penOffsetC hotter and 5 % drier.
    const rows = [], readings = [];
    for (let h = 72; h >= 1; h -= 1) {
      const at = new Date(startOfHour.getTime() - h * H), c = outsideAt(local(at).hour);
      rows.push(snapshot(at, c));
      readings.push({ farmId: id, sensor: "Pen 1 thermometer", readAt: new Date(at.getTime() + 5 * 60_000), temperatureC: c + penOffsetC, humidityPercent: 60, source: "TEST" });
    }
    const forecast = Array.from({ length: 50 }, (_, h) => { const l = local(new Date(startOfHour.getTime() + h * H)); return { time: l.text, tempC: outsideAt(l.hour), humidityPercent: 65, rainChancePercent: 0, precipitationMm: 0, windKph: 10, heatRisk: "LOW" }; });
    rows.push({ ...snapshot(startOfHour, outsideAt(local(startOfHour).hour), forecast), fetchedAt: now });
    await prisma.weatherSnapshot.createMany({ data: rows });
    readings.push({ farmId: id, sensor: "Pen 1 thermometer", readAt: new Date(now.getTime() - 5 * 60_000), temperatureC: 31.4, humidityPercent: 70, source: "TEST" });
    await prisma.thermometerReading.createMany({ data: readings });
    // 1,000 broilers at 2 kg in 100 m²: 20 kg/m², above the 18 kg/m² open-sided hot maximum.
    const flock = await prisma.batch.create({ data: { name: `Broilers ${id}`, startDate: new Date(now.getTime() - 30 * 24 * H), initialChicks: 1000, chickCostMinor: 0, status: "ACTIVE", placementHouse: "Pen 1" } });
    await prisma.weightRecord.create({ data: { batchId: flock.id, date: new Date(now.getTime() - 24 * H), scope: "SAMPLE", quantity: 20, avgWeightKg: 2, liveOrDressed: "LIVE" } });
    return pen.id;
  });
}

let penA = "";
test.before(async () => {
  penA = await seedFarm(A, 2);
  await seedFarm(B, 6);
});
test.after(async () => {
  await runUnscoped(() => prisma.farm.deleteMany({ where: { id: { in: [A, B] } } }));
  await prisma.$disconnect();
});

test("learns the pen from its own thermometer, uses it for this hour, and raises the level for a crowded pen", async () => {
  const f = await runAsFarm(A, () => heatForecast({ now }));
  assert.equal(f.ok, true);
  assert.equal(f.pens.length, 1, "only farm A's pen");
  const pen = f.pens[0];
  assert.equal(pen.id, penA);
  assert.equal(pen.learned.allDay.dC, 2, "learned from farm A's readings only (farm B's pen runs 6 °C hotter)");
  assert.equal(pen.learned.allDay.dRh, -5);
  assert.equal(pen.hours[0].basis, "SENSOR");
  assert.equal(pen.hours[0].houseC, 31.4);
  const later = pen.hours.slice(1);
  assert.ok(later.every((h) => h.basis === "LEARNED"));
  assert.ok(later.every((h) => h.houseC === h.outsideC + 2));
  assert.equal(pen.factors.densityKgM2, 20);
  assert.equal(pen.factors.raise, 1);
  assert.equal(pen.flocks[0].live, 1000);
  assert.ok(pen.windows.length >= 1, "the 36 °C afternoons are heat windows");
  assert.ok(pen.windows.every((w) => w.level === "EMERGENCY" || w.level === "DANGER"));
  assert.equal(pen.level, "EMERGENCY");
});

test("the briefing gives only heat items, and a farm with no weather gets a plain reason", async () => {
  const items = await runAsFarm(A, () => heatBriefing(now));
  assert.ok(items.every((i) => i.id.startsWith(`heat-${penA}-`)));
  const C = "heatC-" + randomUUID().slice(0, 6);
  await runUnscoped(() => prisma.farm.create({ data: { id: C, name: "No weather" } }));
  try {
    const f = await runAsFarm(C, () => heatForecast({ now }));
    assert.equal(f.ok, false);
    assert.match(f.reason, /No weather forecast yet/);
  } finally {
    await runUnscoped(() => prisma.farm.delete({ where: { id: C } }));
  }
});
