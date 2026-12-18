# Flockence product experience audit

Audit-first review of the whole Flockence application, in answer to the Master Product Experience, Architecture and
Intelligent Workflow Optimization Directive (owner, 17 December 2026). The directive's §23 asks for discovery, audit,
research and planning first; **nothing in the application is changed by this folder**. Implementation starts only after
the owner approves the roadmap (15_IMPLEMENTATION_ROADMAP.md).

Baseline: `main` at `7389e79` (17 December 2026). Live on flockence.com: `89c718e` (12 December 2026).

Every finding is marked as one of:

- **Verified**: seen in the code, a test, a CI run or a screenshot, with the reference given.
- **Observed**: seen in a rendered screenshot of the seeded test farm (CI theme review), not on a real farm.
- **Estimate**: an expert judgement, not measured with users.
- **Assumption**: taken as true for planning; to be confirmed.

The documents are numbered as the directive asks (§21). Earlier audits this builds on, and does not repeat, are listed
in 01_REPOSITORY_MAP.md §9.
