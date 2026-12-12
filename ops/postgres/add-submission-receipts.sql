-- Submission receipts (inventory fix 2, owner-approved 9 December 2026): the retry key sent with each save that creates a
-- farm event, unique per farm, so a resend (a dropped connection, a WhatsApp or Operator Mode resend) returns the first
-- record instead of making a second one.
-- Additive only: one new table. Nothing existing is changed. Use only with the approved database baseline and a verified
-- backup. Safe to run twice. If the farm row-security policies are active, run farm-rls.sql (or farm-tenant-access.sql)
-- again afterwards so "SubmissionReceipt" gets the farm boundary (switch-release.sh does this when FARM_RLS_DATABASE_URL is set).
-- Rollback: DROP TABLE public."SubmissionReceipt"; (resends would again be able to make second records).
BEGIN;
CREATE TABLE IF NOT EXISTS public."SubmissionReceipt" (
  "id" text NOT NULL,
  "farmId" text NOT NULL,
  "key" text NOT NULL,
  "entity" text NOT NULL,
  "entityId" text NOT NULL,
  "payloadHash" text NOT NULL,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SubmissionReceipt_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SubmissionReceipt_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES public."Farm"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "SubmissionReceipt_farmId_key_key" ON public."SubmissionReceipt"("farmId", "key");
CREATE INDEX IF NOT EXISTS "SubmissionReceipt_farmId_entity_entityId_idx" ON public."SubmissionReceipt"("farmId", "entity", "entityId");
COMMIT;
