// Inventory fix 2: retry keys are required on every route that records a farm event.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canonical, payloadHash, submissionKeyFrom, SUBMISSION_KEY } from "../lib/submission-rules.mjs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("a retry key is 8 to 80 letters, digits, '-', '_' or ':'", () => {
  assert.equal(submissionKeyFrom({ submissionId: crypto.randomUUID() }) !== null, true);
  assert.equal(submissionKeyFrom({ submissionId: "oriya:abc123:2958" }), "oriya:abc123:2958");
  for (const bad of [undefined, "", "short", "has space in it", "x".repeat(81), 12345678, "<script>xx"]) assert.equal(submissionKeyFrom({ submissionId: bad }), null, String(bad));
  assert.equal(submissionKeyFrom(null), null);
  assert.ok(SUBMISSION_KEY.test("expense-" + crypto.randomUUID()));
});

test("the same details in any order give the same fingerprint; the key itself is left out", () => {
  assert.equal(canonical({ b: 1, a: [2, { d: null, c: "x" }] }), canonical({ a: [2, { c: "x", d: null }], b: 1 }));
  assert.equal(payloadHash({ a: 1, b: 2, submissionId: "k1" }), payloadHash({ b: 2, a: 1, submissionId: "k2" }));
  assert.notEqual(payloadHash({ a: 1 }), payloadHash({ a: 2 }));
  assert.equal(payloadHash({ a: 1, gone: undefined }), payloadHash({ a: 1 }));
});

test("every route that records a farm event refuses a save without a retry key", () => {
  const withReceipts = ["health/observations", "health/cases", "layer-stage", "egg-packs", "processing", "household", "manure", "transport", "transport-events", "storage-temperature", "feed-stock", "flock-lineage"];
  for (const r of withReceipts) {
    const src = read(`app/api/${r}/route.ts`);
    assert.match(src, /requireSubmissionKey\(/, `${r} requires a key`);
    assert.match(src, /earlierSubmission\(/, `${r} answers a resend with the first record`);
    assert.match(src, /createOnce\(|claimSubmission\(|\{ key: submission\.key/, `${r} claims the key in the saving transaction`);
    assert.match(src, /submissionErrorResponse\(/, `${r} answers a repeated or reused key`);
  }
  for (const r of ["mortality", "feed-usage", "feed", "water-readings", "slaughter", "bird-movements", "expenses", "daily-flock-check"]) {
    assert.match(read(`app/api/${r}/route.ts`), /SUBMISSION_KEY_REQUIRED/, `${r} requires a key`);
  }
  const ledger = read("lib/ledger-gaps.ts");
  assert.match(ledger, /claimSubmission\(tx, submission\.key, "FlockLineage"/);
  assert.match(ledger, /claimSubmission\(tx, submission\.key, "FeedStockCount"/);
  assert.match(read("lib/oriya.ts"), /createOnce\(key, "HealthObservation"/, "Oriya alerts are kept once");
});

test("the screens send a retry key with every event they save", () => {
  for (const [file, path] of [["app/batches/page.tsx", "/api/mortality"], ["app/health/page.tsx", "/api/health/cases"], ["app/inventory/page.tsx", "/api/storage-temperature"], ["app/layers/packing/page.tsx", "/api/egg-packs"], ["app/layers/page.tsx", "/api/layer-stage"], ["components/manure-panel.tsx", "/api/manure"], ["components/processing-pack.tsx", "/api/processing"], ["components/slaughter-form.tsx", "/api/slaughter"]]) {
    assert.ok(read(file).includes(`postEvent("${path}"`), `${file} posts ${path} with a key`);
  }
  assert.match(read("app/finances/page.tsx"), /await postEvent\(url, body\)/);
  assert.match(read("app/operations/page.tsx"), /await postEvent\(path,data as object\)/);
  assert.match(read("app/movements/page.tsx"), /method === "POST" && body \? await postEvent\(/);
  const helper = read("lib/submission-key.ts");
  assert.match(helper, /if \(response\.ok\) forgetSubmissionKey\(path, body\)/, "a new key after a successful save");
  assert.doesNotMatch(helper, /node:crypto/, "the screen helper runs in the browser");
});

test("SubmissionReceipt is farm-scoped everywhere the farm boundary is listed", () => {
  assert.match(read("prisma/schema.prisma"), /model SubmissionReceipt \{[\s\S]*@@unique\(\[farmId, key\]\)/);
  assert.match(read("lib/farm-scope.ts"), /"SubmissionReceipt"/);
  assert.match(read("ops/postgres/farm-rls.sql"), /\('SubmissionReceipt', 'farmId', NULL\)/);
  assert.match(read("ops/release/switch-release.sh"), /add-submission-receipts\.sql/);
});
