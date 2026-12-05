// Phase 12 / directive §26: backtest the feed forecast that Feed buying uses, on real feed records. READ-ONLY: it only
// reads flocks and feed records, writes nothing, and prints error figures (no farm names, no personal data).
//
// Run on the server, as the application user, from the release checkout:
//   node scripts/backtest-feed.mjs                 every farm, each on its own and all together
//   node scripts/backtest-feed.mjs --farm <id>     one farm
//   node scripts/backtest-feed.mjs --json          the full result as JSON
//
// Feed buying forecasts a flock's feed need as its last 7 days of feed put out (less feed taken back) ÷ 7 × days
// ahead. This replays each flock's records and compares that, "recorded days only" and "use trend" with the feed
// actually recorded over the next 7 and 14 days (only where every day ahead has a record).
import { PrismaClient } from "@prisma/client";
import { backtestFeed, FEED_BACKTEST_VERSION } from "../lib/feed-backtest.mjs";

const args = process.argv.slice(2);
const farmArg = args.includes("--farm") ? args[args.indexOf("--farm") + 1] : null;
const asJson = args.includes("--json");

const db = new PrismaClient();
try {
  const batches = await db.batch.findMany({
    where: farmArg ? { farmId: farmArg } : {},
    select: { id: true, farmId: true, productionType: true, species: true, feedUsage: { select: { date: true, quantityKg: true, returnedKg: true } } },
  });
  const byFarm = new Map();
  for (const b of batches) {
    // Same rule as app/api/procurement: a layer flock is LAYER by production type, or by species when the type is blank.
    const production = b.productionType === "LAYER" || (b.productionType == null && String(b.species).toUpperCase() === "LAYER") ? "LAYER" : "BROILER";
    const records = b.feedUsage.map((u) => ({ date: u.date.toISOString().slice(0, 10), kg: Number(u.quantityKg) - Number(u.returnedKg ?? 0) }));
    if (!byFarm.has(b.farmId)) byFarm.set(b.farmId, []);
    byFarm.get(b.farmId).push({ id: b.id, production, records });
  }
  const farms = [...byFarm].map(([farmId, flocks]) => ({ farm: farmId.slice(0, 8), ...backtestFeed(flocks) }));
  const all = backtestFeed([...byFarm.values()].flat());
  const result = { version: FEED_BACKTEST_VERSION, ranAt: new Date().toISOString(), all, farms };
  if (asJson) console.log(JSON.stringify(result, null, 2));
  else {
    const name = { current: "Feed buying today", recordedDays: "Recorded days only", trend: "Use trend" };
    const show = (title, r) => {
      console.log(`\n${title}: ${r.flocks} flocks, ${r.flocksUsed} with complete stretches of feed records`);
      for (const [group, methods] of Object.entries(r.groups)) {
        console.log(`  ${group} ahead`);
        for (const [m, s] of Object.entries(methods)) if (s) console.log(`    ${name[m].padEnd(20)} ${s.mapePct}% average error, ${s.biasPct > 0 ? "+" : ""}${s.biasPct}% on average, short by over 10% in ${s.shortByOver10Pct}% of ${s.cases} cases`);
      }
      if (r.gaps.cases) console.log(`  After a week with unrecorded days (${r.gaps.cases} cases): Feed buying today ${r.gaps.current.biasPct}% on average, recorded days only ${r.gaps.recordedDays?.biasPct ?? "—"}%`);
      console.log("  " + r.verdict.text);
    };
    console.log(`Feed forecast backtest (${FEED_BACKTEST_VERSION}), ${result.ranAt}`);
    show("All farms together", all);
    for (const f of farms) show(`Farm ${f.farm}…`, f);
  }
} finally {
  await db.$disconnect();
}
