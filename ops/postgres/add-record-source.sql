-- Who saved a record and how (inventory fix 3, owner-approved 9 December 2026). Adds "createdByUserId" and "channel" to
-- the 16 core record tables listed in docs/data-foundation/DATA_INVENTORY.md section 6. New rows get the signed-in
-- person and the channel (WEB, OFFLINE, DAILY_CHECK, QUICK_LOG, OPERATOR_WHATSAPP, ORIYA, DEVICE, IMPORT, SYSTEM) from
-- lib/prisma.ts.
-- Additive only: two nullable columns per table, no default, nothing dropped or rewritten. Existing rows keep NULL ("not
-- recorded"), except where the channel is certain from what the row already holds:
--   ids made by the offline queue ("offline-..." anywhere in the id)         -> OFFLINE
--   losses and feed the daily check saved ("daily-died:", "daily-culled:", "daily-feed:") -> DAILY_CHECK
--   Oriya's alerts (HealthObservation.category "ORIYA:...")                  -> ORIYA
--   Operator Mode / WhatsApp orders (Sale.source "AURA_WHATSAPP")             -> OPERATOR_WHATSAPP
-- No person is filled in for old rows: nothing records who saved them, and a guess would be worse than "not recorded".
-- Use only with the approved database baseline and a verified backup. Safe to run twice (each update only fills NULLs).
-- Row security is unchanged (no new tables). Rollback, per table: ALTER TABLE public."<Table>" DROP COLUMN "createdByUserId", DROP COLUMN "channel";
BEGIN;
ALTER TABLE public."MortalityEvent" ADD COLUMN IF NOT EXISTS "createdByUserId" text, ADD COLUMN IF NOT EXISTS "channel" text;
ALTER TABLE public."DailyFlockCheck" ADD COLUMN IF NOT EXISTS "createdByUserId" text, ADD COLUMN IF NOT EXISTS "channel" text;
ALTER TABLE public."EggCollection" ADD COLUMN IF NOT EXISTS "createdByUserId" text, ADD COLUMN IF NOT EXISTS "channel" text;
ALTER TABLE public."WeightRecord" ADD COLUMN IF NOT EXISTS "createdByUserId" text, ADD COLUMN IF NOT EXISTS "channel" text;
ALTER TABLE public."FeedUsage" ADD COLUMN IF NOT EXISTS "createdByUserId" text, ADD COLUMN IF NOT EXISTS "channel" text;
ALTER TABLE public."FeedPurchase" ADD COLUMN IF NOT EXISTS "createdByUserId" text, ADD COLUMN IF NOT EXISTS "channel" text;
ALTER TABLE public."SlaughterEvent" ADD COLUMN IF NOT EXISTS "createdByUserId" text, ADD COLUMN IF NOT EXISTS "channel" text;
ALTER TABLE public."HealthObservation" ADD COLUMN IF NOT EXISTS "createdByUserId" text, ADD COLUMN IF NOT EXISTS "channel" text;
ALTER TABLE public."LayerStageEvent" ADD COLUMN IF NOT EXISTS "createdByUserId" text, ADD COLUMN IF NOT EXISTS "channel" text;
ALTER TABLE public."BirdCount" ADD COLUMN IF NOT EXISTS "createdByUserId" text, ADD COLUMN IF NOT EXISTS "channel" text;
ALTER TABLE public."ProcessingOutput" ADD COLUMN IF NOT EXISTS "createdByUserId" text, ADD COLUMN IF NOT EXISTS "channel" text;
ALTER TABLE public."HouseholdConsumption" ADD COLUMN IF NOT EXISTS "createdByUserId" text, ADD COLUMN IF NOT EXISTS "channel" text;
ALTER TABLE public."Expense" ADD COLUMN IF NOT EXISTS "createdByUserId" text, ADD COLUMN IF NOT EXISTS "channel" text;
ALTER TABLE public."Sale" ADD COLUMN IF NOT EXISTS "createdByUserId" text, ADD COLUMN IF NOT EXISTS "channel" text;
ALTER TABLE public."TransportEvent" ADD COLUMN IF NOT EXISTS "createdByUserId" text, ADD COLUMN IF NOT EXISTS "channel" text;
ALTER TABLE public."StorageTemperatureLog" ADD COLUMN IF NOT EXISTS "createdByUserId" text, ADD COLUMN IF NOT EXISTS "channel" text;

UPDATE public."MortalityEvent" SET "channel" = 'DAILY_CHECK' WHERE "channel" IS NULL AND ("id" LIKE 'daily-died:%' OR "id" LIKE 'daily-culled:%') AND "id" NOT LIKE '%offline-%';
UPDATE public."FeedUsage" SET "channel" = 'DAILY_CHECK' WHERE "channel" IS NULL AND "id" LIKE 'daily-feed:%' AND "id" NOT LIKE '%offline-%';
UPDATE public."HealthObservation" SET "channel" = 'ORIYA' WHERE "channel" IS NULL AND "category" LIKE 'ORIYA:%';
UPDATE public."Sale" SET "channel" = 'OPERATOR_WHATSAPP' WHERE "channel" IS NULL AND "source" = 'AURA_WHATSAPP';
UPDATE public."MortalityEvent" SET "channel" = 'OFFLINE' WHERE "channel" IS NULL AND "id" LIKE '%offline-%';
UPDATE public."DailyFlockCheck" SET "channel" = 'OFFLINE' WHERE "channel" IS NULL AND "id" LIKE '%offline-%';
UPDATE public."EggCollection" SET "channel" = 'OFFLINE' WHERE "channel" IS NULL AND "id" LIKE '%offline-%';
UPDATE public."WeightRecord" SET "channel" = 'OFFLINE' WHERE "channel" IS NULL AND "id" LIKE '%offline-%';
UPDATE public."FeedUsage" SET "channel" = 'OFFLINE' WHERE "channel" IS NULL AND "id" LIKE '%offline-%';
UPDATE public."FeedPurchase" SET "channel" = 'OFFLINE' WHERE "channel" IS NULL AND "id" LIKE '%offline-%';
UPDATE public."SlaughterEvent" SET "channel" = 'OFFLINE' WHERE "channel" IS NULL AND "id" LIKE '%offline-%';
UPDATE public."HealthObservation" SET "channel" = 'OFFLINE' WHERE "channel" IS NULL AND "id" LIKE '%offline-%';
UPDATE public."LayerStageEvent" SET "channel" = 'OFFLINE' WHERE "channel" IS NULL AND "id" LIKE '%offline-%';
UPDATE public."BirdCount" SET "channel" = 'OFFLINE' WHERE "channel" IS NULL AND "id" LIKE '%offline-%';
UPDATE public."ProcessingOutput" SET "channel" = 'OFFLINE' WHERE "channel" IS NULL AND "id" LIKE '%offline-%';
UPDATE public."HouseholdConsumption" SET "channel" = 'OFFLINE' WHERE "channel" IS NULL AND "id" LIKE '%offline-%';
UPDATE public."Expense" SET "channel" = 'OFFLINE' WHERE "channel" IS NULL AND "id" LIKE '%offline-%';
UPDATE public."Sale" SET "channel" = 'OFFLINE' WHERE "channel" IS NULL AND "id" LIKE '%offline-%';
UPDATE public."TransportEvent" SET "channel" = 'OFFLINE' WHERE "channel" IS NULL AND "id" LIKE '%offline-%';
UPDATE public."StorageTemperatureLog" SET "channel" = 'OFFLINE' WHERE "channel" IS NULL AND "id" LIKE '%offline-%';
COMMIT;
