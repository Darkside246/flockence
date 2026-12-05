// AgriData 1d against a real database: the analysis area (FlockDayFact) is one row per flock-day, built from the
// ledgers; hourly weather and sensor readings never multiply a day's feed; figures say their level and what is
// missing; one farm never sees another farm's analysis. Run in normal and restricted modes.
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/analytics.db.mjs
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
process.env.FARM_UTC_OFFSET = "-04:00";

const { prisma } = await import("../lib/prisma.ts");
const { runAsFarm, runUnscoped } = await import("../lib/farm-scope.ts");
const { rebuildAnalysisArea, farmPerformance } = await import("../lib/analytics.ts");

const run = randomUUID().slice(0, 6);
const A = "anl-a-" + run, B = "anl-b-" + run;
const DAY = 86_400_000;
// The farm's calendar date (America/Barbados), as the routes use: a UTC date is "tomorrow" there after 8 pm.
const today = new Date(calendarDateInTimeZone(new Date()) + "T00:00:00Z");
const daysAgo = (n) => new Date(today.getTime() - n * DAY);

test.before(async () => { await runUnscoped(async () => { for (const id of [A, B]) await prisma.farm.create({ data: { id, name: "Analysis " + id } }); }); });
test.after(async () => { await runUnscoped(() => prisma.farm.deleteMany({ where: { id: { in: [A, B] } } })); await prisma.$disconnect(); });

test("the analysis area holds one row per flock-day, and hourly weather never multiplies the day's feed", async () => {
  await runAsFarm(A, async () => {
    const flock = await prisma.batch.create({ data: { name: "Analysis flock", startDate: daysAgo(9), hatchDate: daysAgo(12), initialChicks: 1000, chickCostMinor: 0, status: "ACTIVE", productionType: "BROILER" } });
    const hotDays = [8, 7, 6], coolDays = [5, 4, 3];
    for (const n of [...hotDays, ...coolDays]) {
      for (let h = 0; h < 24; h++) {
        await prisma.weatherSnapshot.create({ data: { provider: "TEST", observedAt: new Date(daysAgo(n).getTime() + (h + 4) * 3600_000), fetchedAt: new Date(), latitude: "13.1", longitude: "-59.6", tempC: hotDays.includes(n) ? (h === 14 ? "34" : "28") : "27", feelsLikeC: "30", humidityPercent: "75", windKph: "10", precipitationMm: "0", condition: "Test", heatRisk: "LOW", heatAdvice: "", forecastJson: "[]" } });
      }
      await prisma.mortalityEvent.create({ data: { batchId: flock.id, date: daysAgo(n), quantity: hotDays.includes(n) ? 4 : 1 } });
    }
    await prisma.feedUsage.create({ data: { batchId: flock.id, date: daysAgo(7), feedType: "Starter", quantityKg: "100", costMinor: 0 } });

    const built = await rebuildAnalysisArea(true);
    assert.equal(built.flocks, 1);
    const rows = await prisma.flockDayFact.findMany({ where: { batchId: flock.id }, orderBy: { day: "asc" } });
    assert.equal(rows.length, 10, "days 9 ago to today, one row each");
    assert.equal(new Set(rows.map((r) => r.day.toISOString())).size, rows.length);
    const feedDay = rows.find((r) => r.day.getTime() === daysAgo(7).getTime());
    assert.equal(Number(feedDay.feedIssuedKg), 100, "not 2,400");
    assert.equal(feedDay.outsideReadings, 24);
    assert.equal(feedDay.hotDay, true);
    assert.equal(rows.find((r) => r.day.getTime() === daysAgo(4).getTime()).hotDay, false);
    assert.equal(rows.find((r) => r.day.getTime() === daysAgo(1).getTime()).hotDay, null, "no reading that day: unknown, not cool");
    assert.equal(rows.find((r) => r.day.getTime() === daysAgo(2).getTime()).feedIssuedKg, null, "no feed recorded: missing, not zero");
    assert.equal(rows.at(-1).liveBirds, 1000 - 15);

    const again = await rebuildAnalysisArea(false);
    assert.equal(again.daysRebuilt, 0, "fresh rows are not rebuilt");
  });
});

test("performance figures carry their level and what is missing", async () => {
  await runAsFarm(A, async () => {
    const perf = await farmPerformance();
    const f = perf.flocks.find((x) => x.name === "Analysis flock");
    const by = Object.fromEntries(f.figures.map((g) => [g.metric, g]));
    assert.equal(by.live_birds.value, 985);
    assert.equal(by.live_birds.level, "CALCULATED");
    assert.equal(by.mortality_percent.value, 1.5);
    assert.equal(by.fcr.value, null);
    assert.ok(by.fcr.missing.length > 0, "says what FCR needs");
    assert.equal(by.hot_days.value, 3);
    assert.equal(by.losses_on_hot_days.level, "STATISTICAL");
    assert.ok(by.losses_on_hot_days.value > 4 && by.losses_on_hot_days.value < 4.1, "about 4 deaths per 1,000 birds on hot days");
    assert.match(by.losses_on_hot_days.note, /not proof of a cause/);
  });
});

test("another farm sees none of this farm's analysis", async () => {
  await runAsFarm(B, async () => {
    assert.equal(await prisma.flockDayFact.count(), 0);
    assert.deepEqual((await farmPerformance()).flocks, []);
  });
});
