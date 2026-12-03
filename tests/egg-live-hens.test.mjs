// Owner decision D-17 (KI-15): the live hens on an egg collection come from the flock ledger, never from the form.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ledgerHensOnDate } from "../lib/egg-live-hens.mjs";

test("the ledger's live birds on the date are the hens", () => {
  assert.deepEqual(ledgerHensOnDate({ balance: { ok: true, live: 480 } }, "2026-11-20"), { ok: true, live: 480 });
});

test("records that do not add up mean 'not known', never 0, and the farmer is told what to fix", () => {
  const r = ledgerHensOnDate({ balance: { ok: false, live: null, error: "More birds lost than were placed." } }, "2026-11-20");
  assert.equal(r.ok, false);
  assert.match(r.error, /do not add up on 2026-11-20/);
  assert.match(r.error, /Correct the flock's records/);
  assert.match(r.error, /More birds lost than were placed/);
});

test("no hens, or no flock, is refused", () => {
  assert.match(ledgerHensOnDate({ balance: { ok: true, live: 0 } }, "2026-11-20").error, /no live hens on 2026-11-20/);
  assert.equal(ledgerHensOnDate(null).error, "Flock not found.");
});

test("the route stores the ledger figure, and the form shows it without an input", () => {
  const route = readFileSync(new URL("../app/api/egg-collections/route.ts", import.meta.url), "utf8");
  assert.match(route, /validateEggCollectionInput\(\{ \.\.\.input, liveHens: hens\.live \}\)/);
  assert.match(route, /const liveHens = lockedHens\.live;/, "read again under the flock lock");
  const page = readFileSync(new URL("../app/layers/page.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(page, /setLiveHensOnDate\(event\.target\.value\)/, "no typed hen count");
  assert.doesNotMatch(page, /liveHens: number\(liveHensOnDate\)/, "the form does not send a hen count");
  assert.match(page, /<output aria-live="polite">/);
});
