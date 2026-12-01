-- AgriData 1d: the analysis area. FlockDayFact holds one flock on one calendar day, derived from the farm's records and
-- rebuilt at any time (lib/analytics.ts); nothing is entered into it. Additive only.
-- If the farm row-security policies are active, run farm-rls.sql (or farm-tenant-access.sql) again afterwards.
-- Rollback (loses nothing that cannot be rebuilt): DROP TABLE public."FlockDayFact";
BEGIN;
CREATE TABLE IF NOT EXISTS public."FlockDayFact" (
  "id" text NOT NULL,
  "farmId" text NOT NULL,
  "batchId" text NOT NULL,
  "day" date NOT NULL,
  "liveBirds" integer,
  "deaths" integer NOT NULL DEFAULT 0,
  "feedIssuedKg" numeric(12,3),
  "feedEatenKg" numeric(12,3),
  "waterL" numeric(12,3),
  "avgWeightKg" numeric(10,3),
  "houseTempMinC" numeric(6,2),
  "houseTempMaxC" numeric(6,2),
  "houseHumidityMean" numeric(6,2),
  "houseReadings" integer NOT NULL DEFAULT 0,
  "outsideTempMaxC" numeric(6,2),
  "outsideTempMeanC" numeric(6,2),
  "outsideHumidityMean" numeric(6,2),
  "outsideReadings" integer NOT NULL DEFAULT 0,
  "hotDay" boolean,
  "version" integer NOT NULL,
  "builtAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FlockDayFact_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FlockDayFact_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES public."Farm"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "FlockDayFact_batchId_day_key" ON public."FlockDayFact"("batchId", "day");
CREATE INDEX IF NOT EXISTS "FlockDayFact_farmId_day_idx" ON public."FlockDayFact"("farmId", "day");
COMMIT;
