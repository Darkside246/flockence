# 08 Navigation architecture

## 1. Today (Verified, `lib/nav-config.mjs`)

Ten workspaces, 21 destinations, three conditional (layers, AgriData movements, team). Phone bottom bar: Dash, Cameras,
Flocks, Record, Houses, Search, More. 34 pages are reached only from inside other pages. Search jumps to pages, not to
records.

## 2. Problems

| # | Problem | Evidence |
|---|---|---|
| N1 | Ten group headings for 21 links: many groups hold one item (Overview, Daily operations, Health & biosecurity, Business & finances). Headings cost a line each on a phone drawer. | sidebar screenshot |
| N2 | The most frequent task (daily round) is not on the phone bottom bar; Cameras is. | `BOTTOM_BAR` |
| N3 | "How is the farm doing" is split over Performance, Layer performance, Reports and Farm data. | 02 F39–F42 |
| N4 | Setup lives in two places (Settings sections and sidebar items with other names). | 04 R8 |
| N5 | The guide is the last item under Settings & administration. | 03 #29 |
| N6 | Search finds pages only. Farmers look for a flock, a customer or a supplier by name. | `components/nav.tsx` |

## 3. Proposal (for approval)

```
Today            (Overview)                       ← bottom bar
Daily round                                       ← bottom bar
Flocks           Flocks · Houses & pens · Movements*      ← bottom bar
Production       Eggs* · Packing* · Planning · Trace
Health           Health (cases, treatments, tests, inspections inside)
Stock & money    Inventory · Suppliers · Finances
Insights         Performance (with Layer performance as a tab*) · Reports & exports · Record gaps
Monitoring       Farm Vision · Cameras · Devices                ← Cameras moves off the bottom bar
Settings         Farm · Team* · Account · Appearance · Guide
```
`*` shown only when it applies, as today. Phone bottom bar: **Today · Daily round · Record · Flocks · More**.

- 9 groups instead of 10, and single-item groups become plain links (no heading).
- Nothing loses its address; every existing URL keeps working (the nav test already checks every destination).
- Search (N6) adds flocks, houses, customers, suppliers and products, filtered by the same role and pen rules as the
  pages (12 §3). Records only, never figures.

## 4. Risks

Muscle memory: owners who use Cameras from the bottom bar lose one tap. Mitigation: Cameras stays first in More, and
the change is announced once. Tests in `tests/nav-config.test.mjs` match labels and must be updated with the change.
