# PFMS "Platform Master Manual" — condensed reference

Source: the owner pasted this manual (Potri / PFMS super-admin guide) into the session on 2026-12-03. This is a structured summary for planning. It is not the original text, and it contains no code, keys or credentials. It is used for patterns only (directive: no stack migration and no third-party code). Each item lists what Flockence already has and what would need an owner decision under directive §78.

## Part 1 — `/setup` installation wizard (5 steps)
1. Choose the database engine (Supabase, PostgreSQL or MySQL/MariaDB) and run a live connection test.
2. Set the master super-admin email and password, the platform name and the currency symbol.
3. Enter Paystack and Stripe keys (test or live).
4. Set up SMTP or a Resend key for email, and the default plan prices.
5. Review, save the config file, check the schema, seal the setup endpoint, then redirect to the admin dashboard.

**Flockence:** not applicable. The owner runs the VPS; secrets live in the server environment and the schema is managed with `prisma db push` under per-change approval. A public setup endpoint would be an attack surface. **Not recommended.**

## Part 2 — Super-admin control centre (`/dashboard/admin`, 6 tabs)
| Tab | Contents | Flockence today | Decision needed? |
|---|---|---|---|
| 1 Telemetry | Farm count, monthly recurring revenue (MRR), 12-month growth and revenue charts, server memory, database health and response time | `/platform` operator overview (404 for everyone else) | Health panel: no. MRR: depends on payments |
| 2 Gateways & AI | Paystack and Stripe keys with test/live switch; one platform-wide AI provider (Gemini, OpenAI, Groq, DeepSeek, Anthropic, OpenRouter, Mistral, Ollama, custom OpenAI-compatible) with a test-connection button; SMTP | AI provider choice in env (Anthropic / OpenRouter / OpenAI); mail is configured | More AI providers: no. Payment keys: yes (purchases/licences; keys stay in env, not in the database) |
| 3 Plans & currency | Plan CRUD with quotas (Starter free: 500 birds, 1 house, 2 staff; Pro: 5,000 birds, 10 houses, 10 staff, AI logging, CSV; Enterprise: unlimited, multi-branch, CCTV, SLA); USD base prices with conversion and manual exchange-rate overrides | `/api/plans`, Free/Lite plan decisions, farm currency | Pricing: yes (owner) |
| 4 CMS & white-label | Title, tagline, colours, logo and favicon upload; global announcement banner (info, warning or critical); hero editor; legal and footer links | Fixed official logo and brand | Banner: no. White-label/logo change: yes (brand rule) |
| 5 Tenants | Directory and search, status badges; manual plan upgrade or extension; one-click "Login as Tenant" with a signed session and a purple exit banner; suspend or delete | Farm deletion with typed confirmation; partner/operator access is separate | Impersonation: yes. It conflicts with farm isolation; the safer form is farmer-granted, time-limited, read-only, audited support access |
| 6 Security | Credential rotation (bcrypt), TOTP two-factor, maintenance mode with super-admin bypass | Two-factor and rate limits exist | Maintenance mode: no |

## Part 3 — API directory (41 routes), grouped
- **Admin (6):** CMS, gateways, plans, tenants, manual upgrade, logo upload.
- **Auth (6):** signup, login (with TOTP and rate limit), logout, me, 2FA, reset password.
- **Farm operations (12):** rollup, batches, eggs (hen-day), feeds (FCR), sales, finance, health, housing, inventory, contacts, staff, staff PIN validation.
- **Billing (7):** public invoice payment (with idempotency), checkout, checkout sync, subscription cancel, public plans, Paystack webhook (HMAC-SHA512), Stripe webhook.
- **Enterprise, AI, CCTV and system (10):**
  - enterprise roll-up and workspaces (branches);
  - AI parse (voice/text to logs);
  - CCTV (RTSP);
  - branding, settings, notifications and dispatch;
  - setup and setup test.

**Flockence equivalents:** Flockence has 156 API routes (ROUTE_MAPPING.md), covering operations, health, housing, inventory, suppliers, team, cameras and reports in more depth. AI parse is Quick log (`/api/quick-log`, PR #137), which only proposes and saves through the normal routes.

## Candidate work from this manual
- **No owner decision needed:**
  - more Quick log AI providers, with a test-connection check;
  - platform health panel on `/platform`;
  - maintenance mode with operator bypass;
  - announcement banner.
- **Owner decision first:**
  - payments and webhooks;
  - MRR and manual upgrades;
  - support access in place of impersonation;
  - white-label/CMS;
  - plan quotas and prices.

## Owner decision (2026-12-03, D-12)
Left off: impersonation, white-label branding and landing-page editor, `/setup` installer. Payments: not yet. Remaining candidates: more Quick log AI providers, platform health panel, maintenance mode, announcement banner.
