// Studio official statistics and partner sign-in against a real database. Imports are all-or-nothing and keep their
// licence; removing an import removes its figures; a partner member reaches only its own organisation's active
// programmes. Run in normal and restricted modes.
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/official-partners.db.mjs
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
const official = await import("../lib/official-stats.ts");
const { allowedScope, logRefusedScope } = await import("../lib/studio.ts");

const run = randomUUID().slice(0, 6);
const farm = "offp-" + run;
const email = `partner-${run}@example.test`;
let partnerA, partnerB, programmeA, programmeB, userId;

const CSV = [
  "TIME_PERIOD,SERIES_CODE,SERIES_LABEL,MEASURE,UNIT,OBS_VALUE,REF_AREA,PARTNER_AREA,OBS_STATUS,NOTE",
  "2021-09,0207,Poultry meat (HS 0207),IMPORT_VALUE,BBD,1000.5,BB,USA,A,",
  "2021-09,0207,Poultry meat (HS 0207),IMPORT_VALUE,BBD,250,BB,JAM,A,",
  "2021-10,0207,Poultry meat (HS 0207),IMPORT_VALUE,BBD,900,BB,USA,P,provisional",
].join("\r\n");
const META = { source: "TEST", dataset: "TEST_" + run.toUpperCase(), title: "Test imports", licence: "Contains test information licensed for testing only." };

test.before(async () => {
  await runUnscoped(() => prisma.farm.create({ data: { id: farm, name: "Partner test " + run } }));
  userId = (await runAsFarm(farm, () => prisma.user.create({ data: { farmId: farm, name: "Partner Analyst", email, role: "OWNER" } }))).id;
  await runUnscoped(async () => {
    partnerA = (await prisma.partnerOrganisation.create({ data: { name: "Partner A " + run, kind: "GOVERNMENT", status: "ACTIVE" } })).id;
    partnerB = (await prisma.partnerOrganisation.create({ data: { name: "Partner B " + run, kind: "RESEARCH", status: "ACTIVE" } })).id;
    const prog = (partnerOrganisationId, code) => prisma.sharingProgramme.create({ data: { code: code + run, name: code, partnerOrganisationId, purpose: "Test", datasets: ["MORTALITY"], policyVersion: "1", policyText: "Test", status: "ACTIVE" } });
    programmeA = (await prog(partnerA, "PA-")).id;
    programmeB = (await prog(partnerB, "PB-")).id;
  });
});

test.after(async () => {
  await runUnscoped(async () => {
    await prisma.officialImport.deleteMany({ where: { dataset: META.dataset } });
    await prisma.sharingProgramme.deleteMany({ where: { id: { in: [programmeA, programmeB] } } });
    await prisma.partnerOrganisation.deleteMany({ where: { id: { in: [partnerA, partnerB] } } });
    await prisma.farm.deleteMany({ where: { id: farm } });
  });
  await prisma.$disconnect();
});

test("an import keeps every figure with its source and licence, and a series reads back with its provenance", async () => {
  const r = await official.importOfficial("tester", META, CSV, "imports.csv");
  assert.equal(r.import.rows, 3);
  assert.deepEqual(r.summary, { rows: 3, series: 1, from: "2021-09-01", to: "2021-10-01" });
  const list = await official.listOfficial();
  const s = list.series.find((x) => x.dataset === META.dataset);
  assert.equal(s.figures, 3);
  assert.equal(s.to, "2021-10-31");
  const series = await official.officialSeries({ dataset: META.dataset, seriesCode: "0207", measure: "IMPORT_VALUE" });
  assert.equal(series.observations.length, 3);
  assert.equal(series.observations[0].value, 1000.5);
  assert.equal(series.observations[2].obsStatus, "P");
  assert.match(series.provenance[0].licence, /licensed for testing/);
});

test("a file with one bad row imports nothing", async () => {
  const before = (await official.listOfficial()).series.filter((x) => x.dataset === META.dataset).reduce((n, x) => n + x.figures, 0);
  const bad = await official.importOfficial("tester", META, CSV + "\r\n2021-13,0207,Poultry,IMPORT_VALUE,BBD,1,BB,USA,A,", "bad.csv");
  assert.match(bad.error, /nothing was imported/);
  assert.equal(bad.problems[0].line, 5);
  const after = (await official.listOfficial()).series.filter((x) => x.dataset === META.dataset).reduce((n, x) => n + x.figures, 0);
  assert.equal(after, before);
  assert.match((await official.importOfficial("tester", { ...META, licence: "x" }, CSV, null)).error, /licence/);
});

test("removing an import removes its figures", async () => {
  const r = await official.importOfficial("tester", { ...META, title: "Second" }, CSV.replace(/2021-/g, "2020-"), null);
  assert.equal((await official.deleteOfficialImport(r.import.id)).deleted, 1);
  const left = await runUnscoped(() => prisma.officialObservation.count({ where: { importId: r.import.id } }));
  assert.equal(left, 0);
});

test("partner members: added by account email, once, and revoked", async () => {
  assert.match((await official.addPartnerMember("steward", { partnerOrganisationId: partnerA, email: "nobody-" + run + "@example.test" })).error, /No Flockence account/);
  const added = await official.addPartnerMember("steward", { partnerOrganisationId: partnerA, email: email.toUpperCase(), role: "VIEWER" });
  assert.equal(added.member.role, "VIEWER");
  assert.match((await official.addPartnerMember("steward", { partnerOrganisationId: partnerB, email })).error, /another partner/);
  const listed = (await official.listPartnerAccess()).find((p) => p.id === partnerA);
  assert.equal(listed.members[0].email, email);
  assert.equal((await official.revokePartnerMember("steward", added.member.id)).revoked, 1);
  assert.equal((await official.revokePartnerMember("steward", added.member.id)).revoked, 0, "already revoked");
  const row = await runUnscoped(() => prisma.partnerMember.findUnique({ where: { id: added.member.id } }));
  assert.ok(row.revokedAt, "revoking keeps the row for the record");
  assert.equal(row.userId, userId);
});

test("a partner's scope is limited to its own programmes and demo data; a steward's isn't", () => {
  const partner = { user: { id: userId, farmId: farm, name: "P", email }, kind: "PARTNER", role: "ANALYST", partner: { id: partnerA, name: "A" }, scopes: [`PROGRAMME:${programmeA}`, "DEMO"] };
  assert.equal(allowedScope(partner, `PROGRAMME:${programmeA}`), `PROGRAMME:${programmeA}`);
  assert.equal(allowedScope(partner, `PROGRAMME:${programmeB}`), "REFUSED", "another partner's programme is refused, not swapped");
  assert.equal(allowedScope(partner, "INTERNAL"), "REFUSED", "never the all-farms dry run");
  assert.equal(allowedScope(partner, undefined), `PROGRAMME:${programmeA}`, "none asked for: the partner's first scope");
  assert.equal(allowedScope(partner, "DEMO"), "DEMO");
  assert.equal(allowedScope({ ...partner, scopes: [] }, "INTERNAL"), "REFUSED");
  assert.equal(allowedScope({ ...partner, scopes: [] }, undefined), null);
  const steward = { ...partner, kind: "STEWARD", role: "STEWARD", partner: null, scopes: "ALL" };
  assert.equal(allowedScope(steward, "INTERNAL"), "INTERNAL");
});

test("a refused scope is recorded for stewards, naming what was asked for and by whom", async () => {
  await logRefusedScope(`PROGRAMME:${programmeB}`, "P (A)", partnerA);
  const rows = await runUnscoped(() => prisma.partnerAccessLog.findMany({ where: { programmeId: programmeB, action: "STUDIO_SCOPE_REFUSED" } }));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].partnerOrganisationId, partnerA);
  assert.equal(rows[0].figures, 0);
  await runUnscoped(() => prisma.partnerAccessLog.deleteMany({ where: { programmeId: programmeB } }));
});

