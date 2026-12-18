# 25 Data governance framework

Portal directive §17, §24. **This is not legal advice.** It sets out what the code does, what the law appears to
require from public summaries, and the questions a Barbados lawyer must answer before any partner receives figures.

## 1. Legal context (Observed from secondary sources, 18 Dec 2026)

| Point | What sources say | Source |
|---|---|---|
| Law | Data Protection Act, 2019-29 | Barbados Parliament bill page; dig.watch |
| In force | 31 March 2021 by proclamation, **except** the registration of data controllers and processors, which awaits a further proclamation; no source found confirms that one has been issued | DataGuidance overview (Oct 2023); barbadosdigital.com |
| Regulator | Data Protection Commissioner, appointed from 15 July 2021 | DLA Piper; gov.bb Data Protection Commission page |
| Model | Modelled on the EU GDPR: principles including lawfulness, purpose limitation, minimisation, accuracy, storage limitation, security | DataGuidance; dig.watch |

Only search summaries were read, not the Act itself. **Counsel must read the Act** and confirm every point.

**Why it applies to farm data:** many Barbados poultry farms are run by one person or a family. A farm's records then
relate to an identifiable living individual and are personal data, even when they are about birds and feed. Figures
that pass the rules in 19 (after the G1 fix) are intended to be anonymous; that judgement also needs counsel.

## 2. Roles (proposed, to confirm with counsel)

| Activity | Flockence's role (proposed) | Basis to confirm |
|---|---|---|
| Keeping a farm's own records for the farm | processor for the farm (or controller for its own service data) | terms of service |
| Building published figures for a programme | controller for that processing | farm's consent per programme (exists: `SharingConsent`) |
| Steward dry run over all farms (19 G6) | controller | **unclear**: farms were not asked; legitimate interest or service improvement must be argued, or the dry run limited to consenting farms |
| Partner using published figures | partner is controller of what it receives | data-sharing agreement (`agreementRef` on the partner) |

## 3. Decisions the owner and counsel must make

| # | Question | Today (Verified) | Options |
|---|---|---|---|
| D1 | Does a new consent cover a farm's **past** records? | Yes, silently (19 G2) | (a) say so on the consent screen; (b) count only days from `grantedAt`; recommend (b) as the default with (a) as an opt-in choice |
| D2 | May stewards run all-farm dry runs? | Yes (19 G6) | limit to consenting farms; or keep with a stated purpose in the privacy notice |
| D3 | Are business partners (processors, industry) a different purpose? | Consent is per programme, so yes in practice | make partner kind visible on the consent screen |
| D4 | Retention of `PartnerAccessLog` and query logs | No limit | 6 years for audit, then delete (to confirm) |
| D5 | Withdrawal: are figures already published withdrawn? | Future queries exclude the farm; past exports stay with the partner | state this in the consent text |
| D6 | Thresholds (5 farms, 60 %, 90 days) | Defaults in code, "never weaker than 3 / 80 % / 30" | document the risk assessment (§4); do not change numbers without it |
| D7 | Is the registration duty in force? | – | counsel to check the Official Gazette |

## 4. Threshold risk assessment (directive: do not pick numbers without one)

What the 5-farm, 60 % and 90-day rules protect against, and what they do not, given the threat model:

| Threat | Covered by the rules? | Gap |
|---|---|---|
| A single cell revealing one farm | yes: ≥ 5 farms, no farm > 60 % | 60 % still lets a farm's value be bounded closely when the other four are small; statistical offices often use 2 farms > 85 % or a p % rule. Measure on real data before changing. |
| Differencing across queries | **no** (19 G1, Verified) | protected months (19 §4, PR #209) + audit (§5) |
| Informed respondent (a processor knows its suppliers) | no | business programme rules (20 B1) |
| Current market information | yes: 90-day delay | – |
| Repeated small changes over time (tracking one farm's entry or exit) | partly | quarterly figures for business partners; minimum 3 months between first publication of a new parish cell |

The assessment cannot be finished without the real distribution of farm sizes per parish (blocker: no production data
access in this audit). Method: on a copy, count for each parish and quarter how many cells pass, and how close the
largest farm's share is to the limit; record the result here before any partner is given access.

## 5. Controls to add

1. Protected months with suppression decided across all cells and totals (19 §4), checked by 33 T1–T3 (PR #209).
2. Store the checked query with each `PartnerAccessLog` row, plus a daily review list of people with unusual query
   counts (the log already has actor and time).
3. A per-person query budget per day for partners (rate limit exists; budget is per day, not per 15 minutes).
4. Exports carry the methodology version, data scope and the PARTICIPANTS label (`TIDY_COLUMNS`, today) plus the programme,
   partner's name and date (to add), so a leaked file can be traced.
5. Nightly fact rebuild for all farms (19 G4) with a "facts as of" date.
6. Field-level minimisation: programmes receive measures, never farm names, parishes of single farms or free text.

## 6. Ownership and provenance

The farm owns its records. Facts are derived and rebuilt from records (`lib/analytics.ts`); figures are derived from
facts under a methodology version. Every published figure can be traced back to: measure, methodology version,
programme, period, contributing farm count, and the fact version. Imported official statistics keep their source,
dataset code and licence text (`OfficialImport`).
