-- The release runner applies this after its verified backup and before the app switch.
-- Stop on duplicate historical associations; never remove or rewrite farm data.
BEGIN;
\ir ../../scripts/sql/oriya-farm-binding.sql
COMMIT;
