import test from "node:test";
import assert from "node:assert/strict";
import {
  candidateDomains, checkDomain, checkName, decideStart, joinOutcome, maskEmail, normaliseEmail, txtHasToken,
  verifyRecordName, verifyRecordValue,
} from "../lib/partner-rules.mjs";

test("emails are lower-cased and must be plain addresses", () => {
  assert.equal(normaliseEmail("  Jane.Doe@Agriculture.GOV.bb "), "jane.doe@agriculture.gov.bb");
  for (const bad of ["", "jane", "jane@", "@gov.bb", "jane@gov", "jane doe@gov.bb", "jane@gov..bb", "a@b@c.bb", 42, null, "x".repeat(250) + "@a.bb"]) assert.equal(normaliseEmail(bad), null, String(bad));
});

test("domains: public mail providers and Flockence's own domains can never be registered", () => {
  assert.deepEqual(checkDomain(" @Agriculture.gov.bb. "), { domain: "agriculture.gov.bb" });
  for (const bad of ["gmail.com", "Outlook.com", "flockence.com", "partners.flockence.com", "oriya.si", "https://gov.bb/x", "gov", "10.0.0.1", "", null]) assert.ok(checkDomain(bad).error, String(bad));
});

test("an address can join through its own domain or a registered parent, never a bare top-level domain", () => {
  assert.deepEqual(candidateDomains("a@stats.moa.gov.bb"), ["stats.moa.gov.bb", "moa.gov.bb", "gov.bb"]);
  assert.deepEqual(candidateDomains("a@bank.bb"), ["bank.bb"]);
});

test("DNS verification needs the exact record, joined across TXT chunks", () => {
  const token = "A".repeat(43);
  assert.equal(verifyRecordName("moa.gov.bb"), "_flockence.moa.gov.bb");
  assert.equal(txtHasToken([["v=spf1 -all"], [verifyRecordValue(token)]], token), true);
  assert.equal(txtHasToken([[verifyRecordValue(token).slice(0, 20), verifyRecordValue(token).slice(20)]], token), true, "long records arrive in chunks");
  assert.equal(txtHasToken([[verifyRecordValue("B".repeat(43))]], token), false);
  assert.equal(txtHasToken([[verifyRecordValue(token) + "x"]], token), false);
  assert.equal(txtHasToken([], token), false);
  assert.equal(txtHasToken([[verifyRecordValue("")]], ""), false, "an empty token never matches");
});

test("who gets a link: active or invited accounts of active organisations, or verified domains; nobody else", () => {
  const active = { partnerStatus: "ACTIVE" };
  assert.equal(decideStart({ account: { status: "ACTIVE", ...active } }), "SIGN_IN");
  assert.equal(decideStart({ account: { status: "INVITED", ...active } }), "SIGN_IN");
  assert.equal(decideStart({ account: { status: "PENDING", ...active } }), "NONE", "waiting for approval");
  assert.equal(decideStart({ account: { status: "REVOKED", ...active } }), "NONE");
  assert.equal(decideStart({ account: { status: "ACTIVE", partnerStatus: "SUSPENDED" } }), "NONE");
  assert.equal(decideStart({ account: { status: "ACTIVE", partnerStatus: "DRAFT" } }), "NONE", "no agreement yet");
  assert.equal(decideStart({ domain: { verifiedAt: new Date(), partnerStatus: "ACTIVE" } }), "JOIN");
  assert.equal(decideStart({ domain: { verifiedAt: null, partnerStatus: "ACTIVE" } }), "NONE", "unverified domain");
  assert.equal(decideStart({ domain: { verifiedAt: new Date(), partnerStatus: "SUSPENDED" } }), "NONE");
  assert.equal(decideStart({ account: { status: "REVOKED", ...active }, domain: { verifiedAt: new Date(), partnerStatus: "ACTIVE" } }), "NONE", "a revoked person cannot rejoin through the domain");
  assert.equal(decideStart({}), "NONE");
});

test("joining gives view-only access, and waits for approval unless the domain says otherwise", () => {
  assert.deepEqual(joinOutcome("APPROVAL"), { status: "PENDING", role: "VIEWER" });
  assert.deepEqual(joinOutcome("AUTO"), { status: "ACTIVE", role: "VIEWER" });
  assert.deepEqual(joinOutcome("anything"), { status: "PENDING", role: "VIEWER" });
});

test("names and masked addresses", () => {
  assert.deepEqual(checkName("  Jane   Doe "), { name: "Jane Doe" });
  for (const bad of ["", "J", "<script>", "x".repeat(81), "a\u0000b"]) assert.ok(checkName(bad).error, bad);
  assert.equal(maskEmail("jane@moa.gov.bb"), "j•••@moa.gov.bb");
});
