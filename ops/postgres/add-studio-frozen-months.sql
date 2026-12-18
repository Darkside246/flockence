-- AgriData Studio: protected programme tables (lib/studio-protect.mjs). Each programme month is frozen once, after the
-- publication delay, and partner figures are built only from frozen months, so hidden figures can't be recovered by
-- subtracting answers. Also logs the checked question with each Studio query (never the figures).
-- Server-wide table: farm sessions get no grants on it; the Studio reads it as the owner role.
-- Additive only. Apply after add-partner-onboarding.sql, with the approved database baseline and a verified backup.
-- Rollback (partners' figures are then rebuilt from scratch on their next query; the logged questions are lost):
--   DROP TABLE public."StudioFrozenMonth"; ALTER TABLE public."PartnerAccessLog" DROP COLUMN IF EXISTS "query";
BEGIN;
CREATE TABLE IF NOT EXISTS public."StudioFrozenMonth" (
  "id" text NOT NULL,
  "programmeId" text NOT NULL,
  "month" text NOT NULL,
  "rules" jsonb NOT NULL,
  "methodologyVersion" text NOT NULL,
  "protection" text NOT NULL,
  "body" jsonb NOT NULL,
  "frozenAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StudioFrozenMonth_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StudioFrozenMonth_programmeId_fkey" FOREIGN KEY ("programmeId") REFERENCES public."SharingProgramme"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "StudioFrozenMonth_programmeId_month_key" ON public."StudioFrozenMonth"("programmeId", "month");
ALTER TABLE public."PartnerAccessLog" ADD COLUMN IF NOT EXISTS "query" jsonb;
COMMIT;
