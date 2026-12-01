// Execute only with an isolated synthetic PostgreSQL database; no live configuration.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
const url = new URL(process.env.DATABASE_URL || "http://invalid");
if (url.hostname !== "127.0.0.1" || !url.pathname.startsWith("/farm_link_fixture")) throw Error("ISOLATED_DATABASE_REQUIRED");
async function main() {
const {prisma} = await import("../lib/prisma");
const {runUnscoped, runAsFarm, DEFAULT_FARM_ID} = await import("../lib/farm-scope");
const {resolveFarm, provisionFarm, verifiedFarmBinding} = await import("../lib/oriya-farm-binding");
const {farmLinkConfig, saveFarmLink} = await import("../lib/oriya-farm-link");
const {farmOwnershipProof, farmLinkId, readIdentity} = await import("../lib/oriya-account.mjs");
const {POST: resolveRoute} = await import("../app/api/integrations/oriya/resolve/route");
const {POST: provisionRoute} = await import("../app/api/integrations/oriya/provision/route");
const {signOriyaBody} = await import("../lib/oriya-link.mjs");
const A = "11111111-2222-4333-8444-555555555555", B = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc", D = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const ask = (businessId: string, keyId = process.env.ORIYA_LINK_KEY_ID!, secret = process.env.ORIYA_LINK_SECRET!) => {
  const requestId = "bind-fixture-12345", keyHash = createHash("sha256").update(keyId).digest("hex");
  return {businessId, requestId, proof: {keyHash, mac: farmOwnershipProof(secret, businessId, requestId, keyHash)}};
};
let checks = 0;
async function check(name: string, work: () => unknown) {await work(); checks++; console.log("PASS " + name);}
try {
  await runUnscoped(async () => {
    await prisma.farm.create({data: {id: DEFAULT_FARM_ID, name: "Existing Hill Farm"}});
    await prisma.setting.create({data: {farmId: DEFAULT_FARM_ID, key: "fixture-record", value: "preserve-me"}});
  });
  await check("unsigned requests cannot mutate bindings", async () => {
    assert.equal((await resolveRoute(new Request("https://example.invalid/resolve", {method: "POST", body: JSON.stringify(ask(A))}))).status, 401);
    assert.equal(await verifiedFarmBinding(A), null);
  });
  await check("stale platform signatures are rejected before mutation", async () => {
    const body = JSON.stringify(ask(A)), timestamp = Math.floor(Date.now()/1000) - 301;
    const response = await resolveRoute(new Request("https://example.invalid/resolve", {method: "POST", body, headers: {"x-oriya-timestamp": String(timestamp), "x-oriya-signature": signOriyaBody(process.env.ORIYA_PLATFORM_SECRET!, timestamp, body)}}));
    assert.equal(response.status, 401); assert.equal(await verifiedFarmBinding(A), null);
  });
  await check("wrong farm secret cannot adopt", async () => {
    await assert.rejects(resolveFarm(ask(A, undefined, "x".repeat(43))), /EXISTING_LINK_NOT_FOUND/);
  });
  await check("two businesses racing to claim one farm have one winner", async () => {
    const outcomes = await Promise.allSettled([resolveFarm(ask(A)), resolveFarm(ask(B))]);
    assert.equal(outcomes.filter(r => r.status === "fulfilled").length, 1);
  });
  const owner = (await verifiedFarmBinding(A)) ? A : B;
  await check("idempotent adoption preserves farm id, name, saved record and working keys", async () => {
    const before = await runAsFarm(DEFAULT_FARM_ID, () => farmLinkConfig());
    const binding = await resolveFarm(ask(owner));
    assert.deepEqual(await resolveFarm(ask(owner)), binding);
    assert.equal(binding?.farmId, DEFAULT_FARM_ID); assert.equal(binding?.farmLinkId, farmLinkId(owner));
    assert.deepEqual(await runAsFarm(DEFAULT_FARM_ID, () => farmLinkConfig()), before);
    await runAsFarm(DEFAULT_FARM_ID, async () => {
      assert.equal((await prisma.farm.findUnique({where: {id: DEFAULT_FARM_ID}}))?.name, "Existing Hill Farm");
      assert.equal((await prisma.setting.findUnique({where: {farmId_key: {farmId: DEFAULT_FARM_ID, key: "fixture-record"}}}))?.value, "preserve-me");
    });
  });
  await check("signed endpoint returns verified association", async () => {
    const body = JSON.stringify(ask(owner)), timestamp = Math.floor(Date.now()/1000);
    const response = await resolveRoute(new Request("https://example.invalid/resolve", {method: "POST", headers: {"x-oriya-timestamp": String(timestamp), "x-oriya-signature": signOriyaBody(process.env.ORIYA_PLATFORM_SECRET!, timestamp, body)}, body}));
    assert.equal(response.status, 200); assert.equal((await response.json()).farmId, DEFAULT_FARM_ID);
  });
  await check("SSO requires exact stored farm binding", async () => {
    const identity = {oriyaUserId: C, name: "Member", role: "VIEWER", businessId: owner, businessName: "Hill", farmId: DEFAULT_FARM_ID};
    assert.equal(readIdentity(identity), null); assert.ok(readIdentity(identity, await verifiedFarmBinding(owner)));
    assert.equal(readIdentity({...identity, farmId: farmLinkId(owner)}, await verifiedFarmBinding(owner)), null);
  });
  const link = {keyId: "cop_" + "q".repeat(24), secret: "z".repeat(43)};
  await check("concurrent new setup retries create once without key rotation", async () => {
    const results = await Promise.all([provisionFarm({businessId: C, farmName: "New Hill", link}), provisionFarm({businessId: C, farmName: "Retry name", link})]);
    assert.deepEqual(results[0], results[1]);
    await provisionFarm({businessId: C, farmName: "Changed retry", link: {...link, secret: "v".repeat(43)}});
    assert.equal((await runAsFarm(results[0].farmId, () => farmLinkConfig()))?.secret, link.secret);
    assert.equal(await runUnscoped(() => prisma.farm.count()), 2);
  });
  await check("lost new-setup response recovers with existing proof", async () => {
    assert.equal((await resolveFarm(ask(C, link.keyId, link.secret)))?.farmId, "oriya-" + C);
  });
  await check("duplicate credential candidates fail closed", async () => {
    await runAsFarm("duplicate-fixture", async () => {
      await prisma.farm.create({data: {id: "duplicate-fixture", name: "Other Hill"}});
      await saveFarmLink({keyId: process.env.ORIYA_LINK_KEY_ID!, secret: process.env.ORIYA_LINK_SECRET!});
    });
    await assert.rejects(resolveFarm(ask(D)), /AMBIGUOUS_LINK/);
  });
  await check("database uniqueness rejects a second association for the same business", async () => {
    await assert.rejects(runUnscoped(() => prisma.setting.create({data: {farmId: "duplicate-fixture", key: "ORIYA_BUSINESS_ID", value: owner}})));
  });
  await check("ordinary scoped queries cannot read another farm", async () => {
    await runAsFarm(DEFAULT_FARM_ID, async () => {
      assert.equal(await prisma.farm.findUnique({where: {id: "oriya-" + C}}), null);
      assert.equal(await prisma.setting.findUnique({where: {farmId_key: {farmId: "oriya-" + C, key: "ORIYA_LINK"}}}), null);
    });
  });
  await check("legacy provisioning protocol cannot create a duplicate", async () => {
    const body = JSON.stringify({type: "PROVISION_FARM", requestId: "prov-fixture-1234", businessId: D, farmName: "No duplicate", link}), timestamp = Math.floor(Date.now()/1000);
    assert.equal((await provisionRoute(new Request("https://example.invalid/provision", {method: "POST", body, headers: {"x-oriya-timestamp": String(timestamp), "x-oriya-signature": signOriyaBody(process.env.ORIYA_PLATFORM_SECRET!, timestamp, body)}}))).status, 400);
    assert.equal(await verifiedFarmBinding(D), null);
  });
  console.log(JSON.stringify({passed: true, checks, scope: "isolated synthetic PostgreSQL only"}));
} finally {await prisma.$disconnect();}

}
main().catch(error => {console.error(error); process.exitCode = 1;});
