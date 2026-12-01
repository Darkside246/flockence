-- AgriData 1c: the Data Sharing Centre and the partner foundation. Farm consents are farm data (farm boundary);
-- partner organisations, programmes and the access log are server-wide and read-only to farm sessions.
-- Nothing is shared by this file: no programme is active, and activation needs AGRIDATA_EXTERNAL_SHARING=on.
-- Additive only. Use only with the approved database baseline and a verified backup.
-- If the farm row-security policies are active, run farm-rls.sql (or farm-tenant-access.sql) again afterwards.
-- Rollback (loses consent history): DROP TABLE public."PartnerAccessLog", public."SharingConsent",
-- public."SharingProgramme", public."PartnerOrganisation";
BEGIN;
CREATE TABLE IF NOT EXISTS public."PartnerOrganisation" (
  "id" text NOT NULL,
  "name" text NOT NULL,
  "kind" text NOT NULL,
  "status" text NOT NULL DEFAULT 'DRAFT',
  "agreementRef" text,
  "contact" text,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamp(3) NOT NULL,
  CONSTRAINT "PartnerOrganisation_pkey" PRIMARY KEY ("id")
);
CREATE TABLE IF NOT EXISTS public."SharingProgramme" (
  "id" text NOT NULL,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "partnerOrganisationId" text NOT NULL,
  "purpose" text NOT NULL,
  "datasets" text[],
  "policyVersion" text NOT NULL,
  "policyText" text NOT NULL,
  "minFarms" integer NOT NULL DEFAULT 5,
  "dominanceShare" numeric(4,3) NOT NULL DEFAULT 0.6,
  "publicationDelayDays" integer NOT NULL DEFAULT 90,
  "status" text NOT NULL DEFAULT 'DRAFT',
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamp(3) NOT NULL,
  CONSTRAINT "SharingProgramme_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SharingProgramme_partnerOrganisationId_fkey" FOREIGN KEY ("partnerOrganisationId") REFERENCES public."PartnerOrganisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "SharingProgramme_code_key" ON public."SharingProgramme"("code");
CREATE TABLE IF NOT EXISTS public."SharingConsent" (
  "id" text NOT NULL,
  "farmId" text NOT NULL,
  "programmeId" text NOT NULL,
  "datasets" text[],
  "policyVersion" text NOT NULL,
  "grantedByUserId" text NOT NULL,
  "grantedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" timestamp(3),
  "withdrawnAt" timestamp(3),
  "withdrawnByUserId" text,
  CONSTRAINT "SharingConsent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SharingConsent_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES public."Farm"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "SharingConsent_farmId_programmeId_grantedAt_idx" ON public."SharingConsent"("farmId", "programmeId", "grantedAt");
CREATE TABLE IF NOT EXISTS public."PartnerAccessLog" (
  "id" text NOT NULL,
  "programmeId" text NOT NULL,
  "partnerOrganisationId" text,
  "dataset" text NOT NULL,
  "action" text NOT NULL,
  "figures" integer NOT NULL DEFAULT 0,
  "suppressed" integer NOT NULL DEFAULT 0,
  "actor" text NOT NULL,
  "at" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PartnerAccessLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "PartnerAccessLog_programmeId_at_idx" ON public."PartnerAccessLog"("programmeId", "at");
COMMIT;
