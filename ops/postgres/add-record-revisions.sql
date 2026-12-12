-- Record revisions (inventory fix 1, owner-approved 9 December 2026): every version of a daily check, weight or egg
-- collection is kept in "RecordRevision", so a second save can never silently erase what was recorded first.
-- Additive only: one new table, one new column with a default, and a starting row per existing record. Nothing existing
-- is changed or deleted. Use only with the approved database baseline and a verified backup. Safe to run twice.
-- If the farm row-security policies are active, run farm-rls.sql (or farm-tenant-access.sql) again afterwards so
-- "RecordRevision" gets the farm boundary policy and grants (switch-release.sh does this when FARM_RLS_DATABASE_URL is set).
-- Values overwritten before this runs cannot be recovered: the BASELINE row is the record as it stands today.
-- Rollback (loses the history): DROP TABLE public."RecordRevision"; ALTER TABLE public."WeightRecord" DROP COLUMN "updatedAt";
BEGIN;

ALTER TABLE public."WeightRecord" ADD COLUMN IF NOT EXISTS "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE TABLE IF NOT EXISTS public."RecordRevision" (
  "id" text NOT NULL,
  "farmId" text NOT NULL,
  "entity" text NOT NULL,
  "entityId" text NOT NULL,
  "batchId" text,
  "revision" integer NOT NULL,
  "action" text NOT NULL,
  "snapshot" jsonb NOT NULL,
  "changes" jsonb,
  "entered" jsonb,
  "userId" text,
  "channel" text NOT NULL DEFAULT 'WEB',
  "reason" text,
  "submissionId" text,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RecordRevision_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RecordRevision_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES public."Farm"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "RecordRevision_farmId_entity_entityId_revision_key" ON public."RecordRevision"("farmId", "entity", "entityId", "revision");
CREATE INDEX IF NOT EXISTS "RecordRevision_farmId_batchId_createdAt_idx" ON public."RecordRevision"("farmId", "batchId", "createdAt");

-- A starting version (revision 1, BASELINE) for every existing record that has none yet.
INSERT INTO public."RecordRevision" ("id", "farmId", "entity", "entityId", "batchId", "revision", "action", "snapshot", "channel", "reason")
SELECT 'rev-base-' || d."id", d."farmId", 'DailyFlockCheck', d."id", d."batchId", 1, 'BASELINE',
       to_jsonb(d) - 'farmId', 'MIGRATION', 'As recorded when history began.'
FROM public."DailyFlockCheck" d
WHERE NOT EXISTS (SELECT 1 FROM public."RecordRevision" r WHERE r."farmId" = d."farmId" AND r."entity" = 'DailyFlockCheck' AND r."entityId" = d."id");

INSERT INTO public."RecordRevision" ("id", "farmId", "entity", "entityId", "batchId", "revision", "action", "snapshot", "channel", "reason")
SELECT 'rev-base-' || w."id", b."farmId", 'WeightRecord', w."id", w."batchId", 1, 'BASELINE',
       to_jsonb(w), 'MIGRATION', 'As recorded when history began.'
FROM public."WeightRecord" w JOIN public."Batch" b ON b."id" = w."batchId"
WHERE NOT EXISTS (SELECT 1 FROM public."RecordRevision" r WHERE r."farmId" = b."farmId" AND r."entity" = 'WeightRecord' AND r."entityId" = w."id");

INSERT INTO public."RecordRevision" ("id", "farmId", "entity", "entityId", "batchId", "revision", "action", "snapshot", "channel", "reason")
SELECT 'rev-base-' || e."id", e."farmId", 'EggCollection', e."id", e."batchId", 1, 'BASELINE',
       (to_jsonb(e) - 'farmId') || jsonb_build_object('grades', COALESCE((
         SELECT jsonb_agg(jsonb_build_object('grade', g."grade", 'quantity', g."quantity") ORDER BY g."grade")
         FROM public."EggCollectionGrade" g WHERE g."eggCollectionId" = e."id"), '[]'::jsonb)),
       'MIGRATION', 'As recorded when history began.'
FROM public."EggCollection" e
WHERE NOT EXISTS (SELECT 1 FROM public."RecordRevision" r WHERE r."farmId" = e."farmId" AND r."entity" = 'EggCollection' AND r."entityId" = e."id");

COMMIT;
