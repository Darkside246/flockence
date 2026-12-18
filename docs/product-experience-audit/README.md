# Flockence product experience audit

Audit-first review of the whole Flockence application, in answer to the Master Product Experience, Architecture and
Intelligent Workflow Optimization Directive (owner, 17 December 2026), extended by the Government and Business Portal
Enterprise Intelligence Directive (owner, 17 December 2026). Both directives ask for discovery, audit, research and
planning first; **nothing in the application is changed by this folder**. Implementation starts only after the owner
approves the roadmaps (15 for the farmer portal, 34 for the portals). Start with **17_EXECUTIVE_SUMMARY.md**.

Baselines: farmer portal `main` at `7389e79` (17 December 2026); Studio and portal host `main` at `e6f64d2`
(18 December 2026, includes PR #208). Live on flockence.com: `89c718e` (12 December 2026).

Every finding is marked as one of:

- **Verified**: seen in the code, a test, a CI run, a measurement or a screenshot, with the reference given.
- **Observed**: seen in a rendered screenshot of the seeded test farm (CI theme review), not on a real farm.
- **Estimate**: an expert judgement, not measured with users.
- **Assumption**: taken as true for planning; to be confirmed.

## Documents

| Farmer portal (directive 1) | Government and business portals (directive 2) |
|---|---|
| 01 Repository map | 18 Cross-portal architecture |
| 02 Feature inventory | 19 Government portal audit (**P0: G1**) |
| 03 Page-by-page UX audit | 20 Business portal audit |
| 04 Redundancy register | 21 Enterprise design system |
| 05 Data flow architecture | 22 Analytical component library |
| 06 Intelligent suggestion system | 23 Geographic intelligence |
| 07 Workflow optimisation | 24 Statistical metric registry |
| 08 Navigation architecture | 25 Data governance framework |
| 09 Flockence design system | 26 Data quality framework |
| 10 Premium software benchmark | 27 Forecasting architecture |
| 11 Dashboard redesign | 28 Analytical workbench |
| 12 Security and privacy review | 29 Reporting architecture |
| 13 Performance and accessibility | 30 Statistical validation |
| 14 Feature preservation matrix | 31 Portal wireframes |
| 15 Implementation roadmap | 32 Reference design analysis |
| 16 Testing and validation | 33 Cross-portal security tests |
| 17 Executive summary | 34 Enterprise implementation roadmap |

Premium redesign round (directive of 18 December): **00_EXECUTION_REGISTER.md** maps that directive's numbering to
this folder; **39_MOCKUP_EVALUATION.md** compares three directions and recommends C; 32 §6 covers Metronic and Vuexy.
**Current prototype for approval:** `mockups/flockence-premium/index.html`, built on the specified visual foundation; review and screenshots in **41_VISUAL_FOUNDATION_REVIEW.md**.
Earlier prototypes (history): `directions.html` and `prototype.html` (invented data, nothing saved).

Also here: `mockups/government-portal.html` (visual prototype, invented figures, labelled) and `validation/` (the
scripts behind 13 M5 and 30, run against a checkout of the app with synthetic rows only).

Earlier audits this builds on, and does not repeat, are listed in 01_REPOSITORY_MAP.md §9.

## Decision log

| Date | Decision | By |
|---|---|---|
| 17 Dec | Audit first; no implementation before approval | owner (directive) |
| 17 Dec | Government portal on its own address (`PORTAL_URL`), built as PR #208 | owner |
| 18 Dec | Portal white and premium, then with Flockence colour (green and gold), not black | owner |
| 18 Dec | PR #208 merged (`e6f64d2`), not released | owner |
| 18 Dec | Vuexy template archive not unpacked or copied; build pack used for principles only | audit (owner's rule) |
| 18 Dec | Gate 0 approved. Partners must pull data any time, so no quarterly releases: protected months instead (PR #209) | owner |
| 18 Dec | E0.4: viewers keep every page they have. Since PR #209 every partner answer is protected, so G5 is a role-meaning question, not privacy. Built only the T8 part: another organisation's scope gets 403 and is logged (PR #210) | owner |
| 18 Dec | No dark software: one clear light look; the "Poultry, one dark, one high-contrast" plan withdrawn | owner |
| 18 Dec | Direction C (balanced operational premium) recommended; waiting for approval before any build (00, 39) | audit |
