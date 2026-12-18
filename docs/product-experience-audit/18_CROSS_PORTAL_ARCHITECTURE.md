# 18 Cross-portal architecture

Portal directive §3, §17, §25. Baseline: main `e6f64d2` (18 Dec 2026), which includes the portal host (PR #208).

## 1. What exists (Verified)

There are **not three applications**. There is one Next.js app and one PostgreSQL database with three audiences:

| Audience | Where | Sign-in | Data it can reach | Code |
|---|---|---|---|---|
| Farmer | `flockence.com` | farm account (`flockence_session`, 30 days) | its own farm only (code scope + row security) | `app/**` except studio/partners/platform |
| Government and business partners | `/studio` on `flockence.com`, or `PORTAL_URL` (e.g. `portal.flockence.com`) when set | partner account by emailed link (`__Host-flockence_partner`, 8 h, SameSite=Strict) **or** a farm account linked as `PartnerMember` | published figures only, from programmes the farm consented to, through the publishing rules | `app/studio/**`, `app/api/studio/**`, `lib/studio*.{ts,mjs}`, `lib/partner-*.ts`, `lib/portal-host.mjs` |
| Flockence data stewards | `/studio`, `/platform` | farm account with platform administrator rights | all farms (INTERNAL scope, still suppressed); governance, imports, partner management | `lib/platform-access.ts`, `lib/studio.ts` |

"Government portal" and "Business portal" are the **same Studio**, told apart by the partner organisation's `kind`
(`GOVERNMENT`, `STATISTICS`, `RESEARCH`, `PROCESSOR`, `INDUSTRY`; `lib/data-sharing.ts` line 79). There is no
business-specific screen today.

## 2. Data path (Verified)

```
Farmer records (events, daily checks, slaughter)          ← entered once, in the farmer portal
        │  nightly/at write: FlockDayFact (one row per flock and day)   lib/agridata facts (1d)
        ▼
Consent filter: SharingConsent latest per farm and programme, dataset covers the measure   lib/studio.ts loadRows
        ▼
Farm-level rows in server memory (never sent to the browser)
        ▼
runQuery → aggregateFigure: ≥5 farms, no farm >60 %, 90-day delay; complementary suppression   lib/studio-rules.mjs
        ▼
Published figures + reasons for hidden ones → Studio charts, tables, exports (SDMX-style CSV/XLSX)
        ▼
PartnerAccessLog: who, which programme and dataset, how many figures shown and hidden (not the query)
```

"Collect once, validate once, reuse responsibly" is already the design: farmers never enter anything for the Studio.
The weak points are the last three boxes (19 G1–G4, 25 §4).

## 3. Shared foundation: what is shared and what is not

| Layer | Shared today? | Proposal |
|---|---|---|
| Design tokens | No: farmer app tokens and Studio `--st-*` tokens are separate (09 §1) | One role vocabulary, portal-specific values (21 §2). |
| Components | No: `components/ds` (farmer) and `components/studio` | Studio charts, tables and cards become the analytical library (22); farmer pages adopt the table, card and stat card. |
| Metric definitions | Partly: `lib/poultry-metrics.mjs` (farm) and `MEASURES` in `lib/studio-rules.mjs` (Studio) | One registry (24) that both read; Studio measures reference the farm metric they aggregate. |
| Security | Yes: one database, row security, one origin helper (`lib/request-origin`), one rate limiter | Keep; add central origin check (12 S1) and per-query audit (25 §5). |
| Sign-in | Separate by design (farm vs partner identity) | Keep separate. A partner identity must never reach a farm route (already tested in `tests/portal-host.test.mjs`). |

## 4. Analytical workload (directive §25)

**Finding (Verified, 13 PF1):** the Studio reads raw farm-day rows into Node for each query. Recommended, simplest
first, each step only when measured need arrives:

| Step | When | What | Why not more |
|---|---|---|---|
| A | Now (P1) | Push the sums into one grouped SQL query returning **per-farm, per-bucket** totals (the dominance rule needs per-farm values); index `FlockDayFact (farmId, day)` already exists | Removes ~30× rows per month bucket; no new infrastructure |
| B | When a 12-month parish query exceeds 1 s on the VPS | Monthly summary table `FarmMonthFact` (farm, month, parish, production, sums), rebuilt incrementally for changed farm-months | Still one database; rebuild is cheap |
| C | Only if farms reach thousands **and** B is slow | Read replica for the Studio | Paid infrastructure (rule 7) |
| – | Not recommended | Separate warehouse, OLAP engine, streaming | Not justified at today's or foreseeable Barbados scale |

Daily-granularity queries should not be offered to partners at all (19 G1), which also caps the work per query.

## 5. Things that must stay true

1. Farm-level rows never leave the server, in any portal, export or AI call.
2. A portal-specific layout may differ; a definition may not (24 is the only source).
3. Sharing a dashboard never widens what the viewer can see (already true: queries run under the viewer's scopes).
4. Partners never touch the operational tables directly; they reach only the checked query API.
