// Directive §49, last slice: the Studio's own not-found and error states, the internal design-system page as a live
// reference built from the shared parts, and Settings links drawn as buttons (not as empty action tiles).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("the Studio has its own not-found and error pages, in the Studio's design system and inside its shell", () => {
  assert.ok(existsSync(new URL("../app/studio/not-found.tsx", import.meta.url)));
  const error = read("app/studio/error.tsx");
  assert.match(error, /^"use client";/);
  assert.match(error, /onClick=\{reset\}>Try again<\/button>/);
  assert.doesNotMatch(error, /error\.message|stack/, "no technical detail shown");
  assert.match(read("components/studio/page-state.tsx"), /className="st-card st-page-state"/);
  assert.match(read("app/studio/topic/[id]/page.tsx"), /if \(!topic\) return <StudioPageState/);
  const shell = read("components/studio/studio-shell.tsx");
  assert.match(shell, /<h1 className="st-gate-title">/);
  assert.match(shell, /gate\.status === 401 \|\| gate\.status === 403/, "the gate's access rule is unchanged");
});

test("the design-system page renders the real shared parts and the real theme list, with no hard-coded theme colours", () => {
  const page = read("app/design-system/page.tsx");
  assert.match(page, /from "@\/components\/ds"/);
  for (const part of ["<PageHeader", "<DataTable", "<FormField", "<EmptyState", "<ErrorState", "className=\"ds-kpi\"", "className=\"ds-chip ok\""]) assert.ok(page.includes(part), part);
  assert.match(page, /themes\.map\(/);
  assert.doesNotMatch(page, /#[0-9A-Fa-f]{6}\b/, "colours come from the theme");
  assert.match(page, /<SettingsBackLink path="\/design-system" \/>/);
  assert.doesNotMatch(read("app/styles/base.css"), /theme-matrix|sample-tile/, "the old matrix styles are gone");
});

test("Settings links are buttons, not empty action tiles", () => {
  const settings = read("app/settings/page.tsx");
  assert.doesNotMatch(settings, /className="action"/);
  assert.match(settings, /<Link href="\/reports" className="button">Farm data exports<\/Link>/);
});
