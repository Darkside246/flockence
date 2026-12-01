import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_RULES, METHODOLOGY_VERSION, aggregateFigure, cleanDatasets, consentCovers, programmeRules, publicationAllowed } from "../lib/publishing-rules.mjs";

const now = new Date("2026-12-01T00:00:00Z");
const period = { metric: "live_birds", unit: "birds", periodStart: "2026-07-01", periodEnd: "2026-07-31", now };
const farms = (values) => values.map((value, i) => ({ farmId: "f" + i, value }));

test("a figure from 5+ farms with no dominant farm is published, labelled participants, with its method", () => {
  const f = aggregateFigure({ ...period, contributions: farms([100, 120, 90, 110, 80]) });
  assert.equal(f.published, true);
  assert.equal(f.value, 500);
  assert.equal(f.label, "PARTICIPANTS");
  assert.equal(f.methodologyVersion, METHODOLOGY_VERSION);
  assert.equal(f.contributingFarms, 5);
});

test("fewer than 5 farms: suppressed, no value", () => {
  const f = aggregateFigure({ ...period, contributions: farms([100, 120, 90, 110]) });
  assert.equal(f.published, false);
  assert.equal(f.value, null);
  assert.equal(f.reason, "TOO_FEW_FARMS");
});

test("one farm above 60% of the total: suppressed, so a large producer cannot be read back", () => {
  const f = aggregateFigure({ ...period, contributions: farms([10000, 100, 100, 100, 100, 100]) });
  assert.equal(f.reason, "DOMINANT_FARM");
  assert.equal(f.value, null);
});

test("several rows of one farm count as one farm", () => {
  const f = aggregateFigure({ ...period, contributions: [...farms([100, 100, 100, 100]), { farmId: "f0", value: 50 }] });
  assert.equal(f.contributingFarms, 4);
  assert.equal(f.reason, "TOO_FEW_FARMS");
});

test("missing values are never zero: they are counted apart and do not make up the farm count", () => {
  const f = aggregateFigure({ ...period, contributions: [...farms([100, 120, 90, 110]), { farmId: "x", value: null }, { farmId: "y", value: "n/a" }] });
  assert.equal(f.contributingFarms, 4);
  assert.equal(f.farmsWithoutData, 2);
  assert.equal(f.published, false);
});

test("a recent period waits for the publication delay", () => {
  const f = aggregateFigure({ ...period, periodStart: "2026-11-01", periodEnd: "2026-11-30", contributions: farms([1, 1, 1, 1, 1]) });
  assert.equal(f.reason, "DELAY");
  assert.equal(publicationAllowed("2026-07-31", now).allowed, true);
  assert.equal(publicationAllowed("2026-11-30", now).from, "2027-02-28");
});

test("a programme can tighten the rules but never loosen them below the floor", () => {
  assert.deepEqual(programmeRules({ minFarms: 2, dominanceShare: 0.95, publicationDelayDays: 7 }), { minFarms: 3, dominanceShare: 0.8, publicationDelayDays: 30 });
  assert.deepEqual(programmeRules({ minFarms: 10, dominanceShare: 0.4, publicationDelayDays: 180 }), { minFarms: 10, dominanceShare: 0.4, publicationDelayDays: 180 });
  assert.deepEqual(programmeRules(), DEFAULT_RULES);
});

test("consent covers only the datasets granted, while it is current", () => {
  const consent = { datasets: cleanDatasets(["FLOCK_POPULATION", "MORTALITY", "MORTALITY", "BANK_DETAILS"]), grantedAt: "2026-11-01T00:00:00Z", expiresAt: "2027-11-01T00:00:00Z", withdrawnAt: null };
  assert.deepEqual(consent.datasets, ["FLOCK_POPULATION", "MORTALITY"]);
  assert.equal(consentCovers(consent, "MORTALITY", now), true);
  assert.equal(consentCovers(consent, "SALES_PRICES", now), false);
  assert.equal(consentCovers({ ...consent, withdrawnAt: "2026-11-20T00:00:00Z" }, "MORTALITY", now), false);
  assert.equal(consentCovers({ ...consent, expiresAt: "2026-11-30T00:00:00Z" }, "MORTALITY", now), false);
  assert.equal(consentCovers(null, "MORTALITY", now), false);
});
