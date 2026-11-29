## 2026-11-29: include farm association index in coordinated release

- Change: the existing Flockence release runner now includes the canonical association index through a transactional SQL wrapper, after its verified database backup and before the service switch.
- Security: duplicate historical business mappings stop the release; no records, credentials or permissions are overwritten. Existing build/backup/switch/rollback gates remain.
- Personal data: no new data access or logging. AI: no effect.
- Checks: SQL wrapper/index checked in an isolated PostgreSQL transaction; Bash syntax and complete Node tests checked before publication. Production execution remains owner-run.

## 2026-11-29: verified farm association and shared Farm Link ID

- Changed: resolve an existing farm by signed per-farm ownership proof before protocol-2 provisioning. Preserve physical IDs, records, names and working keys. New-farm retries reuse an encrypted automatic retry key ID (migration 1662); no legacy-key rotation. Common public display ID and business-specific opening added in both apps.
- Security: exact persisted full business/farm association, partial unique index and transactional locking; conflicting/ambiguous claims refused. Existing PKCE, one-use code, current membership/roles and tenant scope remain. Public labels grant no access. Reserved settings cannot be edited through ordinary settings APIs.
- Personal data: existing IDs and display name/role only; encrypted keys remain scoped/server-side. No customer phones/emails or raw response logging. No new AI/provider processing.
- AI/retention: no tools, providers, model authority, accounting, Status cleanup or saved-file protections changed.
- Tests: 14 focused Oriya tests; 263 complete Flockence tests; full TypeScript checks on both; 13 real isolated PostgreSQL association cases. Migration applied twice in a synthetic database: preserved legacy data, retained RLS, model column access denied. Host Node 24; live Node 22 build/browser acceptance pending. No production mutation/merge/deployment.
- Full design, limits and deployment gates: `../ORIYA_SHARED_FARM_LINK_2026-11-29.md`.

