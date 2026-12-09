// Inventory fix 3: who saved each core record and how.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { entrySource, RECORD_CHANNELS } from "../lib/record-integrity-rules.mjs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const CORE = ["MortalityEvent", "DailyFlockCheck", "EggCollection", "WeightRecord", "FeedUsage", "FeedPurchase", "SlaughterEvent", "HealthObservation", "LayerStageEvent", "BirdCount", "ProcessingOutput", "HouseholdConsumption", "Expense", "Sale", "TransportEvent", "StorageTemperatureLog"];

test("a page can only say it is Quick log; anything else is an ordinary web entry", () => {
  assert.deepEqual(entrySource("quick-log-ai"), { channel: "QUICK_LOG", provenance: "AI_PROPOSED_CONFIRMED" });
  assert.deepEqual(entrySource("quick-log"), { channel: "QUICK_LOG", provenance: null });
  for (const claim of [null, undefined, "", "OPERATOR_WHATSAPP", "DEVICE", "IMPORT", "quick-log-AI "]) assert.deepEqual(entrySource(claim), { channel: "WEB", provenance: null }, String(claim));
  assert.deepEqual(RECORD_CHANNELS, ["WEB", "OFFLINE", "DAILY_CHECK", "QUICK_LOG", "OPERATOR_WHATSAPP", "ORIYA", "DEVICE", "IMPORT", "SYSTEM"]);
});

test("every core record table has createdByUserId and channel, in the schema, the SQL and the database layer", () => {
  const schema = read("prisma/schema.prisma"), sql = read("ops/postgres/add-record-source.sql"), scope = read("lib/farm-scope.ts");
  for (const m of CORE) {
    const body = schema.slice(schema.indexOf(`\nmodel ${m} {`), schema.indexOf("\n}", schema.indexOf(`\nmodel ${m} {`)));
    assert.match(body, /\n  createdByUserId String\?\n  channel String\?\n/, m);
    assert.ok(sql.includes(`ALTER TABLE public."${m}" ADD COLUMN IF NOT EXISTS "createdByUserId" text, ADD COLUMN IF NOT EXISTS "channel" text;`), m);
    assert.ok(scope.includes(`"${m}"`), m);
  }
  const statements = sql.split("\n").filter((line) => !line.startsWith("--")).join("\n");
  assert.doesNotMatch(statements, /DROP|DELETE|"createdByUserId" =/, "the SQL only adds columns and fills certain channels; it never guesses a person");
  assert.match(read("ops/release/switch-release.sh"), /add-record-source\.sql/);
});

test("the person and channel come from the signed-in session, offline sync, the daily check and the machine paths", () => {
  assert.match(read("lib/current-user.ts"), /setRequestSource\(scope, user\.id, source\.channel, source\.provenance\)/);
  assert.match(read("lib/prisma.ts"), /if \(row\.createdByUserId === undefined && source\.userId\) row\.createdByUserId = source\.userId;/);
  assert.match(read("lib/offline-event.ts"), /setRecordChannel\("OFFLINE"\)/);
  assert.match(read("app/api/daily-flock-check/route.ts"), /if \(!syncId\) setRecordChannel\("DAILY_CHECK"\)/);
  assert.match(read("lib/oriya.ts"), /channel: "ORIYA"/);
  assert.match(read("app/api/integrations/aura/orders/confirm/route.ts"), /channel: "OPERATOR_WHATSAPP"/);
  assert.match(read("lib/vision-inspection.ts"), /capture \? \{ channel: "DEVICE" \}/);
  assert.match(read("components/quick-log.tsx"), /e\.source === "ai" \? "quick-log-ai" : e\.source === "rules" \? "quick-log" : undefined/);
});
