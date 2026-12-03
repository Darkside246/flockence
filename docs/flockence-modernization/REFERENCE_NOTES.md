# Reference materials: what was read and what is taken

Read on 3 December 2026 as **private references**. Each archive was extracted into its own new, empty folder outside the repository, checked for unsafe paths first, and only its documents were read. No script was run and no dependency was installed. **Nothing from these packages (code, CSS, fonts, images, icons, sample data) is copied into Flockence** (DECISIONS D-04).

## Vuexy build pack (`vuexy-build-pack.zip`, 8 files)

A design study written for Oriya from a Vuexy v10.11.1 archive. Its own safety note records that the source zip carried a third-party archive comment (provenance unconfirmed) and that Vuexy's CSS, images and design are under the Envato licence (an Extended licence is needed for a paid SaaS).

Taken as principles: every colour is a named semantic role and themes only change role values (Flockence already works this way in `app/theme-system.css`); 4 px spacing scale; sidebar 240–260 px, collapsed 72–80 px, top bar 56–64 px; command-palette search; one data-table pattern (toolbar, filters, sort, server pagination, loading/empty/no-results/error states, phone card fallback); status always carries a word, never colour alone; 4 elevation steps; `:focus-visible` rings; reduced-motion support; split sign-in layout with the brand panel hidden on phones.

Not taken: Oriya branding and purple/magenta palette, WhatsApp-specific requirements, its per-phase owner-approval rule (superseded by directive §78, within D-01), demo images from third-party hosts.

## Metronic handoff (`Metronic-Claude-Comprehensive-Handoff.zip`, 692 entries)

A handoff about a Metronic 9.5.0 archive plus an AI-generated dashboard mockup. Its security notes record that the original archive contained a redirect to a third-party "nulled" script site and that the starter sources have unresolved imports. It is not a licensed vendor download and not a runnable kit.

Taken as principles: flat application screens with fine borders and minimal shadows; compact labels (12–14 px) and controls; disciplined 16–24 px gaps; KPI row of equal cards with stable number baselines; a shared grid where chart and table column spans line up; muted table headers, thin dividers, right-aligned money, compact status badges, predictable row menus; one chart dependency at most.

Not taken: any reference source text, catalogues of vendor components, fixture data, the blue commerce palette, the "sample data" dashboard content.

## Flockence Field interactive mockup (`Flockence_Interactive_Mockup.html`)

Owner's visual direction. Confirms the §34 palette (forest `#153D2D`, green `#28754D`, gold `#C89A46`, canvas `#F5F7F3`, ink `#203029`, muted `#617166`, soft `#E5EFE6`; its line colour `#DFE7DF` differs slightly from the directive's `#DDE5DD`), the split-screen sign-in with the headline "One farm. One connected intelligence.", a "Record activity" drawer, a Guided view toggle and the nine-workspace navigation. Its figures are illustrative and are not imported. It loads its photo from Unsplash at run time; Flockence must not hot-link external images (self-host a licensed or owner-supplied photo, as `public/brand/CREDITS.md` already does).

## Potri (public documentation only)

Read: the usage, administration and super-admin guides on potri.turnsaas.com, plus the owner's screenshots. No sign-in (D-03). Useful patterns: a staff role that sees only operational logging in a simplified mobile view; daily forms default the date and pick batch and pen; mortality updates the live count automatically and raises an alert; vaccination programmes as templates applied to a batch; invoice "pending verification" for bank transfers; multi-branch switcher without signing out. Things Flockence already does more carefully: hen-day on live hens from a ledger rather than a typed count; feed eaten only when leftovers are weighed; AI suggestions stay proposals. Potri's own screenshots show inconsistencies to avoid (mixed currency symbols on one finance page, oscillating revenue charts drawn from sparse data, "+100 %" trends without a base period).

## Livestock Management System

Not yet read (public CodeCanyon preview). Directive interest: supplier list structure and transaction presentation. Planned for Phase 10 (Inventory & supplies).

## PFMS Platform Master Manual (owner-supplied, 2026-12-03)

Condensed in `reference/PFMS_PLATFORM_MANUAL.md`: setup wizard, six super-admin tabs, 41-route API list, each compared with Flockence and marked "safe to build" or "owner decision" (§78). Patterns only.
