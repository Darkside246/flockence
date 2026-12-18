# Government and partner portal on its own address

The partner and Government portal is the **AgriData Intelligence Studio** (`/studio`, see `docs/AGRIDATA_STUDIO.md`
and `docs/PARTNER_SECURITY.md`). This change lets the same app serve it on its own address, for example
`https://portal.flockence.com`, with nothing else to build: point the name at the server, add one proxy block and one
setting.

## What happens once `PORTAL_URL` is set

| Address | Behaviour |
|---|---|
| `portal.flockence.com/` | Opens the Studio (`/studio`). |
| `portal.flockence.com/studio/**`, `/partners/**` | The Studio and partner email sign-in, as today. |
| Any farm page or farm API on the portal (`/batches`, `/api/batches`, `/sw.js`, …) | **404.** The farm app is not reachable on the portal. |
| `portal.flockence.com/login` | Sent to `flockence.com/login` (data stewards sign in on the main site). |
| `flockence.com/partners/**` | Sent to the portal. Old emailed links still work (the `#` part survives the redirect). |
| `flockence.com/studio` | Unchanged, for data stewards signed in with their farm account. |
| Partner sign-in emails | Link to the portal. |
| Writes from the portal's pages | Accepted only on `/api/studio/**` and `/api/partners/**`; every other route still refuses the portal's origin. |

Cookies are host-only, so the two sites never share a session: a farm account's cookie stays on `flockence.com`, a
partner's on `portal.flockence.com` (`__Host-` cookie, 8 hours, SameSite=Strict). Rules: `lib/portal-host.mjs`,
tested in `tests/portal-host.test.mjs`. Without `PORTAL_URL` nothing changes.

**Database:** the portal is the same app and the same database. There is nothing to connect. Its tables (partner
organisations, programmes, consents, official statistics, access log) are created by
`ops/postgres/add-official-and-partners.sql` and the related files the release script applies; `switch-release.sh
--check` lists any that are missing.

## Setting it up (owner, on the server)

1. **DNS.** At the DNS provider, add an `A` record `portal` → the same IPv4 address as `flockence.com` (and `AAAA` if
   `flockence.com` has one). Wait until `dig +short portal.flockence.com` shows it.
2. **Release.** Switch to a release that contains this change (`ops/release/switch-release.sh`, as usual).
3. **Setting.** In the live release's `.env` (the folder from `systemctl show flockence -p WorkingDirectory --value`):
   ```
   PORTAL_URL="https://portal.flockence.com"
   AGRIDATA_ENABLED="on"
   ```
   `AGRIDATA_ENABLED` is probably already on if the Studio works today. The release script copies `.env` into later
   releases.
4. **Proxy.** In `/etc/caddy/Caddyfile`, copy the `flockence.com { … }` block, rename it `portal.flockence.com`, keep
   the same `reverse_proxy` target and any `header_up` lines (the app reads `X-Real-IP` for rate limits). See
   `Caddyfile.example`. Then:
   ```
   caddy validate --config /etc/caddy/Caddyfile && systemctl reload caddy
   ```
   Caddy fetches the certificate on the first request.
5. **Restart the app** so it reads the setting: `systemctl restart flockence`.

## Checks

```
curl -sI https://portal.flockence.com/ | grep -i '^location'          # → https://portal.flockence.com/studio
curl -s  -o /dev/null -w '%{http_code}\n' https://portal.flockence.com/batches   # → 404
curl -s  -o /dev/null -w '%{http_code}\n' https://portal.flockence.com/api/batches # → 404
curl -sI https://flockence.com/partners | grep -i '^location'         # → https://portal.flockence.com/partners
curl -s  -o /dev/null -w '%{http_code}\n' https://flockence.com/       # → 200 or the sign-in redirect, as before
```

Then, in a browser: open `portal.flockence.com/partners`, request a link for an invited test address, open it, and
check the Studio loads with the demo scope. A data steward signs in on `flockence.com` and uses `flockence.com/studio`.

## Undo

Remove `PORTAL_URL` from `.env` and `systemctl restart flockence`: everything returns to `/studio` on the main site.
The Caddy block and DNS record can stay or be removed.

## Still needed before real farm figures are shown

Unchanged from `docs/PARTNER_SECURITY.md`: a data-sharing agreement per organisation (an organisation stays DRAFT and
nobody can sign in until it is recorded), the farmer privacy notice and consent wording, and the Data Protection Act
2019 review. Until then partners see the demo scope only.
