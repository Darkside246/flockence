# AgriData Intelligence Studio

The Studio is the partner and Government analytics workspace for the AgriData Exchange (Issue #118, "item 5: the partner portal"). It lives at `/studio`, with its own shell, design system and pages. It works fully **without AI**; AI help is optional and can be switched on.

## Status (December 2026)

**Built**
- **Pages:**
  - Overview: KPIs, trend chart, parish map, three analysis rows, and cross-filtering by parish and production type.
  - Data Explorer: measures, ask in words, query builder, filters, comparison, chart switching, table view, definition panel, and save to a dashboard.
  - My Dashboards and the Dashboard Builder: templates, a 12-column grid, add-widget drawer, move by drag and drop or keyboard, five widths, rename, duplicate, delete, undo, reset, preview, save, and save as new.
  - Five topic pages: Poultry Production, Flock Population, Feed and Inputs, Slaughter and Processing, and Farm Geography.
  - Data Catalogue, Data Quality, Publishing and Exports, Audit History, and Help.
- **Themes:** dark (the primary experience), light, and an increase-contrast mode. Responsive from 360px to wide desktop: a drawer below 1024px, 8 columns on tablet, 1 column on phones.

**Who can open it:** platform administrators (Flockence data stewards), and only when `AGRIDATA_ENABLED=on`.

**Not built yet** (see the end of this document): partner sign-in, organisation dashboards, real parish boundaries, prices, imports, ingestion activity, and PDF reports.

## Reference analysis

**Images reviewed** (owner's 30 Nov 2026 set):
- 1–2 Medux: a dark dashboard and its builder. These are the primary references.
- 3 Medux light.
- 4 Estudy.
- 5 Crovex helpdesk.
- 6–7 Dastyle CRM and analytics.
- 8–12 Annex: charts, vector maps, data tables and dashboard.
- 13 Arclon.

**What we took**
- **Medux dark (1):**
  - a slim persistent sidebar with grouped links and a clear active state
  - a 68px top bar with search on the left and the user on the right
  - a large page title, with tools aligned right on the same line
  - raised cards with a dark surface one step lighter than the canvas
  - consistent card headers, with chart controls in the header
  - a segmented control for periods
- **Medux builder (2):** the same shell, with an equal grid of dashed slots, each holding a centred round "+". We used it directly for the builder's empty slots.
- **Medux light (3), Arclon (13) and Dastyle (6–7):**
  - a light theme of white cards on a pale neutral canvas
  - soft two-layer shadows
  - a KPI row with equal cards and a small badge for the change
- **Crovex (5) and Annex charts (8):**
  - restrained grid lines
  - legends below the chart
  - tooltips with the period as the heading
- **Annex datatable (10):** a sticky header, sortable columns, and numbers aligned right.

**What we left out**
- **Radar and decorative 3D charts:** Issue #118 rules them out.
- **Multi-colour donuts with many parts:** a donut is only offered for six parts or fewer, and never for rates.
- **Illustrations (4), social cards (12) and photo cards (12):** they carry no data.
- **Medux's blue:** Flockence's leaf green carries the identity, and blue is one data series.
- **Mislabelled maps:** the "Vector Map" reference (11) labels its maps wrongly ("Canada Map" shows India, "UK Map" shows Australia). It's a warning, not a model.

## Design system (`app/studio/studio.css`)

**Scope:** the system is scoped to `.studio`, so the farm app's seven themes are untouched.
- Every colour, size, radius, shadow and motion value is a `--st-*` token.
- Components never carry their own hex values; the few inline styles use tokens.

**Colour**
- The brief's dark and light palettes, exactly.
- Semantic colours: success, warning, danger, information and neutral.
- Eight chart series.
- Each measure keeps one colour on every chart:
  - live birds: leaf
  - losses: coral
  - loss rate: magenta
  - feed: amber
  - feed per bird: teal
  - slaughtered: blue
  - dressed weight: violet
- Broiler is leaf and Layer is amber.
- Hidden figures are always a hatched pattern, never a colour.

**Type**
- Inter Variable, loaded only on Studio pages through `@fontsource-variable/inter`, the same mechanism as the existing Manrope font, so there are no external requests.
- IBM Plex Mono 400 for identifiers and methodology versions.
- Sizes follow the brief: 28/650 title, 16/600 card heading, 32/650 KPI, 14 body, 12/600 table header.
- Numbers use `tabular-nums lining-nums`.

**Layout**
- A 4px spacing scale.
- 248px sidebar (76px collapsed), 68px top bar, 28px/24px content padding.
- A 12-column grid with a 20px gap.
- Radii: cards 16px, inputs and buttons 10px, chips 8px.
- One card structure everywhere:
  - a 64px header, with title, subtitle and right-aligned tools
  - a body with 24px side padding
  - a footer with coverage, the suppression count and the methodology version

**Depth and motion**
- The brief's two-layer shadows per theme, plus a fine top highlight.
- A subtle forest radial glow behind the page header, and a faint green wash on KPI cards only.
- Motion lasts 140–220ms and respects `prefers-reduced-motion`.

## Architecture

- **Engine:** `lib/studio-rules.mjs`, pure and unit-tested in `tests/studio-rules.test.mjs`. It holds:
  - the approved measures, with unit, definition, level and how each is combined:
    - `SUM`
    - `AVERAGE_LEVEL`: bird-days ÷ days, never added over time
    - `RATIO`: built only from two published figures, and bird-weighted
  - dimensions (parish, production type) and time grains
  - periods and comparisons
  - `runQuery`, which turns farm-level rows into figures. Every figure goes through 1c's `aggregateFigure` (5 farms, 60% dominance, 90-day delay), plus **complementary suppression**: if a total is shown and exactly one part is hidden, a second part is hidden too.
  - chart recommendations
  - the built-in question matcher
  - dashboard validation, so layouts never contain data
  - demo rows
- **Server:** `lib/studio.ts`.
  - **Access:** `studioAccess` (platform administrator, AgriData switched on, rate limit, trusted origin for writes).
  - **Scopes:**
    - INTERNAL: all farms, a steward's dry run, still suppressed.
    - PROGRAMME: only farms whose latest consent covers the measure's 1c dataset, with that programme's rules,
      answered from **protected months** (below), for stewards and partners alike.
    - DEMO: invented rows, cached per period.
  - **Rows:** loaded from `FlockDayFact` (1d) and `SlaughterEvent`, with parish from the farm profile and production type from the flock. Farm-level rows never leave the server.
  - **Audit:** every real query is logged to `PartnerAccessLog` (action `STUDIO_QUERY`): the checked question and the
    counts shown and hidden, never the figures.
- **Protected months** (`lib/studio-protect.mjs`, table `StudioFrozenMonth`, Dec 2026). Hiding figures one question at a
  time let two allowed questions be subtracted to recover a hidden figure (audit 19 G1, tested in
  `docs/product-experience-audit/validation/`). Partners still ask any question at any time, but:
  - each programme month is **frozen** the first time a question needs it after its publication delay: the farm-month
    sums are kept, the rules are applied to every cell of month × parish × production type with all their totals, and
    the quarter and year that month closes. More cells are hidden until no hidden figure, and no hidden group along a
    total, can be solved from everything shown (checked by solving the equations, not by a rule of thumb);
  - a frozen month never changes, so a later answer can't be compared with an earlier one to reveal a correction or a
    farm that joined; a farm that agrees later counts from the next month to be frozen;
  - answers are by whole months (a day range is widened), and are sums of shown cells only: if any part is hidden,
    the whole figure is hidden (`PARTLY_HIDDEN`);
  - one group of farms per sum: a farm counts for bird-days if it shares flock population or mortality, for deaths if
    it shares mortality, for feed if it shares feed, for slaughter if it shares slaughter.
  - Tested by `tests/studio-protect.test.mjs`: the audit's attacks, and a brute-force attacker that solves every answer
    a partner can ask for (it breaks the live engine on the same farms, and fails on protected months).
  - only ACTIVE programmes keep frozen months; a draft is previewed from months frozen in memory, so a preview made
    while consents are still coming in fixes nothing;
  - frozen months keep monthly sums under a keyed pseudonym, never a farm id. A deleted farm's sums stay inside the
    totals already published, unlinked to it;
  - the loss rate is hidden (`INCOMPLETE`) where some farms share live birds but not losses;
  - parish or type values outside the lists count as "Not recorded", so every farm is in exactly one part;
  - freezing yields between months, so other requests keep being served.
  - Known limits: two programmes with overlapping farms can still be compared with each other (keep a partner to one
    programme per dataset, or check overlap when setting one up); late corrections to a frozen month don't reach
    partners; stewards' INTERNAL dry runs use the live engine.
- **API:**
  - `GET /api/studio/meta`
  - `POST /api/studio/query`: a checked query object, never SQL
  - `POST /api/studio/ask`
  - `GET/PUT/DELETE /api/studio/dashboards`
  - `GET /api/studio/governance`
- **AI (optional):** `STUDIO_AI=on` plus a configured provider (the existing Vision provider settings).
  - Only the question and the vocabulary (measure ids, dimension values) are sent, never any figures.
  - The reply must be a query object, which is checked like any other.
  - Without AI, or when AI fails, the built-in matcher answers and says what it understood.
- **Front end:** `components/studio/*`.
  - Hand-drawn SVG charts (no chart library, matching the rest of Flockence): time charts, horizontal bars, donut, heatmap, a parish map drawn from real boundaries, sparklines and tables.
  - Charts are loaded with `next/dynamic`.
  - Below-the-fold widgets only query once they near the screen (IntersectionObserver).
  - Skeletons match each widget's size.
  - Answers are kept per page visit, never across users.
- **Saved dashboards:** stored per steward in the steward's farm settings (`STUDIO_DASHBOARDS::<userId>`), as layouts and queries only. Partner and organisation dashboards need a proper table, below.
- **Tests:**
  - `tests/studio-rules.test.mjs` (unit)
  - `tests/studio.db.mjs` (database, both CI modes)
  - `tests/studio-visual.mjs`: CI screenshots at 1440, 1600, 1280, 1024, 768, 390 and 360 wide, in both themes, failing on overflow or page errors.

## Accessibility

- **Keyboard:** everything is a native button, link or input. Focus rings use the brand colour.
  - Charts take focus, and the arrow keys walk the periods with a tooltip.
  - The parish map's tiles are buttons.
  - The builder moves widgets with buttons, as well as drag and drop.
- **Alternatives to the charts:** every chart has a text summary for screen readers and a table view. Hidden figures say why, in words.
- **Not colour alone:** dashed comparison lines, hatched hidden figures, legend toggles, and FACT/CALCULATED badges.
- **Readability:** increase contrast, resizable text (rem and px only, no fixed heights on text), and reduced motion.

## Official statistics (`/studio/official`)

Published national figures sit apart from participants' figures and are always labelled OFFICIAL with their source and licence. Examples: Barbados Statistical Service trade (HS-coded imports), FAOSTAT livestock, WITS / UN Comtrade.

- **Import:** a steward downloads the template and copies the published figures into it.
  - Columns, SDMX style: `TIME_PERIOD`, `SERIES_CODE`, `SERIES_LABEL`, `MEASURE`, `UNIT`, `OBS_VALUE`, plus optional `REF_AREA`, `PARTNER_AREA`, `OBS_STATUS` and `NOTE`.
  - The steward uploads the file with a source code, a dataset code, a title, the licence notice and a link.
- **All-or-nothing:** one bad row and nothing is imported. Every problem is listed with its line number (`lib/official-stats-rules.mjs`).
- **Statistical Service licence:** the BSS Open Licence Agreement allows commercial reuse with its notice, and forbids implying endorsement. The notice goes in the licence field and appears under every chart and in every export.
- **Removal:** deleting an import removes its figures (`OfficialImport` → `OfficialObservation`, cascade).
- **Not built:** reading the Statistical Service's Excel files directly. It needs one of their files to map the layout; until then, their figures are copied into the template.

## Partner sign-in

- **Granting access:** a steward links a person's existing Flockence account (by email) to a partner organisation (`PartnerMember`), as Analyst (explore and save dashboards) or Viewer (read and export).
- **What a partner sees:**
  - only the organisation's ACTIVE programmes, and only while the organisation is ACTIVE, plus demo data
  - never the all-farms dry run, governance pages, imports or partner management
- **Enforcement:** the scope is re-checked on every query (`allowedScope` in `lib/studio.ts`), and every partner query is logged with the organisation's name.
- **Revoking:** a revoked membership keeps its row for the record.
- **Not built:** partner self-sign-up without a farm account, and organisation-wide shared dashboards. Both are next steps if wanted.

Migration: `ops/postgres/add-official-and-partners.sql` (server-wide tables, no farm data).

## Decisions that need the owner

1. **Partner and Government sign-in.** Built (#120 branch): stewards link existing Flockence accounts to partner organisations. Self-sign-up for partners without a farm account is still open.
2. **Organisation and shared dashboards.** These need a `StudioDashboard` table with an owner and sharing, which is also a schema change. Sharing a layout must never grant data access, and the design already re-checks every figure on view.
3. **Survey-accurate parish boundaries.** The map now draws the real parish outlines from geoBoundaries (CC BY 2.5, traced from a Wikimedia Commons map, boundary year 2005; `lib/barbados-parishes.ts`, credited on the map). They're right for a parish map but not survey-grade. For legal or planning precision, ask the Lands and Surveys Department for a licence to its digitised boundaries (the AmeriGEOSS copy has no licence attached) and regenerate the file from it.
4. **Turning on AI help** (`STUDIO_AI=on`). Questions go to the configured AI provider; no figures are sent.
5. **Prices, imports and official statistics.** These are not shown until an authorised source and a legal and competition review exist.

## Remaining work

- Partner sign-in and organisation dashboards (after decisions 1–2).
- Cross-filtering beyond the Overview page.
- Drill-down below the parish level: not allowed under the current disclosure rules.
- A printable report view beyond the browser print, and a PDF export.
- An ingestion activity page, once there are import jobs.
- Table virtualisation, if the result tables ever exceed 500 rows. Today the largest is 11 parishes × 36 months.
