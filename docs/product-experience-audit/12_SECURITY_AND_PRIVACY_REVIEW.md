# 12 Security and privacy review

Directive §17. Scope: what exists on `7389e79`, and the risks the proposals in this audit would add (suggestions,
shared forms, universal search, caching, offline). Checked by reading code and running tools; no penetration test was
run and no live farm was touched.

## 1. What is in place (Verified)

| Control | Evidence |
|---|---|
| Signed session cookie, `HttpOnly; SameSite=Lax; Secure` in production, 30 days, shorter for Oriya sign-ins | `lib/auth.ts` lines 14, 57–63 |
| Two-factor sign-in (TOTP), session list and sign-out elsewhere | `components/account-two-factor.tsx`, `lib/totp*`, `/account` |
| Role checks on the server for every signed-in route (`OWNER`, `MANAGER`, `WORKER`, `READ_ONLY`, plus pen restrictions for staff) | `lib/current-user.ts`; 83 signed-in write routes use it |
| Farm isolation in code (farm scope on every query) **and** in the database (row security on the VPS) | `lib/farm-scope.ts`, `lib/prisma.ts`, `ops/postgres/farm-rls.sql`; the 12 Dec release re-applied it for the new tables |
| Pen-level access for restricted staff | `lib/pen-access.ts` |
| Integrations authenticated by signature or token, with replay protection | Oriya capture (`lib/oriya-capture.ts`: per-farm secret, one-time request id, rate limit), AURA (`authorizeAuraIntegration`), internal vision rounds (bearer token, constant-time compare) |
| Rate limits on sign-in, imports and integrations | `lib/rate-limit.ts` |
| Security headers | `middleware.ts`: `X-Frame-Options: DENY`, HSTS with subdomains, `Permissions-Policy`, `Referrer-Policy`, `Cross-Origin-Resource-Policy` |
| Record integrity | retry keys, flock lock, every version kept, who/how on core records, voids instead of deletes |
| Audit log | `AuditLog` written by 19 modules (settings, team, water points, egg edits, data sharing) |
| No raw SQL from input | the only `Unsafe` reference is the guard list in `lib/prisma.ts` line 103; raw queries use tagged templates |
| One `dangerouslySetInnerHTML` | `app/layout.tsx` line 59, the appearance bootstrap script (static, no user input) |
| Backups before each release, verified by restore listing | `ops/release/switch-release.sh` |

## 2. Findings

| ID | Priority | Finding | Evidence | Recommendation |
|---|---|---|---|---|
| S1 | **P1** | **64 of 83 signed-in write routes do not check the request's origin.** `SameSite=Lax` stops other sites from sending the cookie on a cross-site POST, which covers the usual cross-site request forgery. It does not cover a page on another subdomain of flockence.com (same site), or an old browser. This was found on 28 November (then 41 of 82) and deferred by the owner; it has grown with new routes. | route inventory in this audit (`isTrustedAppOrigin` in 19 routes + `lib/agridata.ts`) | One central check in `lib/current-user.ts` for every non-GET request with a session cookie, plus a test that lists every write route and fails if one skips it. Small, low risk; needs `APP_URL` set (it is). |
| S2 | P2 | **No Content-Security-Policy.** | `middleware.ts` sets no CSP | Start with `Content-Security-Policy-Report-Only` allowing self, the font files, the map tiles, the camera/WebRTC hosts in use, and a hash for the bootstrap script; enforce after a week without reports. |
| S3 | P2 | **Flock creation has no retry key.** A lost reply then Save again makes a second flock. The button is guarded against double taps (`use-submit-once`), not against resends. | `app/batches/page.tsx` line 79 posts with plain `fetch`; `/api/batches` is not among the key routes | Send it through `postEvent` and `createOnce` like the other event routes. Data integrity, not security. |
| S4 | P3 | **Dependency advisories: 4 high**, all in Prisma's configuration tooling (`@prisma/config` → `deepmerge-ts`, `effect`), used when the CLI runs, not when the app serves requests. | `npm audit --omit=dev` on 17 Dec | Take the Prisma patch release when available; no runtime exposure found. |
| S5 | P3 | Sessions last 30 days with no idle timeout. Reasonable for a farm phone; long for a shared office computer. | `lib/auth.ts` line 14 | Keep 30 days, add "Sign out other devices" prominence and an optional shorter session per farm (setting). |
| S6 | P3 | Browser storage keeps memories (feed unit, water source, Oriya link, offline queue). The offline queue holds farm records on the device until synced. | storage keys listed in 06 §1 | Clear the queue and memories on sign-out; tell the person if unsynced records would be lost. |
| S7 | Info | Hidden navigation items are not relied on for access: every page's API checks roles again (nav comment in `lib/nav-config.mjs`). Confirmed for the three conditional items. | `lib/nav-config.mjs` | Keep; add a test per hidden item that the API refuses the role (exists for team and AgriData). |

## 3. Risks the proposals would add, and the controls

| Proposal (where) | Risk | Control |
|---|---|---|
| Suggestions (06) | Another farm's values leaking; prices shown to staff who should not see them; history taken as advice | `farmId` from session only; same role check as the form; read-only `GET`; dated prices; no medicine doses |
| One form per fact (05 §5) | A shared form loses a route's special rule | The route stays the single writer; each merged entry point keeps its database test |
| Universal search (08) | Search results reveal records the person may not open (other pens, money) | Search queries run through the same role and pen filters as the pages; results list only what the person could open; no cross-farm index |
| Caching for speed (13) | A cached response served to another farm or user | Keys always include farm and user (PERFORMANCE_PRINCIPLES rule); no shared CDN caching of `/api` |
| Offline drafts (13) | Records left on a shared phone | Clear on sign-out; drafts are per user |
| Contextual quick actions | An action shown to a role that cannot do it | Show actions from the same role function the API uses; the API still refuses |
| Consolidated endpoints | One endpoint with many writes becomes harder to authorise | Do not consolidate write endpoints; consolidate forms on the screen instead |

## 4. Privacy

Farm data stays in the farm's database rows; partner access goes through consent records (`SharingConsent`) and is
logged (`PartnerAccessLog`). Vision pictures are stored outside the release (`/var/lib/flockence/vision`). Nothing in
this audit sends farm data to a new service. The suggestion system adds no new data; it reads existing records.
