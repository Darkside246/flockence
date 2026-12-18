# 14 Feature preservation matrix

Directive rule 1 ("do not remove functionality without verification and approval") and §20 "feature preservation".
Every feature in 02 is listed with where it lives today, where it lives after the proposals in 04, 07, 08 and 11, and
how its survival will be checked. **Nothing has been implemented, so no row is "verified retained" yet.** The last column
becomes Verified only after the change ships and the check passes (16 §1).

Legend: **Same** = untouched. **Moved** = same capability, new place or entry. **Merged** = one form or list serves
several doors. **Folded** = still on the page, closed until opened. **Link only** = an alias link goes; the address
still works.

| Features (02) | Today | After | Change | Check that proves it survived |
|---|---|---|---|---|
| F1 Overview | `/` | `/` (11 layout) | Merged (D1–D5) | `tests/overview-layout.test.mjs`, `overview-length.test.mjs`: every tier renders; each removed card's content is reachable from its new home (link test) |
| F2 Record activity | sidebar panel | same, plus prefilled doors | Same | `tests/nav-config.test.mjs` + record-activity form test |
| F3 Daily check | `/operations` | same; advanced readings folded | Folded | Every field still posts: daily-check route DB test with all fields |
| F4 Daily round table | `/`, `/operations` | status strip on `/`, table on `/operations` | Merged (D2) | Same flocks and statuses in both (unit test over the shared data function) |
| F5–F10 Records, harvest, processing, food safety, by-products, transport | `/operations` tabs | same tabs; one tab row; harvest shows next step after save | Folded | Harvest DB tests unchanged; checklist items count unchanged (24) |
| F11–F13 Flocks, start flock, flock numbers | `/batches` | same; start-flock suggestions (06) | Same + suggestions | Existing batch tests; suggestions never prefill silently (06 §6 test) |
| F14 Record mortality on flock page | inline form | opens Record activity prefilled | Merged (05 D1) | Mortality route test unchanged; UI test that the flock page action opens the form with the flock |
| F15 Feed used | inline | same merge | Merged (05 D2) | As F14 |
| F16–F17 Water, weights | daily check, panels | same | Same | Existing tests |
| F18 Houses & pens; `/pens`, `/house` | three addresses | `/housing` linked; the other two redirect | Link only | Redirect test for both old addresses |
| F19 Movements | conditional | same | Same | Nav test (conditional item) |
| F20–F23 Eggs, layer stages, packing, layer detail | `/layers/**` | same | Same | Existing layer tests |
| F24–F25 Planning, trace | pages | same group "Production" | Moved | Nav test |
| F26–F29 Health, treatments, tests, inspections | `/health/**`, `/inspections` | Health with tabs; inspections inside Health | Moved | Every old address still opens; nav test |
| F30–F31 Inventory, suppliers | pages | "Stock & money" | Moved | Nav test |
| F32 Feed products | Settings | same | Same | – |
| F33 Procurement | overview card | Inventory (overview keeps one line) | Moved | Inventory shows days of feed and reorder date (unit test over procurement rules) |
| F34–F38 Feed purchase, expenses, sales, household, finances | `/finances` | same; last-price chips | Same + suggestions | Finance DB tests; chips never save on their own |
| F39–F42 Performance, layer performance, reports, farm data | four pages | "Insights": Performance (layer tab), Reports & exports, Record gaps | Moved / renamed | Old addresses work; exports reachable only from Reports and linked from Settings (R9) |
| F43–F46 Vision, cameras, devices, heat | pages | "Monitoring"; Cameras leaves the bottom bar | Moved | Nav test; bottom bar test updated |
| F47 Briefing and insights | overview, flock page | merged with action queue into Needs attention | Merged (D1) | Every briefing rule still produces a line (its unit tests unchanged) |
| F48 Tasks | folded overview card | list shown, add form on demand | Folded | Task create/complete test |
| F49–F51 Team, account, appearance | pages + Settings sections | Settings lists links with the same names | Moved | Nav test |
| F51 Appearance themes | 8 themes | **owner decision** (09 §2): keep 3, freeze or retire 5 | Possible removal | Not changed without approval; if retired, saved choices map to the nearest kept theme (migration test) |
| F52–F53 Farm setup, guide | pages | guide checklist on overview for new farms | Moved | New-farm overview test |
| F54 Search | pages only | pages + records (same role and pen filters) | Extended | Search test per role: no record outside the person's access (12 §3) |
| F55 Offline | queue + page | same; clear on sign-out | Same + fix (S6) | Offline queue test |
| F56–F59 Oriya link, email, plans, farm deletion | Settings | same | Same | Existing tests |
| F60 Quick log | API + panel | merged with Record activity on screen; API stays | Merged | `/api/quick-log` tests unchanged (capture uses it) |
| F61 Economics scenario | overview | Finances | Moved | Unit test of scenario function unchanged |
| F62 Equipment (model only) | no page | **owner decision**: build or leave | None now | – |
| F63 Design-system page | hidden page | same | Same | – |
| F64 Studio, partners, platform | `/studio/**`, portal host | 18–34 | See 34 | Studio tests (`tests/studio*.mjs`, `tests/portal-host.test.mjs`) |

## Summary

- 64 of 64 features keep their capability. 2 rows need an owner decision before anything changes (F51 themes, F62
  equipment).
- Every old address keeps working; only links to aliases go.
- The proof is the check column, run after each change; until then preservation is **planned, not verified**.
