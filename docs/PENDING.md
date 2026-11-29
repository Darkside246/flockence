## Shared farm link (2026-11-29) - SOURCE CANDIDATE, NOT DEPLOYED

- [x] Oriya focused tests: 14 passed; Flockence complete suite: 263 passed; full TypeScript checks on both.
- [x] Isolated PostgreSQL association checks: 13 passed; Oriya migration repeatability/data/RLS/model-grant checks passed.
- [ ] Review both separate branches and approve the coordinated deployment. Read `ORIYA_SHARED_FARM_LINK_2026-11-29.md`.
- [ ] Verify current artifacts and backups; apply Flockence uniqueness index, deploy Flockence first, then Oriya migration 1662 and application.
- [ ] Retry existing farm setup once; confirm original farm ID, name, record counts and keys unchanged. No duplicate farm.
- [ ] Verify matching display IDs/links, owner and individual employee SSO/roles, removed-member/wrong-business refusal.
- [ ] Test a separate new business, retries, per-farm push/read/operations and scheduling. Live acceptance remains open.

