// Partner accounts against a real database: invitations, verified-domain joining with approval, one-time links,
// sessions that end on revocation or suspension, no way from a partner session into farm routes, and shared dashboards
// that stay inside their organisation. Run in normal and restricted modes.
//   DATABASE_URL=... node --experimental-strip-types --import ./tests/support/register-alias.mjs --test tests/partner-onboarding.db.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";

const databaseUrl = new URL(process.env.DATABASE_URL ?? "postgresql://localhost");
if (!/^\/[A-Za-z0-9_]+_test$/.test(databaseUrl.pathname)) {
  console.error("Refusing: DATABASE_URL must name a disposable database ending in _test.");
  process.exit(2);
}
process.env.AUTH_SECRET ??= "t".repeat(40);
delete process.env.RESEND_API_KEY; // never send real email from a test

const { prisma } = await import("../lib/prisma.ts");
const { runUnscoped } = await import("../lib/farm-scope.ts");
const partners = await import("../lib/partner-accounts.ts");
const { currentUserOrResponse } = await import("../lib/current-user.ts");
const { listDashboards, saveDashboard } = await import("../lib/studio.ts");
const { verifyRecordValue } = await import("../lib/partner-rules.mjs");

const run = randomUUID().slice(0, 6);
const domainName = `moa-${run}.example.test`;
const invited = `invited-${run}@personal.example.test`;
const joiner = `staff-${run}@${domainName}`;
let orgA, orgB, programmeA;

const digest = (t) => createHash("sha256").update(t).digest("hex");
/** Emailed links are only ever in the email, so the test writes its own link row (as the server would). */
async function link(email, purpose, minutes = 15) {
  const token = randomBytes(32).toString("base64url");
  await runUnscoped(() => prisma.partnerLink.create({ data: { tokenHash: digest(token), email, purpose, expiresAt: new Date(Date.now() + minutes * 60_000) } }));
  return token;
}
const withCookie = (token) => new Request("http://localhost/api/studio/meta", { headers: { cookie: `${partners.PARTNER_COOKIE}=${token}` } });

test.before(async () => {
  await runUnscoped(async () => {
    orgA = (await prisma.partnerOrganisation.create({ data: { name: "Ministry " + run, kind: "GOVERNMENT", status: "ACTIVE" } })).id;
    orgB = (await prisma.partnerOrganisation.create({ data: { name: "Bank " + run, kind: "INDUSTRY", status: "ACTIVE" } })).id;
    programmeA = (await prisma.sharingProgramme.create({ data: { code: "PO-" + run, name: "Ministry programme", partnerOrganisationId: orgA, purpose: "Test", datasets: ["MORTALITY"], policyVersion: "1", policyText: "Test", status: "ACTIVE" } })).id;
  });
});

test.after(async () => {
  await runUnscoped(async () => {
    await prisma.studioDashboard.deleteMany({ where: { OR: [{ partnerOrganisationId: { in: [orgA, orgB] } }, { createdBy: { contains: run } }] } });
    await prisma.partnerAuthEvent.deleteMany({ where: { partnerOrganisationId: { in: [orgA, orgB] } } });
    await prisma.partnerLink.deleteMany({ where: { email: { contains: run } } });
    await prisma.sharingProgramme.deleteMany({ where: { id: programmeA } });
    await prisma.partnerOrganisation.deleteMany({ where: { id: { in: [orgA, orgB] } } });
  });
  await prisma.$disconnect();
});

let invitedSession, invitedId;

test("an invited person signs in with a one-time link, names themselves, and the link cannot be used again", async () => {
  const r = await partners.invitePartnerAccount("steward", { partnerOrganisationId: orgA, email: invited.toUpperCase(), role: "ANALYST" });
  assert.ok(r.account, JSON.stringify(r));
  assert.equal(r.emailed, false, "no email service in tests");
  assert.match((await partners.invitePartnerAccount("steward", { partnerOrganisationId: orgB, email: invited })).error, /another organisation/);

  const token = await link(invited, "SIGN_IN");
  const preview = await partners.previewPartnerLink(token);
  assert.equal(preview.purpose, "SIGN_IN");
  assert.equal(preview.needsName, true);
  assert.equal(preview.email.includes(invited.split("@")[0]), false, "the address is masked");
  assert.equal((await partners.completePartnerLink(token, "")).status, 400, "a name is needed the first time");
  const token2 = token; // a forgotten name does not use the link up
  const done = await partners.completePartnerLink(token2, "Ivy Invited " + run);
  assert.equal(done.signedIn, true);
  invitedSession = done.session.token;
  assert.equal((await partners.completePartnerLink(token2, "x")).status, 410, "single use");
  const me = await partners.partnerFromRequest(withCookie(invitedSession));
  assert.equal(me.status, "ACTIVE");
  assert.equal(me.role, "ANALYST");
  assert.deepEqual(me.partner.programmes.map((p) => p.id), [programmeA]);
  invitedId = me.id;
});

test("a partner session opens nothing outside the Studio: farm routes see no one signed in", async () => {
  const farm = await currentUserOrResponse(withCookie(invitedSession));
  assert.ok(farm.response, "no farm session");
  assert.equal(farm.response.status, 401);
  assert.equal(await partners.partnerFromRequest(withCookie("A".repeat(43))), null, "an unknown token is no one");
  assert.equal(await partners.partnerFromRequest(new Request("http://localhost/", { headers: { cookie: "chicken_op_session=abc" } })), null);
});

test("expired links are refused", async () => {
  const old = await link(invited, "SIGN_IN", -1);
  assert.equal(await partners.previewPartnerLink(old), null);
  assert.equal((await partners.completePartnerLink(old, "x")).status, 410);
});

test("a domain must be proven with DNS before anyone can join through it; public providers are refused", async () => {
  assert.match((await partners.addPartnerDomain("steward", { partnerOrganisationId: orgA, domain: "gmail.com" })).error, /public email provider/);
  const added = await partners.addPartnerDomain("steward", { partnerOrganisationId: orgA, domain: domainName });
  assert.ok(added.domain, JSON.stringify(added));
  assert.match((await partners.addPartnerDomain("steward", { partnerOrganisationId: orgB, domain: domainName })).error, /already registered/);

  assert.equal((await partners.startPartnerEmail(joiner)).sent, "NONE", "unverified domain: nothing sent");
  const wrong = await partners.verifyPartnerDomain("steward", added.domain.id, async () => [["flockence-domain-verification=not-it"]]);
  assert.equal(wrong.verified, false);
  const value = added.domain.recordValue;
  const right = await partners.verifyPartnerDomain("steward", added.domain.id, async (name) => { assert.equal(name, "_flockence." + domainName); return [["v=spf1 -all"], [value]]; });
  assert.equal(right.verified, true);
  assert.equal(value.startsWith(verifyRecordValue("")), true);
  assert.equal((await partners.startPartnerEmail(joiner)).sent, "JOIN");
  assert.equal((await partners.startPartnerEmail(`someone@other-${run}.example.test`)).sent, "NONE");
});

let joinerId;
test("joining through the domain waits for a steward's approval, then signs in as a viewer", async () => {
  const token = await link(joiner, "JOIN");
  const preview = await partners.previewPartnerLink(token);
  assert.equal(preview.purpose, "JOIN");
  assert.equal(preview.approval, true);
  const r = await partners.completePartnerLink(token, "Sam Staff " + run);
  assert.equal(r.pending, true);
  assert.equal((await partners.startPartnerEmail(joiner)).sent, "NONE", "no link while waiting");
  const account = await runUnscoped(() => prisma.partnerAccount.findUnique({ where: { email: joiner } }));
  assert.equal(account.status, "PENDING");
  assert.equal(account.role, "VIEWER");
  joinerId = account.id;
  assert.equal((await partners.decidePartnerAccount("steward", joinerId, { action: "APPROVE" })).done, "APPROVED");
  assert.equal((await partners.startPartnerEmail(joiner)).sent, "SIGN_IN");
  const signIn = await partners.completePartnerLink(await link(joiner, "SIGN_IN"), "");
  assert.equal(signIn.signedIn, true);
  const me = await partners.partnerFromRequest(withCookie(signIn.session.token));
  assert.equal(me.role, "VIEWER");
});

test("dashboards shared with an organisation are visible to its members only, and only the owner can change them", async () => {
  const access = (id, role, org, name) => ({ user: { id: "partner:" + id, farmId: "", name, email: name }, kind: "PARTNER", role, partner: { id: org, name: "x" }, scopes: ["DEMO"] });
  const ivy = access(invitedId, "ANALYST", orgA, "Ivy " + run), sam = access(joinerId, "VIEWER", orgA, "Sam " + run), outsider = access("nobody-" + run, "ANALYST", orgB, "Out " + run);
  const body = { name: "Ministry view " + run, widgets: [{ id: "w1", kind: "note", span: 4, title: "Note", text: "Hello" }] };
  assert.match((await saveDashboard(ivy, { ...body, shareWith: orgB })).error, /own organisation/);
  const saved = await saveDashboard(ivy, { ...body, shareWith: orgA });
  assert.ok(saved.dashboard?.id, JSON.stringify(saved));
  const forSam = await listDashboards(sam);
  const seen = forSam.find((d) => d.id === saved.dashboard.id);
  assert.ok(seen, "a colleague sees the shared dashboard");
  assert.equal(seen.mine, false);
  assert.equal(seen.sharedWith.id, orgA);
  assert.equal((await listDashboards(outsider)).some((d) => d.id === saved.dashboard.id), false, "another organisation does not");
  assert.match((await saveDashboard(outsider, { ...body, id: saved.dashboard.id })).error, /Only the person who made/);
  // Adding a widget without saying who it is shared with keeps the sharing.
  await saveDashboard(ivy, { ...body, id: saved.dashboard.id, widgets: [...body.widgets, { id: "w2", kind: "note", span: 4, title: "More", text: "x" }] });
  assert.ok((await listDashboards(sam)).some((d) => d.id === saved.dashboard.id && d.widgets.length === 2));
});

test("revoking ends the session at once; suspending the organisation ends everyone's", async () => {
  assert.equal((await partners.decidePartnerAccount("steward", invitedId, { action: "REVOKE" })).done, "REVOKED");
  assert.equal(await partners.partnerFromRequest(withCookie(invitedSession)), null);
  assert.equal((await partners.startPartnerEmail(invited)).sent, "NONE");
  const s = await partners.completePartnerLink(await link(joiner, "SIGN_IN"), "");
  assert.ok(await partners.partnerFromRequest(withCookie(s.session.token)));
  await runUnscoped(() => prisma.partnerOrganisation.update({ where: { id: orgA }, data: { status: "SUSPENDED" } }));
  assert.equal(await partners.partnerFromRequest(withCookie(s.session.token)), null);
  assert.equal((await partners.startPartnerEmail(joiner)).sent, "NONE");
  const events = await runUnscoped(() => prisma.partnerAuthEvent.findMany({ where: { partnerOrganisationId: orgA }, select: { action: true } }));
  for (const a of ["INVITED", "INVITE_ACCEPTED", "DOMAIN_ADDED", "DOMAIN_VERIFIED", "JOIN_REQUESTED", "APPROVED", "REVOKED"]) assert.ok(events.some((e) => e.action === a), a);
});
