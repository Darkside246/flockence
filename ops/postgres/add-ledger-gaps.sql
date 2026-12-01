-- AgriData 1b: close the poultry ledger gaps. Live-bird sales and household use, flock split/merge lineage, paired
-- farm-to-farm transfers of birds and feed, physical feed stock counts, and slaughter outcomes (dead on arrival,
-- rejected). Additive only. Use only with the approved database baseline and a verified backup.
-- Run add-record-integrity.sql first. If the farm row-security policies are active, run farm-rls.sql (or
-- farm-tenant-access.sql) again afterwards so the three new tables get the farm boundary policy and grants.
-- Rollback (loses lineage, transfers and stock counts): DROP TABLE public."FeedStockCount", public."FarmTransfer",
-- public."FlockLineage"; then drop the added columns listed below.
BEGIN;
ALTER TABLE public."BirdMovement"
  ADD COLUMN IF NOT EXISTS "voidedByUserId" text,
  ADD COLUMN IF NOT EXISTS "referenceType" text,
  ADD COLUMN IF NOT EXISTS "reference" text;
CREATE INDEX IF NOT EXISTS "BirdMovement_farmId_referenceType_reference_idx" ON public."BirdMovement"("farmId", "referenceType", "reference");
ALTER TABLE public."Batch" ADD COLUMN IF NOT EXISTS "derivedFromLineageId" text;
ALTER TABLE public."SlaughterEvent"
  ADD COLUMN IF NOT EXISTS "deadOnArrival" integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "rejected" integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "rejectionReason" text,
  ADD COLUMN IF NOT EXISTS "rejectedDisposition" text;
ALTER TABLE public."SaleItem" ADD COLUMN IF NOT EXISTS "liveBirds" boolean NOT NULL DEFAULT false;
ALTER TABLE public."HouseholdConsumption" ADD COLUMN IF NOT EXISTS "liveBirds" boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public."FlockLineage" (
  "id" text NOT NULL,
  "farmId" text NOT NULL,
  "kind" text NOT NULL,
  "date" timestamp(3) NOT NULL,
  "notes" text,
  "createdByUserId" text,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FlockLineage_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FlockLineage_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES public."Farm"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "FlockLineage_farmId_date_idx" ON public."FlockLineage"("farmId", "date");

CREATE TABLE IF NOT EXISTS public."FarmTransfer" (
  "id" text NOT NULL,
  "farmId" text NOT NULL,
  "reference" text NOT NULL,
  "kind" text NOT NULL,
  "role" text NOT NULL,
  "external" boolean NOT NULL DEFAULT false,
  "counterpartName" text,
  "batchId" text,
  "feedProductId" text,
  "feedType" text,
  "quantity" numeric(12,3) NOT NULL,
  "unit" text NOT NULL,
  "date" timestamp(3) NOT NULL,
  "status" text NOT NULL DEFAULT 'PENDING',
  "receivedQuantity" numeric(12,3),
  "receivedAt" timestamp(3),
  "discrepancyReason" text,
  "notes" text,
  "createdByUserId" text,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamp(3) NOT NULL,
  CONSTRAINT "FarmTransfer_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FarmTransfer_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES public."Farm"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "FarmTransfer_reference_role_key" ON public."FarmTransfer"("reference", "role");
CREATE INDEX IF NOT EXISTS "FarmTransfer_farmId_date_idx" ON public."FarmTransfer"("farmId", "date");

CREATE TABLE IF NOT EXISTS public."FeedStockCount" (
  "id" text NOT NULL,
  "farmId" text NOT NULL,
  "countedAt" timestamp(3) NOT NULL,
  "feedProductId" text,
  "feedType" text NOT NULL,
  "enteredQuantity" numeric(12,3) NOT NULL,
  "enteredUnit" text NOT NULL,
  "quantityKg" numeric(12,3) NOT NULL,
  "reason" text,
  "provenance" text NOT NULL DEFAULT 'SELF_REPORTED',
  "createdByUserId" text,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FeedStockCount_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FeedStockCount_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES public."Farm"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "FeedStockCount_farmId_countedAt_idx" ON public."FeedStockCount"("farmId", "countedAt");
COMMIT;
