-- Record integrity (AgriData milestone 1a): where each record came from (provenance), and cancelled records kept
-- whole in "VoidedRecord" instead of being deleted.
-- Additive only. Use only with the approved database baseline and a verified backup.
-- If the farm row-security policies are active, run farm-rls.sql (or farm-tenant-access.sql) again afterwards so
-- "VoidedRecord" gets the farm boundary policy and grants.
-- Rollback (loses the cancelled-record history): DROP TABLE public."VoidedRecord"; then drop the four "provenance" columns.
BEGIN;
ALTER TABLE public."MortalityEvent" ADD COLUMN IF NOT EXISTS "provenance" text NOT NULL DEFAULT 'SELF_REPORTED';
ALTER TABLE public."FeedPurchase"   ADD COLUMN IF NOT EXISTS "provenance" text NOT NULL DEFAULT 'SELF_REPORTED';
ALTER TABLE public."FeedUsage"      ADD COLUMN IF NOT EXISTS "provenance" text NOT NULL DEFAULT 'SELF_REPORTED';
ALTER TABLE public."SlaughterEvent" ADD COLUMN IF NOT EXISTS "provenance" text NOT NULL DEFAULT 'SELF_REPORTED';

CREATE TABLE IF NOT EXISTS public."VoidedRecord" (
  "id" text NOT NULL,
  "farmId" text NOT NULL,
  "entity" text NOT NULL,
  "entityId" text NOT NULL,
  "batchId" text,
  "snapshot" jsonb NOT NULL,
  "reason" text NOT NULL,
  "voidedByUserId" text,
  "voidedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VoidedRecord_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "VoidedRecord_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES public."Farm"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "VoidedRecord_farmId_entity_entityId_key" ON public."VoidedRecord"("farmId", "entity", "entityId");
CREATE INDEX IF NOT EXISTS "VoidedRecord_farmId_voidedAt_idx" ON public."VoidedRecord"("farmId", "voidedAt");
COMMIT;
