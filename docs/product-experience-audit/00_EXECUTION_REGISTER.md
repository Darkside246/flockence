# 00 Execution register

Live register for the Master Product Transformation, Premium UI/UX, Intelligent Architecture and Agricultural
Workflow Optimization directive (owner, 18 December 2026). It builds on the audit already in this folder (directive
of 17 December) and does not repeat it. Updated each working session.

## 1. Where each requested deliverable lives

The new directive numbers its documents 00–27. Numbers 01–34 are already used here, so new documents take new
numbers and this table maps them.

| Directive asks for | Here | Status |
|---|---|---|
| 00 Execution register | this file | started 18 Dec |
| 01–17 audit, UX, data flow, suggestions, workflow, navigation, design system, benchmark, dashboard, security, performance and accessibility, preservation, roadmap, testing, summary | 01–17 | done 17–18 Dec (PR #207) |
| 18 Caribbean agricultural research | 35 (planned) | not started: needs sourced research, nothing will be stated without a source |
| 19 Species lifecycle architecture | 36 (planned) | not started; builds on `docs/data-foundation/FARM_DATA_CATALOGUE.md` on main |
| 20 Adaptive experience | 37 (planned) | partly covered by 06 and 08; prototype screens 2 and 21 show the idea |
| 21 Connected farm monitoring | 38 (planned) | prototype screen 20 shows freshness and "monitoring only" |
| 22 Metronic / Vuexy analysis | 32 §6 | done 18 Dec |
| 23 Mockup evaluation | 39 | done 18 Dec |
| 24 Glossary | 09 §4 | exists; to be extended with species words when 36 is written |
| 25 Before / after | 40 (planned) | **blocked**: "before" screenshots need a signed-in session on a real or test farm |
| 26 ADR register | README decision log | in use |
| 27 Release and rollback | `docs/DEPLOY_RELEASE.md` | exists |
| Interactive mockups, 3 directions, 24 screens | `mockups/flockence-premium/` | done 18 Dec |
| Working prototype on the specified visual foundation, 8 workflows, 7 widths | `mockups/flockence-premium/index.html`, doc 41 | done 18 Dec; waiting on owner approval |

## 2. Phases

| Phase | What | Status |
|---|---|---|
| 1 Discovery | Repository, app, archives, docs | Done (01, 02, 32 §6). Archives inspected without unpacking |
| 2 Audit | UX, redundancy, data flow | Done (03–05) |
| 3 Research | Caribbean, species, adaptive, connected | Open (35–38 planned) |
| 4 Architecture | Navigation, suggestions, workflows | Done for poultry (06–08); species waits for 36 |
| 5 Design system | Tokens, components | 09 and 21 done; directive tokens checked for contrast (32 §6) |
| 6 Mockups | Three directions | Done |
| 7 Prototype | Recommended direction, 24 screens | Done, checked at three widths |
| **8 Approval checkpoint** | Owner chooses direction and order | **Waiting for the owner** |
| 9+ Implementation | Page by page behind flags | Not started. Only an uncommitted button-token slice exists (`feature/premium-design-tokens`), kept for after approval |

## 3. Decisions taken in this round

| Date | Decision | By |
|---|---|---|
| 18 Dec | No dark software; one clear light look. The "keep Poultry, one dark, one high-contrast" themes plan is withdrawn | owner |
| 18 Dec | High contrast and large text become display settings, not colour themes (prototype screen 21) | audit, for approval |
| 18 Dec | Directive colour tokens adopted with two changes: accent `#829A89` never used for text (3.03:1); form fields outlined in `#7A8A80` (3.64:1) not the card border | audit, for approval |
| 18 Dec | Metronic and Vuexy used for principles only; nothing copied, neither archive unpacked | audit (owner's rule) |
| 18 Dec | Direction C recommended (39 §2) | audit, for approval |

## 4. Blockers and open questions

- **Approval of Direction C** and of the order in 39 §5.
- **Themes.** The app has 8 selectable themes. Direction C replaces their look. Removing any needs the owner's yes
  (rule 1); the proposal is to keep the setting and map every theme to the new light look for one release, then
  remove the setting.
- **Before screenshots (40)** need a signed-in browser on flockence.com or a test farm.
- **Species research (35, 36)** must cite sources; no vaccination schedules, treatment protocols or withdrawal
  periods will be written as fact.
- **No farmer has tried the prototype.** A short task test with a few farmers on the prototype is proposed before building (16 lists the scenarios; none has been run with users).

## 5. Not done, and why

- No production change, no database change, no deployment.
- Live release `89c718e`; `main` at `51f3a63` waits for the owner's release commands.
