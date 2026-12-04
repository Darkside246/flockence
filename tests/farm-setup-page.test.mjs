// Directive §49, third slice: the first-run farm setup wizard on the design system's card, fields and actions, with the
// way back to Settings. Steps, limits, validation, saving and the owner/manager rule are unchanged.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const page = read("app/farm-setup/page.tsx");
const css = read("app/farm-setup/setup.css");

test("the wizard is built from the design system: card with head, body and foot, ds fields, grids and actions", () => {
  assert.match(page, /<form className="ds-card setup-panel" onSubmit=\{next\}>/);
  assert.match(page, /<div className="ds-card-head"><ol className="setup-stages" aria-label="Setup steps">/);
  assert.match(page, /<div className="ds-card-foot setup-foot">/);
  assert.doesNotMatch(page, /<label>/, "every text field is a ds-field");
  assert.doesNotMatch(page, /setup-pen-grid|setup-text-button|setup-banner|className="card /);
  assert.match(page, /<dl className="ds-data setup-summary">/);
  assert.doesNotMatch(css, /var\(--(primary|primary-soft|line|line-strong|ink|muted|surface-solid|surface-soft|danger|shadow)\)/, "only ds tokens");
});

test("a header like the other administration pages, and the way back to Settings › Farm profile", () => {
  assert.match(page, /<header className="topbar">.*<h1>Set up your farm<\/h1>/);
  assert.match(page, /<SettingsBackLink path="\/farm-setup" \/>/);
  assert.match(read("app/settings/page.tsx"), /href="\/farm-setup"/);
});

test("loading, failure and restricted states use the shared state styles and keep Try again", () => {
  assert.match(page, /aria-busy="true"/);
  assert.match(page, /className="ds-skeleton"/);
  assert.match(page, /owner \? "ds-error" : "ds-empty"/);
  assert.match(page, /Only the farm owner can set up or change the farm profile\./);
  assert.match(page, />Try again<\/button>/);
});

test("steps, limits, saving and the access rule are unchanged", () => {
  assert.match(page, /const stages = \["Your farm", "Location", "Housing", "Flocks", "Review"\];/);
  assert.equal((page.match(/length >= 30/g) || []).length, 3, "30 pens (add, duplicate) and 30 flocks");
  assert.match(page, /Enter a farm name and choose a production type\./);
  assert.match(page, /void save\(step === 4 \? "finish" : "draft", step < 4\);/);
  for (const text of ["Back", "Save and continue later", "Duplicate pen", "Remove pen", "Add a pen", "Remove flock", "Add a flock", "Clear location"]) {
    assert.match(page, new RegExp(">" + text + "</button>"), text);
  }
  assert.match(read("app/api/farm-setup/route.ts"), /currentUserOrRoleResponse\(request, \["OWNER", "MANAGER"\]\)/);
});
