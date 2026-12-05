// Directive §49, Settings and remaining pages: the Settings sections grouped into panels with the access rule unchanged,
// a way back from the administration pages, and not-found, error and restricted-access pages in the same design.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { SETTINGS_SECTIONS, SETTINGS_GROUPS, EVERYONE_SECTIONS, SETTINGS_PAGES, visibleSettingsSections, visibleSettingsGroups, settingsSectionFor, settingsSectionLabel } from "../lib/settings-workspace.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const keys = (rows) => rows.map(([key]) => key);

test("every section is in exactly one panel, and every section the page renders is listed", () => {
  const grouped = SETTINGS_GROUPS.flatMap((g) => g.sections);
  assert.deepEqual([...grouped].sort(), keys(SETTINGS_SECTIONS).sort());
  assert.equal(new Set(grouped).size, grouped.length);
  const page = read("app/settings/page.tsx");
  const rendered = [...new Set([...page.matchAll(/section === "([a-z]+)"/g)].map((m) => m[1]))];
  assert.deepEqual(rendered.sort(), keys(SETTINGS_SECTIONS).sort(), "no control left without a section");
  assert.match(page, /const sections = SETTINGS_SECTIONS;/);
});

test("access is the rule Settings already had: owners see everything, others their own four", () => {
  assert.deepEqual(EVERYONE_SECTIONS, ["account", "appearance", "team", "storage"]);
  assert.deepEqual(keys(visibleSettingsSections("OWNER")), keys(SETTINGS_SECTIONS));
  for (const role of ["MANAGER", "WORKER", "READ_ONLY", undefined, null]) {
    assert.deepEqual(keys(visibleSettingsSections(role)).sort(), [...EVERYONE_SECTIONS].sort(), String(role));
  }
  const page = read("app/settings/page.tsx");
  assert.match(page, /const editable = user\?\.role === "OWNER";/, "saving stays owner-only");
  assert.doesNotMatch(page, /\["account", "appearance", "team", "storage"\]\.includes/, "one copy of the rule");
});

test("panels for each role, with empty panels left out", () => {
  assert.deepEqual(visibleSettingsGroups("OWNER").map((g) => [g.label, keys(g.sections)]), [
    ["You", ["account", "appearance", "storage"]],
    ["Farm", ["farm", "operations", "team"]],
    ["Connections", ["devices", "cameras", "email"]],
  ]);
  assert.deepEqual(visibleSettingsGroups("WORKER").map((g) => [g.label, keys(g.sections)]), [
    ["You", ["account", "appearance", "storage"]],
    ["Farm", ["team"]],
  ]);
});

test("the administration pages lead back to their Settings section", () => {
  for (const { path, section } of SETTINGS_PAGES) {
    const file = "app" + path + "/page.tsx";
    assert.ok(existsSync(new URL("../" + file, import.meta.url)), file);
    assert.match(read(file), new RegExp(`<SettingsBackLink path="${path}" />`), file);
    assert.equal(settingsSectionFor(path), section);
    assert.ok(settingsSectionLabel(section));
    assert.match(read("app/settings/page.tsx"), new RegExp(`href="${path}"`), `Settings links to ${path}`);
  }
  assert.equal(settingsSectionFor("/finances"), null);
});

test("not-found, error and restricted-access pages use the design system and leak nothing", () => {
  assert.match(read("app/not-found.tsx"), /<PageState kicker="Not found"/);
  const error = read("app/error.tsx");
  assert.match(error, /^"use client";/, "Next.js needs the error boundary on the client");
  assert.match(error, /onClick=\{\(\) => reset\(\)\}/);
  assert.doesNotMatch(error, /error\.(message|stack)/, "no technical detail shown");
  const states = read("components/page-states.tsx");
  assert.match(states, /className="ds-empty"/);
  assert.match(read("app/farm-data/page.tsx"), /<RestrictedAccess title="Owners and supervisors only">/);
  assert.match(read("app/farm-data/page.tsx"), /const allowed = session\?\.role === "OWNER" \|\| session\?\.role === "MANAGER";/, "the rule itself is unchanged");
});
