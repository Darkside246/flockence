# Shared farm identity and existing-workspace linking (2026-11-29)

Source candidate only. No production database changes, service restart, merge or deployment performed.
Separate review branches: `fix/oriya-flockence-existing-farm-2026-11-29` in both repositories.
Oriya base: `3603490e` (`build/property-operations-os`). Flockence candidate base: current GitHub main `e80c7c7` (the initial
diagnostic baseline was `ca1d464`; relevant integration files were unchanged). The candidate was
rebased onto current main and its complete 263-test suite rerun to preserve newer features. A release directory without Git metadata
still needs artifact/revision verification before deployment. This does not claim every newer feature is present.

## What changed

- Existing farms are associated using a platform-signed request plus proof of the already-configured
  per-farm key and secret. The proof binds the full business UUID, request ID and key digest. No matching by names.
- Flockence stores the existing farm/business association in protected `ORIYA_BUSINESS_ID` settings.
  A partial unique index prevents the same business being associated with two farms. The existing
  `(farmId,key)` constraint plus a transaction-scoped advisory lock protects the other direction.
- Signed setup resolves before creating. Legacy farm IDs, names, records, memberships and working keys stay intact.
  Conflicting associations or duplicate credentials stop for review. New-farm provisioning is atomic and
  idempotent by business: a lost response or repeated request cannot rename the farm or replace its key.
- Oriya migration 1662 adds a business-envelope-encrypted retry key ID only for newly issued automatic setup
  keys. Legacy hashes are not reverse-engineered or replaced. Manual key/secret rotation clears this retry marker.
  Existing RLS and model-role access stay unchanged. The farm-ID check now matches Flockence's 3–64 character format.
- The same deterministic 96-bit `FARM-...` display ID appears in both apps. Full UUID/farm ID mappings own access;
  this public label is neither a credential nor an authorization shortcut. It is derived from the business,
  so renaming either application workspace does not change it.
- Oriya's Open Flockence URL names the intended business. State/PKCE and a signed cookie preserve it;
  a different current Oriya business is refused, with instructions to select the linked business.
  Flockence Settings > Account or Farm profile shows the shared label and an Open Oriya link. A different current
  Oriya business shows a mismatch message instead of presenting its farm as the requested connection.
- SSO accepts a legacy physical farm ID only when it exactly matches the persisted verified association.
  Every employee retains their individual Oriya account and mapped role; current membership is still
  checked at one-use code redemption. Existing session lifetime/revocation limits have not been expanded.

## Boundaries and limitations

Only authenticated platform setup and the successful server-side SSO exchange can discover association metadata.
Credential discovery is ID-only globally, followed by each farm's scoped decryption; at most 1,000 encrypted
link candidates plus the configured legacy farm are examined. Above that cap, setup stops for review rather than
creating a duplicate. Ordinary users cannot edit the reserved setting through the public settings API.
No credentials, raw responses, customer phones/emails or public access tokens are added to logs or links.
The existing one-business/one-farm product model is retained, not multiple farms per Oriya business.
An unlinked legacy farm without matching credentials needs an explicit ownership review; a new workspace
must not be silently created as its replacement. Do not rename farm IDs, merge farms or relabel rows manually.
AI/provider selection, accounting, Status retention, saved-file protection and farm data-acceptance rules do not change.
The existing installation-level default-farm cron is not converted into a scheduler for every new farm here;
per-farm push/operation scheduling remains a separate acceptance check.

## Verification

- Oriya focused setup/link UI tests: 14 passed; full TypeScript check passed.
- Flockence complete Node test suite: 263 passed; full TypeScript check passed after isolated Prisma generation.
- Isolated synthetic PostgreSQL association tests: 13 passed (signed/stale requests, conflicting and
  concurrent claims, preservation, retry, verified SSO identity, uniqueness, scoped reads, old protocol refusal).
- First concurrency test run exposed a fixture assumption about which request wins; corrected to assert
  one winning association and unchanged winning credentials. It was not a production mutation.
- Oriya migration 1662 also passed repeatability, legacy-data preservation, tenant RLS and denied model-column-access checks in a synthetic database.
- Windows host Node 24 was used; production Node 22 build and browser/member acceptance remain pending.
  Local dependency installation initially ran out of space; its incomplete generated directory was removed,
  then an isolated install and checks succeeded. Shared clients were not regenerated.

## Deployment and rollback gates — owner approval required

1. Confirm current source/artifact revisions and service configuration on both servers. Preserve unrelated
   local changes, environment files, volumes and protected credentials. Do not Git-pull a release with no Git metadata.
2. Take and verify database backups; record existing farm IDs, names and record counts privately before changes.
3. The Flockence release runner now applies `ops/postgres/add-oriya-farm-binding.sql` (the canonical
   `scripts/sql/oriya-farm-binding.sql`) after verifying its database backup and before switching the app.
   Duplicate historical associations make this fail; stop and review, never delete rows to make the index pass.
4. Deploy the Flockence candidate first. Protocol 2 refuses the old provisioning client; pause setup attempts
   during the short coordinated window. Existing valid canonical SSO has its persisted business association.
5. On Oriya, build the reviewed candidate, run migrations including 1662 successfully, then recreate app-server
   and app-worker using the existing runtime-environment preparation flow. Do not rotate any keys.
6. In the intended Oriya business, retry the FAILED poultry connection once. Verify READY points to the exact
   existing physical farm. Confirm unchanged record counts and key fingerprints privately; no duplicate farm.
7. Test one owner and separate manager/worker/viewer accounts. Confirm unauthorized members/other businesses
   are refused and cross-farm records remain inaccessible. Verify the same public label and working links in both apps.
8. Test a separate synthetic new business, simultaneous retries and lost-response recovery; verify distinct mapping.
   Check a fresh per-farm push and authorized read/operation separately; old push success does not prove all paths.
9. Roll back application artifacts together if needed. Leave additive columns/index intact; do not delete mappings,
   farms or the new farm data. Back up current data before any rollback. A pre-fix Oriya build rotates keys on retry,
   so do not use its setup retry during rollback. Preserve the existing physical farm and stop for review.

Remaining: live artifact builds, approved production rollout, browser SSO, employee permissions, per-farm operations
and scheduling, independent security review. No claim that the entire integration is already live or fully accepted.

## Reproducing the isolated checks

Use Node 22 and `npm ci`, `npx prisma generate`, `npm test`, `npm run typecheck`. For
`npm run test:oriya-link`, supply an empty, disposable local PostgreSQL database named
`farm_link_fixture...` on `127.0.0.1`; push the schema into that database and apply
`scripts/sql/oriya-farm-binding.sql` first. Set only synthetic `AUTH_SECRET`,
`ORIYA_PLATFORM_SECRET`, `ORIYA_LINK_KEY_ID` (`cop_` plus 24 allowed characters),
`ORIYA_LINK_SECRET`, `ORIYA_URL=https://oriya.si`, and `FARM_ID=fixture-legacy-farm`;
unset `FARM_RLS_DATABASE_URL` for this owner/schema fixture. Long synthetic secrets must
meet the existing minimum length rules. The script refuses other database hosts/names,
creates canary records, and does not reset any database. Never substitute live credentials
or a production database. Separate restricted-login production acceptance remains pending.
