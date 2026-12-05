// Directive §52: "Do not trigger duplicate submission." A double tap or a second Enter while a form is saving must not
// send the record twice; the button shows it is saving.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createSubmitGate } from "../lib/submit-once.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const event = () => { const e = { prevented: 0, preventDefault() { e.prevented++; } }; return e; };

test("a second submit while the first is saving is ignored, and its page reload prevented", async () => {
  const states = [];
  const gate = createSubmitGate((b) => states.push(b));
  let sent = 0, finish;
  const save = gate.wrap(async (e) => { e.preventDefault(); sent++; await new Promise((r) => { finish = r; }); });
  const first = save(event());
  const second = event();
  await save(second);
  assert.equal(sent, 1, "only one request");
  assert.equal(second.prevented, 1, "the ignored submit does not reload the page");
  assert.equal(gate.busy, true);
  finish(); await first;
  assert.equal(gate.busy, false);
  assert.deepEqual(states, [true, false]);
  const again = save(event());
  assert.equal(sent, 2, "after it finishes, the form can be used again");
  finish(); await again;
});

test("a failed save frees the form, so the farmer can try again", async () => {
  const gate = createSubmitGate();
  const save = gate.wrap(async () => { throw new Error("offline"); });
  await assert.rejects(save(event()), /offline/);
  assert.equal(gate.busy, false);
});

const GUARDED = ["app/finances/page.tsx", "app/inventory/page.tsx", "app/operations/page.tsx", "components/feed-settings.tsx", "app/batches/page.tsx",
  "app/health/page.tsx", "app/health/tests/page.tsx", "app/health/treatments/page.tsx", "components/daily-flock-check-form.tsx",
  "components/manure-panel.tsx", "components/processing-pack.tsx", "components/task-panel.tsx"];

test("every form that saves records on these pages goes through the guard, and its button waits", () => {
  for (const path of GUARDED) {
    const src = read(path);
    const forms = [...src.matchAll(/<form\b[^]*?onSubmit=\{([^]{0,14})/g)].map((m) => m[1]);
    assert.ok(forms.length, path);
    for (const start of forms) assert.ok(start.startsWith("submitOnce("), `${path}: a form submits without the guard (${start})`);
    assert.match(src, /useSubmitOnce\(\)/, path);
    const buttons = (src.match(/disabled=\{formBusy/g) || []).length;
    assert.ok(buttons >= forms.length, `${path}: ${forms.length} forms, ${buttons} waiting buttons`);
  }
});
