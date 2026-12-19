// Directive §55: Flockence on a phone in a poultry house. Touch targets fit a gloved finger, typing does not zoom the
// page, the keyboard does not hide a dialog's Save button, the page does not scroll sideways, and the farmer is told
// plainly when the phone is offline.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OFFLINE_MESSAGE } from "../lib/connection.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("touch screens get 44px targets, the small buttons included", () => {
  const tokens = read("app/styles/tokens.css");
  assert.match(tokens, /--control-h-touch: 44px/);
  assert.match(tokens, /@media \(pointer: coarse\), \(max-width: 760px\) \{\s*:root, html\[data-density\] \{ --control-h: var\(--control-h-touch\)/);
  assert.match(tokens, /@media \(pointer: coarse\) \{\s*:root, html\[data-density\] \{ --control-h-sm: var\(--control-h-touch\); \}/);
});

test("fields are 16px on a phone so typing never zooms the page", () => {
  assert.match(read("app/styles/base.css"), /@media \(pointer: coarse\), \(max-width: 760px\) \{\s*input:not\(\[type="checkbox"\]\)[^{]*, select, textarea \{ font-size: 16px; \}/);
});

test("the keyboard shrinks the page, and dialogs fit the space that is left", () => {
  assert.match(read("app/layout.tsx"), /interactiveWidget: "resizes-content"/);
  assert.match(read("app/farm-records.css"), /dialog\.ui-dialog \{[^}]*max-height: calc\(100dvh - 24px\)[^}]*overflow: auto/);
  assert.match(read("app/styles/components.css"), /dialog\.ui-dialog\.ui-drawer \{[^}]*max-height: 100dvh/);
});

test("nothing widens the page: media is contained, long words wrap, wide layouts fold to one column", () => {
  const base = read("app/styles/base.css");
  assert.match(base, /img, svg, video, canvas, iframe \{ max-width: 100%; \}/);
  assert.match(base, /:is\(p, li, dd, td, th, label, \.muted, small\) \{ overflow-wrap: anywhere; \}/);
  const components = read("app/styles/components.css");
  for (const layout of ["flocks-layout", "layers-layout", "resource-layout"]) {
    assert.match(components, new RegExp(`\\.${layout} \\{[^}]*minmax\\(320px`), layout);
    assert.match(components, new RegExp(`\\.${layout}[^{]*\\{ grid-template-columns: minmax\\(0, 1fr\\); \\}`), layout + " folds on small screens");
  }
  assert.match(read("app/styles/vision-layout.css"), /\.vision-check \{ grid-template-columns: minmax\(0, 1fr\); \}/);
});

test("the layer pages' figures are real tables that scroll inside their own region, not 880px grids", () => {
  for (const path of ["app/layers/page.tsx", "app/layers/performance/page.tsx"]) {
    const src = read(path);
    assert.doesNotMatch(src, /layer-trend-table-(head|row)|layer-performance-row/, path);
    assert.match(src, /<div className="ds-table-wrap layer-trend-table" role="region" aria-label="Laying rate by day" tabIndex=\{0\}>/, path);
    assert.match(src, /<th scope="row">\{formatDate\(day\.date\)\}<\/th>/, path);
  }
  assert.match(read("app/layers/performance/page.tsx"), /aria-label="Layer flocks compared"[^]*<th scope="col" className="num">Hen-day<\/th>/);
  assert.doesNotMatch(read("app/styles/components.css"), /min-width: 880px/);
});

test("offline: one plain notice on every page, in words, announced, never covering content", () => {
  const notice = read("components/offline-notice.tsx");
  assert.match(notice, /useSyncExternalStore\(subscribe, \(\) => navigator\.onLine, \(\) => true\)/, "online until the browser says otherwise");
  assert.match(notice, /role="status"><strong>No connection\.<\/strong> \{OFFLINE_MESSAGE\}/);
  assert.match(OFFLINE_MESSAGE, /daily flock check is kept on this phone/);
  assert.match(read("components/daily-flock-check-form.tsx"), /waiting to send/, "the daily check really does queue offline");
  assert.match(read("app/layout.tsx"), /<OfflineNotice \/>/);
  const shell = read("app/styles/shell.css");
  assert.match(shell, /\.offline-notice \{ margin: 0; padding/);
  assert.doesNotMatch(shell.slice(shell.indexOf(".offline-notice {")), /\.offline-notice \{[^}]*position: *(fixed|sticky)/);
});
