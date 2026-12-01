// AgriData 1c against a real database: the legal gate, consent history, farm isolation, the publishing preview, the
// data-quality view and the census summary. Run in normal and restricted (FARM_RLS_DATABASE_URL) modes.
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/data-sharing.db.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const databaseUrl = new URL(process.env.DATABASE_URL ?? "postgresql://localhost");
if (!/^\/[A-Za-z0-9_]+_test$/.test(databaseUrl.pathname)) {
  console.error("Refusing: DATABASE_URL must name a disposable database ending in _test.");
  process.exit(2);
}
process.env.AUTH_SECRET ??= "t".repeat(40);
delete process.env.AGRIDATA_EXTERNAL_SHARING;

const { prisma } = await import("../lib/prisma.ts");
const { runAsFarm, runUnscoped } = await import("../lib/farm-scope.ts");
const sharing = await import("../lib/data-sharing.ts");
const { dataQuality, censusSummary } = await import("../lib/farm-data.ts");
const { SharingError } = sharing;

const run = randomUUID().slice(0, 6);
const A = "share-a-" + run, B = "share-b-" + run;
const users = {};
let partnerId, programmeId;

test.before(async () => {
  await runUnscoped(async () => { for (const id of [A, B]) await prisma.farm.create({ data: { id, name: "Share farm " + id } }); });
  for (const farm of [A, B]) users[farm] = (await runAsFarm(farm, () => prisma.user.create({ data: { name: "Owner", email: `${farm}@example.test`, role: "OWNER" } }))).id;
});
test.after(async () => {
  await runUnscoped(async () => {
    if (programmeId) { await prisma.partnerAccessLog.deleteMany({ where: { programmeId } }); await prisma.sharingConsent.deleteMany({ where: { programmeId } }); await prisma.sharingProgramme.deleteMany({ where: { id: programmeId } }); }
    if (partnerId) await prisma.partnerOrganisation.deleteMany({ where: { id: partnerId } });
    await prisma.farm.deleteMany({ where: { id: { in: [A, B] } } });
  });
  await prisma.$disconnect();
});
const isSharing = (pattern) => (e) => e instanceof SharingError && (!pattern || pattern.test(e.message));

test("a programme stays closed until the legal switch is on and the partner has a signed agreement", async () => {
  const partner = await sharing.createPartner({ name: "Test Ministry " + run, kind: "GOVERNMENT" });
  partnerId = partner.id;
  const programme = await sharing.createProgramme({ code: "TEST-" + run.toUpperCase(), name: "Test programme", partnerOrganisationId: partner.id, purpose: "Testing", datasets: ["FLOCK_POPULATION", "MORTALITY", "NOT_A_DATASET"], policyVersion: "v1", policyText: "Test policy", minFarms: 2, dominanceShare: 0.99, publicationDelayDays: 1 });
  programmeId = programme.id;
  assert.equal(programme.status, "DRAFT");
  assert.deepEqual(programme.datasets, ["FLOCK_POPULATION", "MORTALITY"]);
  assert.equal(programme.minFarms, 3, "rules never weaker than the floor");
  assert.equal(Number(programme.dominanceShare), 0.8);
  assert.equal(programme.publicationDelayDays, 30);
  await assert.rejects(() => sharing.setProgrammeStatus(programme.id, "ACTIVE"), isSharing(/legal review/));
  process.env.AGRIDATA_EXTERNAL_SHARING = "on";
  await assert.rejects(() => sharing.setProgrammeStatus(programme.id, "ACTIVE"), isSharing(/signed agreement/));
  await runUnscoped(() => prisma.partnerOrganisation.update({ where: { id: partner.id }, data: { status: "ACTIVE", agreementRef: "AGR-" + run } }));
  assert.equal((await sharing.setProgrammeStatus(programme.id, "ACTIVE")).status, "ACTIVE");
});

test("a farm grants chosen datasets; a change keeps the earlier decision; withdrawal closes it", async () => {
  await runAsFarm(A, async () => {
    const first = await sharing.grantConsent({ programmeId, datasets: ["FLOCK_POPULATION", "SALES_PRICES"] }, users[A]);
    assert.deepEqual(first.datasets, ["FLOCK_POPULATION"], "only datasets the programme asks for");
    await sharing.grantConsent({ programmeId, datasets: ["FLOCK_POPULATION", "MORTALITY"] }, users[A]);
    const view = await sharing.farmSharing();
    assert.equal(view.history.length, 2);
    assert.ok(view.history.find((h) => h.id === first.id).withdrawnAt, "the earlier decision is closed, not overwritten");
    assert.deepEqual(view.programmes.find((p) => p.id === programmeId).consent.datasets, ["FLOCK_POPULATION", "MORTALITY"]);
    await assert.rejects(() => sharing.grantConsent({ programmeId, datasets: ["SALES_PRICES"] }, users[A]), isSharing());
  });
});

test("one farm never sees another farm's consents", async () => {
  await runAsFarm(B, async () => {
    const view = await sharing.farmSharing();
    assert.equal(view.history.length, 0);
    assert.equal(view.programmes.find((p) => p.id === programmeId).consent, null);
    assert.equal(await prisma.sharingConsent.count(), 0);
  });
});

test("the preview hides figures from too few consenting farms, and the internal dry run is logged", async () => {
  const consented = await sharing.previewProgramme(programmeId, "CONSENTED", "test", new Date());
  assert.ok(consented.figures.length >= 2);
  assert.ok(consented.figures.every((f) => !f.published && f.label === "PARTICIPANTS"), "one consenting farm is never enough");
  assert.ok(consented.figures.every((f) => f.contributingFarms <= 1));
  const dry = await sharing.previewProgramme(programmeId, "ALL_FARMS_INTERNAL", "test", new Date());
  assert.equal(dry.scope, "ALL_FARMS_INTERNAL");
  assert.ok(dry.figures.every((f) => f.published ? f.value !== null : f.value === null));
  const logs = await runUnscoped(() => prisma.partnerAccessLog.findMany({ where: { programmeId, action: "PREVIEW" } }));
  assert.ok(logs.length >= 4);
});

test("withdrawing stops sharing, and closing the programme hides it from farms", async () => {
  await runAsFarm(A, async () => {
    assert.equal((await sharing.withdrawConsent(programmeId, users[A])).withdrawn, 1);
    assert.equal((await sharing.farmSharing()).programmes.find((p) => p.id === programmeId).consent, null);
  });
  await sharing.setProgrammeStatus(programmeId, "CLOSED");
  await runAsFarm(A, async () => assert.ok(!(await sharing.farmSharing()).programmes.some((p) => p.id === programmeId)));
  delete process.env.AGRIDATA_EXTERNAL_SHARING;
  await runAsFarm(A, () => assert.rejects(() => sharing.grantConsent({ programmeId, datasets: ["MORTALITY"] }, users[A]), isSharing(/not open/)));
});

test("data quality and the census summary come from the farm's own records only", async () => {
  await runAsFarm(A, async () => {
    const hatch = new Date(Date.now() - 30 * 86_400_000);
    await prisma.batch.create({ data: { name: "Census flock", startDate: new Date(Date.now() - 3 * 86_400_000), hatchDate: hatch, initialChicks: 120, chickCostMinor: 0, status: "ACTIVE", productionType: "BROILER", sex: "Mixed" } });
    const q = await dataQuality();
    assert.equal(q.flocks.active, 1);
    assert.ok(q.issues.some((i) => i.area === "DAILY_CHECK"), "missing daily checks are listed");
    assert.match(q.sharing.explanation, /Nothing from this farm is shared/);
    const c = await censusSummary();
    assert.equal(c.poultry.totalBirds, 120);
    assert.equal(c.poultry.rows[0].type, "Broilers");
    assert.equal(c.poultry.rows[0].band, "3 to 8 weeks");
    assert.equal(c.poultry.rows[0].sex, "Mixed");
    assert.ok(c.notRecorded.length > 0, "what Flockence does not hold is said, not guessed");
  });
  await runAsFarm(B, async () => assert.equal((await censusSummary()).poultry.totalBirds, 0));
});
