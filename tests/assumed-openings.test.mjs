import test from "node:test";
import assert from "node:assert/strict";
import { birdDays, birdDaysDetail, feederConsumption, feedOnHand, perBirdDay, storeBalance } from "../lib/farm-engine.mjs";
import { weeklyHenDay } from "../lib/layer-planning.mjs";

// Inventory fix 9: a value that is not known is never counted as zero.

test("store with no count: bought − put out + taken back, flagged as an assumed empty start", () => {
  const s = storeBalance({
    purchases: [{ feedType: "Starter", kg: 500, at: "2026-11-01" }],
    usage: [{ feedType: "starter ", issuedKg: 120, returnedKg: 5, at: "2026-11-03" }],
  });
  assert.equal(s.inStoreKg, 385);
  assert.equal(s.openingAssumed, true);
  assert.deepEqual(s.uncountedFeeds, ["Starter"]);
});

test("store with a count: starts from the latest count of that feed and only adds what came after", () => {
  const s = storeBalance({
    purchases: [{ feedType: "Starter", kg: 500, at: "2026-11-01" }, { feedType: "Starter", kg: 250, at: "2026-11-12" }],
    usage: [{ feedType: "Starter", issuedKg: 100, at: "2026-11-05" }, { feedType: "Starter", issuedKg: 40, at: "2026-11-11" }],
    counts: [{ feedType: "Starter", kg: 300, at: "2026-11-08T10:00:00Z" }, { feedType: "Starter", kg: 380, at: "2026-11-10T10:00:00Z" }],
  });
  assert.equal(s.inStoreKg, 590); // 380 counted + 250 bought − 40 put out after the latest count
  assert.equal(s.openingAssumed, false);
  assert.equal(s.feeds[0].countedOn, "2026-11-10");
});

test("one counted feed and one not: the total is given and the uncounted feed is named", () => {
  const s = storeBalance({
    purchases: [{ feedType: "Grower", kg: 200, at: "2026-11-01" }],
    counts: [{ feedType: "Starter", kg: 75, at: "2026-11-02" }],
  });
  assert.equal(s.inStoreKg, 275);
  assert.deepEqual(s.uncountedFeeds, ["Grower"]);
  assert.deepEqual(s.countedFeeds, ["Starter"]);
});

test("feed on hand uses the count-based store figure, and below zero is unknown, not zero", () => {
  assert.deepEqual(feedOnHand({ boughtKg: 0, issuedKg: 50, returnedKg: 0, inStoreKg: 120 }), { onHandKg: 120, problem: null });
  const r = feedOnHand({ boughtKg: 0, issuedKg: 50, returnedKg: 0, inStoreKg: -10 });
  assert.equal(r.onHandKg, null);
  assert.match(r.problem, /below zero/);
  assert.equal(feedOnHand({ boughtKg: 100, issuedKg: 40, returnedKg: 0 }).onHandKg, 60); // older callers unchanged
});

test("bird-days: a day with an unknown count makes the total unknown, and the detail says how many days", () => {
  const pop = [{ live: 100 }, { live: null }, { live: 98 }];
  assert.equal(birdDays(pop), null);
  assert.deepEqual(birdDaysDetail(pop), { birdDays: 198, knownDays: 2, unknownDays: 1 });
  assert.equal(perBirdDay(30, birdDays(pop)), null);
  assert.equal(birdDays([{ live: 100 }, { live: 98 }]), 198);
});

test("hen-day %: days with no hen count are left out of eggs and hen-days, never counted as zero hens", () => {
  const today = "2026-12-07T12:00:00Z";
  const rows = [
    { date: "2026-12-05T08:00:00Z", totalEggs: 90, liveHens: 100 },
    { date: "2026-12-06T08:00:00Z", totalEggs: 92, liveHens: null },
  ];
  const week = weeklyHenDay(rows, today, 1)[0];
  assert.equal(week.rate, 90); // 90 eggs ÷ 100 hen-days, not 182 ÷ 100
  assert.equal(week.daysLeftOut, 1);
  assert.equal(week.eggs, 182);
  assert.equal(weeklyHenDay([{ date: "2026-12-06T08:00:00Z", totalEggs: 92, liveHens: null }], today, 1)[0].rate, null);
});

test("feeders: a period that starts after the flock's first feed has an unknown opening unless it was weighed", () => {
  const days = [{ date: "2026-12-02", issuedKg: 50, leftoverKg: 10 }];
  assert.equal(feederConsumption(days).days[0].eatenKg, 40); // first feed: empty feeders
  assert.equal(feederConsumption(days, { openingKnown: false }).days[0].status, "MISSING");
  assert.equal(feederConsumption(days, { openingKg: 8, openingKnown: true }).days[0].eatenKg, 48);
});
