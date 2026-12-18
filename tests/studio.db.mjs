// AgriData Intelligence Studio against a real database: figures come only through the publishing rules; a programme
// counts only consenting farms; nothing farm-level leaves; real queries are logged and demo ones aren't; dashboards
// keep layouts, never data, per steward. Run in normal and restricted modes.
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/studio.db.mjs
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
const { studioQuery, studioAsk, saveDashboard, listDashboards, deleteDashboard } = await import("../lib/studio.ts");

const run = randomUUID().slice(0, 6);
const farms = Array.from({ length: 6 }, (_, i) => `std-${i}-${run}`);
// An old month, long past the publication delay, that no other test writes to.
const PERIOD = { from: "2023-03-01", to: "2023-03-31" };
const query = (over = {}) => ({ measure: "losses", period: PERIOD, grain: "month", groupBy: null, filters: {}, compare: null, ...over });
// Consents are dated yesterday: one stamped by the database in the same instant as a question can read as "not granted yet".
const GRANTED = new Date(Date.now() - 86_400_000);
let partnerId, programmeId, steward, other;

test.before(async () => {
  await runUnscoped(async () => { for (const id of farms) await prisma.farm.create({ data: { id, name: "Studio " + id } }); });
  for (const [i, farmId] of farms.entries()) {
    await runAsFarm(farmId, async () => {
      await prisma.setting.create({ data: { farmId, key: "FARM_PROFILE_V1", value: JSON.stringify({ country: "Barbados", parish: i < 5 ? "Saint Philip" : "Saint Lucy" }) } });
      const flock = await prisma.batch.create({ data: { name: "Studio flock", startDate: new Date("2023-02-01"), initialChicks: 1000, chickCostMinor: 0, status: "ACTIVE", productionType: "BROILER" } });
      for (let d = 1; d <= 31; d++) {
        await prisma.flockDayFact.create({ data: { farmId, batchId: flock.id, day: new Date(`2023-03-${String(d).padStart(2, "0")}T00:00:00Z`), liveBirds: 1000, deaths: 2, version: 1 } });
      }
    });
  }
  const [a, b] = await Promise.all([farms[0], farms[1]].map((farmId) => runAsFarm(farmId, () => prisma.user.create({ data: { farmId, name: "Steward", email: `studio-${farmId}@example.test`, role: "OWNER" } }))));
  steward = { id: a.id, farmId: a.farmId }; other = { id: b.id, farmId: b.farmId };
  await runUnscoped(async () => {
    const partner = await prisma.partnerOrganisation.create({ data: { name: "Studio test partner " + run, kind: "STATISTICS", status: "ACTIVE" } });
    partnerId = partner.id;
    const programme = await prisma.sharingProgramme.create({ data: { code: "STUDIO-" + run, name: "Studio programme", partnerOrganisationId: partner.id, purpose: "Test", datasets: ["MORTALITY"], policyVersion: "1", policyText: "Test", status: "ACTIVE" } });
    programmeId = programme.id;
  });
});

test.after(async () => {
  await runUnscoped(async () => {
    await prisma.partnerAccessLog.deleteMany({ where: { OR: [{ programmeId }, { actor: "studio-test-" + run }] } });
    await prisma.sharingConsent.deleteMany({ where: { programmeId } });
    await prisma.sharingProgramme.deleteMany({ where: { id: programmeId } });
    await prisma.partnerOrganisation.deleteMany({ where: { id: partnerId } });
    await prisma.farm.deleteMany({ where: { id: { in: farms } } });
  });
  await prisma.$disconnect();
});

test("all farms: the month passes the rules, and nothing farm-level comes back", async () => {
  const r = await studioQuery(query(), "INTERNAL", "studio-test-" + run);
  const point = r.current.series[0].points[0];
  assert.equal(point.published, true);
  assert.equal(point.value, 6 * 2 * 31);
  assert.equal(point.contributingFarms, 6);
  assert.equal(r.current.label, "PARTICIPANTS");
  const text = JSON.stringify(r);
  for (const id of farms) assert.equal(text.includes(id), false, "no farm id in a Studio answer");
});

test("by parish: the small parish is hidden, and so is the other part, because the total is shown", async () => {
  const r = await studioQuery(query({ groupBy: "parish", filters: { parish: ["Saint Philip", "Saint Lucy"] } }), "INTERNAL", "studio-test-" + run);
  const lucy = r.current.series.find((s) => s.group === "Saint Lucy").points[0];
  const philip = r.current.series.find((s) => s.group === "Saint Philip").points[0];
  assert.equal(lucy.reason, "TOO_FEW_FARMS");
  assert.equal(r.current.totals[0].published, true);
  assert.equal(philip.published, false, "otherwise Saint Lucy = total − Saint Philip");
  assert.equal(philip.reason, "COMPLEMENTARY");
});

test("a programme counts only farms whose consent covers the dataset, from protected months that never change", async () => {
  const consent = (farmId, datasets = ["MORTALITY"], grantedAt = GRANTED) => runUnscoped(() => prisma.sharingConsent.create({ data: { farmId, programmeId, datasets, policyVersion: "1", grantedByUserId: "test", grantedAt } }));
  for (const farmId of farms.slice(0, 4)) await consent(farmId);
  await consent(farms[4], ["FEED"]);
  const four = await studioQuery(query(), "PROGRAMME:" + programmeId, "studio-test-" + run);
  assert.equal(four.current.series[0].points[0].reason, "TOO_FEW_FARMS", "four farms agreed to MORTALITY; one only to FEED");
  assert.equal(four.programme.name, "Studio programme");
  assert.equal(four.current.protection, "frozen-months-1");
  const frozen = await runUnscoped(() => prisma.studioFrozenMonth.findMany({ where: { programmeId }, select: { month: true }, orderBy: { month: "asc" } }));
  assert.deepEqual(frozen.map((f) => f.month), ["2023-01", "2023-02", "2023-03"], "March is frozen with the months of its year before it");

  // A farm that agrees later doesn't change a frozen month, so comparing answers can't single it out.
  // An hour after its first consent: the newest one counts, so the two must never share a moment.
  await consent(farms[4], ["MORTALITY", "FEED"], new Date(GRANTED.getTime() + 3_600_000));
  const again = await studioQuery(query(), "PROGRAMME:" + programmeId, "studio-test-" + run);
  assert.equal(again.current.series[0].points[0].reason, "TOO_FEW_FARMS");

  // A new programme start (frozen months cleared) counts all five.
  await runUnscoped(() => prisma.studioFrozenMonth.deleteMany({ where: { programmeId } }));
  const five = await studioQuery(query(), "PROGRAMME:" + programmeId, "studio-test-" + run);
  assert.equal(five.current.series[0].points[0].value, 5 * 2 * 31);
  const feed = await studioQuery(query({ measure: "slaughtered" }), "PROGRAMME:" + programmeId, "studio-test-" + run);
  assert.equal(feed.current.coverage.farms, 0, "the programme doesn't ask for slaughter data");
  assert.equal(feed.current.series[0].points[0].reason, "NO_DATA");
});

test("frozen months hold no farm id, and a draft programme's preview keeps nothing", async () => {
  const rows = await runUnscoped(() => prisma.studioFrozenMonth.findMany({ where: { programmeId }, select: { body: true } }));
  assert.ok(rows.length);
  const text = JSON.stringify(rows);
  for (const id of farms) assert.equal(text.includes(id), false, "no farm id in a frozen month");
  const draft = await runUnscoped(() => prisma.sharingProgramme.create({ data: { code: "STUDIO-D-" + run, name: "Draft programme", partnerOrganisationId: partnerId, purpose: "Test", datasets: ["MORTALITY"], policyVersion: "1", policyText: "Test", status: "DRAFT" } }));
  try {
    for (const farmId of farms.slice(0, 5)) await runUnscoped(() => prisma.sharingConsent.create({ data: { farmId, programmeId: draft.id, datasets: ["MORTALITY"], policyVersion: "1", grantedByUserId: "test", grantedAt: GRANTED } }));
    const r = await studioQuery(query(), "PROGRAMME:" + draft.id, "studio-test-" + run);
    assert.equal(r.current.series[0].points[0].value, 5 * 2 * 31);
    assert.equal(await runUnscoped(() => prisma.studioFrozenMonth.count({ where: { programmeId: draft.id } })), 0);
  } finally {
    await runUnscoped(async () => { await prisma.partnerAccessLog.deleteMany({ where: { programmeId: draft.id } }); await prisma.sharingConsent.deleteMany({ where: { programmeId: draft.id } }); await prisma.sharingProgramme.delete({ where: { id: draft.id } }); });
  }
});

test("a comparison covers the same whole months before", async () => {
  const r = await studioQuery(query({ period: { from: "2023-03-01", to: "2023-03-30" }, compare: "previous_period" }), "PROGRAMME:" + programmeId, "studio-test-" + run);
  assert.deepEqual(r.comparison.period, { from: "2023-02-01", to: "2023-02-28" });
  assert.equal(r.comparison.buckets.length, r.current.buckets.length);
});

test("programme answers are by whole months: a day range is widened, so day edges can't be subtracted", async () => {
  const r = await studioQuery(query({ period: { from: "2023-03-01", to: "2023-03-30" } }), "PROGRAMME:" + programmeId, "studio-test-" + run);
  assert.deepEqual(r.current.period, { from: "2023-03-01", to: "2023-03-31" });
  const full = await studioQuery(query(), "PROGRAMME:" + programmeId, "studio-test-" + run);
  assert.deepEqual(r.current.series[0].points[0], full.current.series[0].points[0]);
});

test("real queries are logged with counts only; demo queries aren't, and are labelled", async () => {
  const before = await runUnscoped(() => prisma.partnerAccessLog.count({ where: { actor: "studio-test-" + run } }));
  const demo = await studioQuery(query(), "DEMO", "studio-test-" + run);
  assert.equal(demo.demo, true);
  assert.equal(await runUnscoped(() => prisma.partnerAccessLog.count({ where: { actor: "studio-test-" + run } })), before);
  await studioQuery(query(), "INTERNAL", "studio-test-" + run);
  const logs = await runUnscoped(() => prisma.partnerAccessLog.findMany({ where: { actor: "studio-test-" + run, action: "STUDIO_QUERY" }, orderBy: { at: "desc" }, take: 1 }));
  assert.equal(logs[0].programmeId, "STUDIO-INTERNAL");
  assert.equal(logs[0].dataset, "MORTALITY");
  assert.ok(logs[0].figures >= 1);
  assert.equal(logs[0].query.measure, "losses", "the checked question is logged, never the figures");
});

test("bad queries are refused before any data is read", async () => {
  assert.match((await studioQuery({ ...query(), measure: "DROP TABLE" }, "INTERNAL", "studio-test-" + run)).error, /approved measure/);
  assert.match((await studioQuery({ ...query(), groupBy: "farmId" }, "INTERNAL", "studio-test-" + run)).error, /breakdown/);
});

test("asking in words works without AI", async () => {
  delete process.env.STUDIO_AI;
  const a = await studioAsk("losses by parish last year");
  assert.equal(a.via, "rules");
  assert.equal(a.ok, true);
  assert.equal(a.query.groupBy, "parish");
});

test("dashboards keep layouts and queries, never data, and each steward sees only their own", async () => {
  // Dashboards take the Studio access (a steward here), and are kept per person in StudioDashboard.
  const as = (u) => ({ user: { ...u, name: "Steward " + u.id, email: u.id + "@example.test" }, kind: "STEWARD", role: "STEWARD", partner: null, scopes: "ALL" });
  const [steward_, other_] = [as(steward), as(other)];
  const saved = await saveDashboard(steward_, { name: "Brief", widgets: [{ id: "w1", kind: "chart", span: 8, title: "Losses", query: query(), figures: [1, 2, 3] }] });
  assert.ok(saved.dashboard.id);
  const mine = await listDashboards(steward_);
  assert.equal(mine.length, 1);
  assert.equal("figures" in mine[0].widgets[0], false);
  assert.equal((await listDashboards(other_)).length, 0);
  assert.match((await saveDashboard(steward_, { name: "Bad", widgets: [{ id: "w", kind: "script" }] })).error, /Unknown widget/);
  assert.equal((await deleteDashboard(steward_, saved.dashboard.id)).deleted, 1);
  assert.equal((await listDashboards(steward_)).length, 0);
});
