# Partner access: how organisations connect, and how each side is protected

Partners (ministries, the Statistical Service, banks, universities, processors) use the AgriData Studio through a web
browser. That is the only connection. This note explains the sign-in, the boundaries, and what still needs owner or
legal sign-off before real farm figures are shared.

## Signing in (simple for the person)

1. Go to `https://flockence.com/partners` and enter a work email.
2. Open the emailed link and press the button. First time: type your name.
3. You are in the Studio for 8 hours. Next time, repeat step 1.

No password is created or stored. Whoever can read that work mailbox can sign in, so the organisation's own email
security (its multi-factor sign-in, its leaver process) applies automatically. When someone leaves the organisation
and loses their mailbox, they lose Flockence access too.

Two ways an address qualifies:

- **Invited by a steward** (Studio > Governance > Publishing > Partner accounts). Any address, personal ones included.
- **Verified work domain.** A steward registers `agriculture.gov.bb` for an organisation. The organisation's IT team
  adds one DNS record (`_flockence.agriculture.gov.bb`, type TXT, value shown in the panel), and the steward presses
  Check. From then on, staff at that domain can ask to join. By default a steward approves each person; a domain can
  instead give view-only access straight away. Public mail providers (Gmail, Outlook and the like) can never be
  registered, and nobody can claim a domain without control of its DNS.

This is the same pattern large software-as-a-service providers use for organisations, without the organisation having
to connect its directory or identity system to us.

## Why not single sign-on (SAML/OIDC) with the government's identity system?

Single sign-on is a trust link between two systems. It is worth adding later if a ministry asks for it, but it is the
kind of third-party connection that breaches travel along, and it needs their IT to configure and maintain it. Email
links give the same "their identity system decides" property (their mailbox sign-in) with no configured link between
the systems.

## Boundaries: nothing gets from them to us, or from us to them

| Risk | What stops it |
| --- | --- |
| A partner session reaching farm data | Partner accounts are a separate identity and cookie (`__Host-flockence_partner`). Only the Studio reads it; every farm page and API ignores it (tested). Partners see published, rule-checked aggregates of their own programmes only, never a farm row. |
| A stolen link | 15 minutes, single use, only its hash stored. Opening the page does not use it (so email scanners such as Safe Links cannot burn or replay it); a button press does. The token sits after `#`, so it never reaches server logs, proxies or Referer headers, and the page removes it from the address bar at once. |
| A stolen session | 8 hours at most; HttpOnly, Secure, SameSite=Strict; only its hash stored; checked against the account and organisation on every request. Revoking a person or suspending an organisation ends access immediately. |
| Finding out who has access | The sign-in page gives the same answer for every address. Rate limits per address and per network address; the existing captcha applies when it is switched on. |
| Claiming someone else's domain | DNS proof required; public providers refused; one organisation per domain. |
| Us reaching into their systems | No webhooks, no API keys issued to or held for partners, no single sign-on trust, no data in emails (only a link to flockence.com). The only outbound traffic is the email itself and a public DNS lookup of their verification record. |
| A compromised partner mailbox | The attacker gets view-only aggregates for 8 hours at most, logged in the audit trail. Domain joins wait for steward approval by default. |
| Accountability | Every invitation, join, approval, revocation, sign-in and domain change is recorded (who and when, never data), as is every Studio query (counts only). |

## Before real farm figures are shared (owner and legal)

- **Data-sharing agreement** with each organisation: purpose, permitted use, no re-identification, onward-sharing
  rules, breach notification, retention, and termination. The organisation stays DRAFT, and nobody can sign in, until
  its agreement reference is recorded and it is set ACTIVE.
- **Privacy notice** for farmers, covering programme sharing, and sign-off that consent wording matches it.
- **Barbados Data Protection Act 2019**: confirm Flockence's role (controller or processor) for each programme, and
  whether a data protection impact assessment is wanted for government programmes.
- **Survey-grade parish boundaries**: a licence from Lands and Surveys if official maps are needed. The current open
  boundaries (geoBoundaries, CC BY 2.5) are fine for charts.

Until these are done, use the demo scope for walkthroughs; the screenshots and tests use invented data only.
