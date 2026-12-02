# Performance principles (owner standing rule, 2 December 2026)

Every Flockence change follows these rules. Performance is part of the design of each feature, not a clean-up pass.
None of them outranks farm data isolation, security, accuracy or existing behaviour.

**Load what is needed now. Keep what rarely changes. Refresh in the background. Load the rest when asked. Keep farm
records current. Never trade security, function or accuracy for speed.**

## Keep as they are

- The Oriya default theme, every other theme and its colours, typography, layouts and phone behaviour.
- Routes, navigation, sign-in, roles, farm isolation (`runAsFarm` and row security), database integrity, Farm Vision
  behaviour, integrations (Blink, Wyze, Govee, SensorPush, Oriya, WhatsApp) and billing.
- No features removed to raise a score. No fake delays or animations to hide slowness. No redesign hidden in a speed
  change.

## Measure first

- Before changing anything, find where the time goes: the browser, page rendering, the network, the server, the
  database or an outside service (Blink, Wyze, a sensor cloud). Caching does not fix everything.
- Record the time before and after, with a cold and a warm cache. Never claim an improvement that was not measured.
- Targets for public pages: LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1 (75th percentile). Lighthouse mobile ≥ 90 where
  practical, without disabling anything to get there.
- For signed-in pages, track:
  - how soon the page shell can be used
  - how fast pages switch
  - how fast drop-downs open and forms are ready
  - how long tiles take to load
  - API and query times

## Loading order

1. **Straight away:** shell, navigation, theme, headings, main buttons. Never wait on farm data.
2. **The task in hand:** the data the person came for.
3. **Background:** reference lists and supporting numbers.
4. **When asked:** heavy charts, history, reports, rarely used dialogs.

A page never waits on its slowest part. Each section loads, fails and retries on its own. Space is kept for content that
arrives later, so nothing jumps.

## Caching

- Use what the app already has (server components, `fetch` caching, small in-process caches such as the Wyze camera
  list in `lib/wyze-cloud.ts`). Don't add a second caching library.
- **Every cache key includes the farm**, plus the user, role, filter or resource where they matter. Nothing private is
  ever shared between farms, users or partners. Private farm data is never put in a shared or CDN cache, and never in
  browser storage without an approved design.
- Clear only what changed, when it changes (for example, the camera list on Wyze sign-in or disconnect). Clear a
  person's cache on sign-out, farm switch or role change.
- Starting points, to be justified per feature:

  | What | Keep for |
  | --- | --- |
  | Versioned static files | long, immutable |
  | Fixed reference lists | about 24 h |
  | Settings | 5–30 min |
  | Camera and device lists | about 1 min |
  | Dashboard summaries | 15–60 s |
  | History and analytics | 5–30 min |

- These are never served from cache: permissions, sign-in state, payments, and anything that authorises an action.
- **Show the old value, refresh in the background:** for read-only data, show the last good value straight away and
  update it in place. Don't blank a filled tile with a spinner. Say when a value may be out of date (for example,
  "Last read 3 min ago"), and never show cached data as live.

## Forms, drop-downs and tiles

- Load drop-down options once and reuse them. Don't reload them every time a drop-down opens. For long lists:
  - make the drop-down searchable, filtered on the server, with a pause of about 250 ms after typing
  - throw away results from an older search
- Keep what someone has typed when data refreshes. Don't rebuild whole forms.
- Show at once that a button press was received. The server still checks everything and blocks double submissions.
- Show an action as done before the server confirms it only when it can be undone. Never for payments, security
  changes or records with consequences.
- Tiles fetch independently and in parallel, ask the database for counts and totals rather than whole tables, and keep
  a fixed size.

## Server and database

- Only the fields needed, with paging. Look for N+1 queries, repeated settings lookups and missing indexes, and use real
  query plans.
- Run independent work at the same time (for example, the Blink and Wyze camera lists).
- Don't add database calls to every page switch. Keep the row-security check cheap but present (`lib/prisma.ts`).
- Schema changes, indexes and server or infrastructure changes are separate, reviewed changes that the owner applies.

## Code size and the browser

- Split code by page and component, and load heavy or rarely used parts later. Never delay navigation, sign-in, the
  main form controls, or the public page's largest image.
- Remove unused dependencies, and remove unused CSS carefully (themes and conditional states must still be styled).
- Only memoise components where profiling shows it helps.
- Long, immutable caching for hashed static files. `private`/`no-store` for signed-in pages and private APIs. Use
  compression.

## Public website

- Render the public pages on the server so search engines see the content. Size the images (WebP/AVIF, with set
  dimensions) and keep third-party scripts lean. Signed-in farm data is never exposed or indexed.

## Before a change is done

- Typecheck, unit tests and database tests in both modes (CI) pass, and every theme still looks right.
- Check that caches stay isolated: switch farms, sign out, change a role, let a session expire.
- Report what was measured before and after, and what is still slow.

## Consistent spacing

- Every row of buttons has a gap between the buttons. Use `ds-actions` or `actions` (`app/styles/components.css`), or
  a flex row with `gap`. Buttons never sit touching.
