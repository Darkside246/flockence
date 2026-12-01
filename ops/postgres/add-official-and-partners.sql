-- AgriData Studio: partner sign-in (PartnerMember) and official statistics (OfficialImport, OfficialObservation).
-- Server-wide tables: no farm data. Farm sessions get no grants on them; the Studio reads them as the owner role.
-- Additive only. Use only with the approved database baseline and a verified backup.
-- Rollback (loses memberships and imported statistics):
--   DROP TABLE public."OfficialObservation", public."OfficialImport", public."PartnerMember";
BEGIN;
CREATE TABLE IF NOT EXISTS public."PartnerMember" (
  "id" text NOT NULL,
  "partnerOrganisationId" text NOT NULL,
  "userId" text NOT NULL,
  "role" text NOT NULL DEFAULT 'ANALYST',
  "addedBy" text NOT NULL,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedAt" timestamp(3),
  "revokedBy" text,
  CONSTRAINT "PartnerMember_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PartnerMember_partnerOrganisationId_fkey" FOREIGN KEY ("partnerOrganisationId") REFERENCES public."PartnerOrganisation"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "PartnerMember_userId_idx" ON public."PartnerMember"("userId");
CREATE INDEX IF NOT EXISTS "PartnerMember_partnerOrganisationId_idx" ON public."PartnerMember"("partnerOrganisationId");

CREATE TABLE IF NOT EXISTS public."OfficialImport" (
  "id" text NOT NULL,
  "source" text NOT NULL,
  "dataset" text NOT NULL,
  "title" text NOT NULL,
  "licence" text NOT NULL,
  "sourceUrl" text,
  "fileName" text,
  "rowCount" integer NOT NULL DEFAULT 0,
  "notes" text,
  "importedBy" text NOT NULL,
  "importedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OfficialImport_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "OfficialImport_source_dataset_idx" ON public."OfficialImport"("source", "dataset");

CREATE TABLE IF NOT EXISTS public."OfficialObservation" (
  "id" text NOT NULL,
  "importId" text NOT NULL,
  "source" text NOT NULL,
  "dataset" text NOT NULL,
  "seriesCode" text NOT NULL,
  "seriesLabel" text NOT NULL,
  "measure" text NOT NULL,
  "unit" text NOT NULL,
  "refArea" text NOT NULL DEFAULT 'BB',
  "partnerArea" text,
  "freq" text NOT NULL,
  "timePeriod" text NOT NULL,
  "periodStart" date NOT NULL,
  "periodEnd" date NOT NULL,
  "value" numeric(20,4),
  "obsStatus" text NOT NULL DEFAULT 'A',
  "note" text,
  CONSTRAINT "OfficialObservation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OfficialObservation_importId_fkey" FOREIGN KEY ("importId") REFERENCES public."OfficialImport"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "OfficialObservation_dataset_seriesCode_measure_periodStart_idx" ON public."OfficialObservation"("dataset", "seriesCode", "measure", "periodStart");
CREATE INDEX IF NOT EXISTS "OfficialObservation_importId_idx" ON public."OfficialObservation"("importId");
COMMIT;
