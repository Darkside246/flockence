import test from "node:test";
import assert from "node:assert/strict";

import { buildSetupGuide, LEARNING_NOTE, SETUP_STEPS, setupGuideEmail, setupGuideWhatsAppText } from "../lib/setup-guide-rules.mjs";

test("an empty farm has every required step to do and the first three as next", () => {
  const g = buildSetupGuide({ hasFlock: false, housesSetUp: false, feedSizesKnown: false });
  assert.equal(g.doneCount, 0);
  assert.equal(g.total, SETUP_STEPS.filter((s) => !s.optional).length);
  assert.deepEqual(g.next, ["FLOCK", "HOUSE", "FEED_SIZES"]);
});

test("optional steps are never counted in the total and come last in next", () => {
  const state = Object.fromEntries(SETUP_STEPS.filter((s) => !s.optional).map((s) => [s.state, true]));
  const g = buildSetupGuide({ ...state, whatsappLinked: false, teamInvited: false });
  assert.equal(g.doneCount, g.total);
  assert.deepEqual(g.next, ["WHATSAPP", "TEAM"]);
});

test("an unknown state is shown as null (not done, not failed), and waits behind steps that can be done now", () => {
  const g = buildSetupGuide({ hasFlock: true, housesSetUp: true, feedSizesKnown: true, stockCounted: false, purchasesRecorded: true, dailyRecent: null });
  assert.equal(g.steps.find((s) => s.id === "DAILY").done, null);
  assert.equal(g.next[0], "STOCK_COUNT");
  assert.ok(g.next.includes("DAILY"));
});

test("WhatsApp text: bold title, ticks, next steps with links, the learning note and the guide command", () => {
  const g = buildSetupGuide({ hasFlock: true });
  const t = setupGuideWhatsAppText(g, "Oriya Farm", "https://flockence.com");
  assert.match(t, /^\*Getting the most out of Flockence: Oriya Farm\*/);
  assert.match(t, /✅ Add your flock/);
  assert.match(t, /https:\/\/flockence\.com\/housing/);
  assert.ok(t.includes(LEARNING_NOTE));
  assert.match(t, /Reply "guide"/);
  assert.doesNotMatch(setupGuideWhatsAppText(g, "X", null), /https?:\/\//);
});

test("email escapes the farm name and links each step into the app", () => {
  const g = buildSetupGuide({});
  const m = setupGuideEmail(g, "<b>Bad & Co</b>", "https://flockence.com");
  assert.equal(m.subject, "Getting the most out of Flockence");
  assert.ok(!m.html.includes("<b>Bad"));
  assert.ok(m.html.includes("&lt;b&gt;Bad &amp; Co"));
  assert.ok(m.html.includes('href="https://flockence.com/batches"'));
  assert.ok(m.text.includes("To do"));
});

test("the guide never says waste is assumed and keeps breed optional", () => {
  const all = SETUP_STEPS.map((s) => [s.why, ...s.how].join(" ")).join(" ");
  assert.match(all, /never assume/i);
  assert.match(all, /not known/i);
});

test("hidden steps are neither shown nor counted", () => {
  const all = buildSetupGuide({});
  const g = buildSetupGuide({}, { hidden: ["STOCK_COUNT"] });
  assert.ok(!g.steps.some((s) => s.id === "STOCK_COUNT"));
  assert.equal(g.total, all.total - 1);
});

test("the WhatsApp text and the email point to Guide & help", () => {
  const g = buildSetupGuide({});
  assert.match(setupGuideWhatsAppText(g, "F", "https://flockence.com"), /https:\/\/flockence\.com\/guide/);
  const m = setupGuideEmail(g, "F", "https://flockence.com");
  assert.ok(m.text.includes("https://flockence.com/guide") && m.html.includes('href="https://flockence.com/guide"'));
});

test("every guide step and help topic links to a page that exists", async () => {
  const { existsSync } = await import("node:fs");
  const { HELP_GROUPS, HELP_TOPICS } = await import("../lib/help-topics.mjs");
  const page = (where) => new URL(`../app${where.split("#")[0]}/page.tsx`, import.meta.url);
  for (const s of SETUP_STEPS) assert.ok(existsSync(page(s.where)), "no page for " + s.where);
  assert.equal(new Set(HELP_TOPICS.map((t) => t.id)).size, HELP_TOPICS.length);
  for (const t of HELP_TOPICS) {
    assert.ok(existsSync(page(t.where)), "no page for " + t.where);
    assert.ok(HELP_GROUPS.includes(t.group), t.id);
    assert.ok(t.steps.length > 0 && t.q.endsWith("?"), t.id);
  }
  assert.ok(HELP_GROUPS.every((g) => HELP_TOPICS.some((t) => t.group === g)), "an empty help group");
});
