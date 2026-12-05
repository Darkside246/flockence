# Shared page parts (directive §51–§54)

Phase 5c, 2026-12-03. One component for each visual job, all built on the design-system classes in `app/styles/components.css` (`ds-*`) and the app's native `<dialog className="ui-dialog">`. Directive §51 says a page should not build its own version of something that exists here.

## In `components/ds` (import from `@/components/ds`)

| Component | Use it for | Notes |
|---|---|---|
| `PageHeader` | A page's title, one-line description and main actions | Actions sit in `ds-actions`, so buttons have a gap. |
| `EmptyState` | Nothing recorded yet | Says what is missing and offers the one action that fills it. `role="status"`. |
| `ErrorState` | A load or save failed | `role="alert"`, with an optional "Try again". |
| `FormField` | Any labelled input, select or textarea | Visible label, the **unit beside the control**, a hint, and an error. The control is wired to them with `aria-describedby` and `aria-invalid`. |
| `DataTable` | Any table of records | Caption, `scope` headers, right-aligned numeric columns, "—" for a missing value (read as "Not known"), an empty state instead of an empty table, an optional totals row (`footer`), and a keyboard-scrollable region on small screens. |
| `Drawer` | A short, focused form or detail | The native dialog docked to the side: focus stays inside, Escape closes, focus returns to the opener. Full width on phones. |

## In `lib/ds-format.mjs`

| Function | Rule |
|---|---|
| `formatNumber(value, { unit, digits })` | Grouped digits and the unit after the value. A missing value shows "—", never 0. |
| `formatDate(value)` | "3 Dec 2026", the date format the farm pages already use. |
| `isNotKnown(value)` | `null`, `undefined`, a non-finite number or "—". A real 0 is a known value. |

## Pilot
The Farm data page (`app/farm-data/page.tsx`) uses `DataTable` for all three of its tables, plus `EmptyState` and `ErrorState`.

## Still to do (later slices)
- Move other pages to these parts one at a time, each with a visual check on flockence.com.
- From the rest of the §51 list:
  - existing CSS with no shared component yet: MetricCard (`ds-kpi`), Tabs (`ds-tabs`), FilterBar (`ds-filters`), LoadingSkeleton (`ds-skeleton`);
  - not built: ConfirmDialog (`components/type-to-confirm.tsx` exists), Toast, Pagination;
  - ChartContainer: `components/studio/charts.tsx` is the chart approach (§54).
