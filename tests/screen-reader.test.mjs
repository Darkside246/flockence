// Directive §56 (WCAG 2.2 AA): messages a screen reader hears, tabs that answer to arrow keys, focus that the phone's
// bars never hide, and visible focus. Field names and contrast are in accessibility.test.mjs and theme-contrast.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { nextTabIndex, tabListKeys } from "../lib/tab-keys.mjs";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const walk = (dir) => readdirSync(new URL(dir, root)).flatMap((f) => {
  const p = dir + "/" + f;
  if (statSync(new URL(p, root)).isDirectory()) return f === "api" || f === "studio" ? [] : walk(p);
  return p.endsWith(".tsx") ? [p] : [];
});
const SOURCES = [...walk("app"), ...walk("components")];

test("arrow keys, Home and End move between tabs, wrapping round", () => {
  assert.equal(nextTabIndex("ArrowRight", 0, 3), 1);
  assert.equal(nextTabIndex("ArrowRight", 2, 3), 0);
  assert.equal(nextTabIndex("ArrowLeft", 0, 3), 2);
  assert.equal(nextTabIndex("Home", 2, 3), 0);
  assert.equal(nextTabIndex("End", 0, 3), 2);
  assert.equal(nextTabIndex("Enter", 0, 3), -1, "other keys are left alone");
  assert.equal(nextTabIndex("ArrowRight", 0, 0), -1);
});

test("the key handler focuses and chooses the next tab, skipping disabled ones", () => {
  const log = [];
  const tab = (name, disabled = false) => ({ name, disabled, getAttribute: () => null, focus: () => log.push("focus " + name), click: () => log.push("click " + name) });
  const [a, b, c] = [tab("a"), tab("b", true), tab("c")];
  let prevented = false;
  tabListKeys({ key: "ArrowRight", target: a, currentTarget: { querySelectorAll: () => [a, b, c] }, preventDefault: () => { prevented = true; } });
  assert.deepEqual(log, ["focus c", "click c"]);
  assert.equal(prevented, true);
});

test("every tab list in the app answers to the keys", () => {
  let lists = 0;
  for (const path of SOURCES) for (const m of read(path).matchAll(/<\w+ [^>]*role="tablist"[^>]*>/g)) {
    lists++;
    assert.match(m[0], /onKeyDown=\{tabListKeys\}/, path);
  }
  assert.ok(lists >= 10, lists + " tab lists");
});

test("save and error messages are announced: shown messages carry role status or alert", () => {
  for (const path of SOURCES) {
    const src = read(path);
    for (const m of src.matchAll(/<span className="notice">\{(\w+)\}/g)) assert.fail(`${path}: notice {${m[1]}} is not announced`);
  }
  assert.match(read("app/batches/page.tsx"), /\{error&&<div className="card empty" role="alert">/);
  assert.match(read("app/inventory/page.tsx"), /\{message&&<section className="section card" role="status">/);
  assert.match(read("components/layer-planning.tsx"), /\{error && <div className="ds-error" role="alert">/);
  assert.match(read("app/vision/page.tsx"), /<span className="notice" role="status">\{moneyish\(message\)\}/);
});

test("focus is never hidden under the phone's title bar, bottom bar or Record button (2.4.11)", () => {
  const shell = read("app/styles/shell.css");
  assert.match(shell, /html \{ scroll-padding-top: calc\(52px \+ var\(--space-3\)\); scroll-padding-bottom: calc\(var\(--bottom-bar-h\)/);
  assert.doesNotMatch(shell, /quicklog-fab/, "Record activity sits in the bottom bar, so the bar's own padding covers it");
  assert.match(shell, /\.shell \.topbar \{\s*position: sticky; top: 0;[^}]*min-height: 52px/, "the 52px matches the title bar");
});

test("visible focus everywhere, and reduced motion respected", () => {
  const base = read("app/styles/base.css");
  assert.match(base, /:is\(a, button, input, select, textarea, summary, \[tabindex\]\):focus-visible \{/);
  assert.match(base, /@media \(prefers-reduced-motion: reduce\) \{\s*\*, \*::before, \*::after \{[^}]*transition-duration: \.01ms !important; animation-duration: \.01ms !important;/);
});
