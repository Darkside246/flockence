-- The owner's decisions on the poultry ledger (Dec 2026): a split or merge can be reversed while nothing was recorded
-- on its flocks since. Additive only. Rollback: drop the three columns.
BEGIN;
ALTER TABLE public."FlockLineage"
  ADD COLUMN IF NOT EXISTS "reversedAt" timestamp(3),
  ADD COLUMN IF NOT EXISTS "reversedByUserId" text,
  ADD COLUMN IF NOT EXISTS "reverseReason" text;
COMMIT;
