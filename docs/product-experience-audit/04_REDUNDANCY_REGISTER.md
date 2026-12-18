# 04 Redundancy register

Every place where the farmer portal repeats a control, a fact or a label. Evidence is the CI capture of `7389e79`
(03) and the code. "Keep" means the repetition is deliberate and useful; nothing here is removed without approval.

| # | What repeats | Where (evidence) | Why it exists | Verdict | Proposal |
|---|---|---|---|---|---|
| R1 | Six record actions (New batch, Record mortality, Add feed, Record sale, Record eggs, Pack eggs) | Overview hero; Overview "Quick action hub"; sidebar "Record activity" (screenshot `desktop-poultry-dashboard`) | Phase 3 hero plus an older hub kept for parity | Consolidate | Keep the hero row and Record activity; remove the Quick action hub card (its six links stay reachable from both). |
| R2 | "Daily check missing" per flock | Action queue, "What matters right now", Daily farm round table (same screenshot) | Three components built in different phases, each correct alone | Consolidate | One list in Needs attention; the round table keeps the per-flock status column only. |
| R3 | Live birds | Key figures, Production panels, Records at a glance chart | Different granularity (farm, type, chart) | Simplify | Key figures once; Production panels keep per-type numbers; drop the "Records at a glance" bar of live birds. |
| R4 | Mortality % | Key figures and the Mortality monitor ring | Monitor came before the key figures | Consolidate | Keep the key figure with its trend; the ring moves to Performance. |
| R5 | Recording a death | Record activity, daily check, flock page form, Flock numbers, quick log, offline page, WhatsApp capture | Many doors for a daily fact | Keep the doors, one form (05 D1) | Flock page "Record mortality" opens Record activity prefilled; remove the inline form. |
| R6 | Recording feed put out | daily check, Feed used, Record activity, quick log | As R5 | One form (05 D2) | As R5. |
| R7 | "By-products" and "Transport" tabs | both rows of Daily round tabs on the harvest view (`desktop-poultry-daily-round-harvest`) | Second row added for harvest sub-sections | Simplify | One row; harvest sub-sections become in-page anchors. |
| R8 | Team, devices, cameras, account | Sidebar destinations **and** Settings sections ("Team & permissions", "Devices & plan", "Camera connections", "Account & security") | Settings links to the full pages | Keep, rename | Settings lists them as links with the same names as the sidebar. |
| R9 | Exports | Reports page and Settings → "Farm data exports" | Two historic entry points | Consolidate | Reports owns exports; Settings links there. |
| R10 | Procurement (days of feed, reorder) | Overview "Feed and money" and Inventory | Overview teaser | Keep on Inventory; the overview shows one line with a link. |
| R11 | Economics scenario | Overview "Feed and money" | Early dashboard widget | Relocate to Finances. |
| R12 | `/pens`, `/house`, `/housing` | Same page, three addresses (identical metrics in 03 §1) | Old links | Keep redirects; link only `/housing`. |
| R13 | "Batch" vs "Flock" | about 83 screen texts say Batch; navigation says Flocks | Model name leaks into labels | Rename in screen text only; database names stay. |
| R14 | "Economic profit" vs "Sales less costs" | Overview vs Finances | Two authors | One term, defined in the glossary (09 §4). |
| R15 | Bedding as an expense category and as a bedding purchase | `app/finances/page.tsx`, bedding route | Older expense list | Remove "Bedding" from suggestions; old expenses unchanged (05 D4). |
| R16 | House temperature copied into a health observation | `app/api/daily-flock-check/route.ts` | Health history needed it | Read in place; stop the copy after a reviewed migration (05 D5). |
| R17 | Brand line and search label | sidebar vs phone drawer (03 #1) | Two shell components | One string each. |

**Not redundant (checked and kept):** transport events vs transport expense (kept apart so money is not counted
twice, D-16); the daily check and Record activity (different jobs: one pass per flock vs one event anywhere);
Performance vs Layer performance (different production types).
