-- Run against Flockence only, with its schema owner, before the new app release.
-- Stops on conflicting historical associations. Never deletes or rewrites a farm.
CREATE UNIQUE INDEX IF NOT EXISTS "Setting_oriya_business_binding_unique"
  ON "Setting" ("value") WHERE "key" = 'ORIYA_BUSINESS_ID';
