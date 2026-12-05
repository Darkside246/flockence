// Phase 12 / directive §26: backtest the broiler growth forecast on real weighings. READ-ONLY: it only reads flocks and
// live weighings, writes nothing, and prints error figures (no farm names, no personal data).
//
// Run on the server, as the application user, from the release checkout:
//   node scripts/backtest-growth.mjs                 every farm, each farm on its own and all together
//   node scripts/backtest-growth.mjs --farm <id>     one farm
//   node scripts/backtest-growth.mjs --json          the full result as JSON
//
// It replays each flock's weighings: at every point with 3 or more weighing days it forecasts each later weighing up to
// 21 days ahead three ways (the fitted forecast shown today, the simple baseline "last weight + recent daily gain", and
// the candidate "gain trend"), then compares each with the weight actually recorded.
import { PrismaClient } from "@prisma/client";
import { backtestGrowth, BACKTEST_VERSION } from "../lib/forecast-backtest.mjs";

const args = process.argv.slice(2);
const farmArg = args.includes("--farm") ? args[args.indexOf("--farm") + 1] : null;
const asJson = args.includes("--json");
const DAY = 86_400_000;
const dayKey = (d) => new Date(d).toISOString().slice(0, 10);
// Same age rule as lib/flock-insights.ts ageOn: from the hatch date when known, else the placement date.
const ageOn = (born, date) => Math.floor((Date.parse(dayKey(date) + "T00:00:00Z") - Date.parse(dayKey(born) + "T00:00:00Z")) / DAY);

const db = new PrismaClient();
try {
  const batches = await db.batch.findMany({
    where: { ...(farmArg ? { farmId: farmArg } : {}), AND: [{ OR: [{ productionType: { not: "LAYER" } }, { productionType: null }] }, { NOT: { species: "LAYER" } }] },
    select: { id: true, farmId: true, hatchDate: true, startDate: true, weights: { where: { liveOrDressed: "LIVE" }, select: { date: true, avgWeightKg: true } } },
  });
  const byFarm = new Map();
  for (const b of batches) {
    const samples = b.weights.map((w) => ({ ageDays: ageOn(b.hatchDate ?? b.startDate, w.date), kg: Number(w.avgWeightKg) }));
    if (!byFarm.has(b.farmId)) byFarm.set(b.farmId, []);
    byFarm.get(b.farmId).push({ id: b.id, samples });
  }
  const farms = [...byFarm].map(([farmId, flocks]) => ({ farm: farmId.slice(0, 8), ...backtestGrowth(flocks) }));
  const all = backtestGrowth([...byFarm.values()].flat());
  const result = { version: BACKTEST_VERSION, ranAt: new Date().toISOString(), all, farms };
  if (asJson) console.log(JSON.stringify(result, null, 2));
  else {
    const line = (name, r) => {
      const o = r.overall;
      console.log(`\n${name}: ${r.flocks} broiler flocks, ${r.flocksUsed} with enough weighings, ${o?.cases ?? 0} comparisons`);
      if (o) {
        console.log(`  average error   fitted forecast ${o.maeForecastKg} kg (${o.mapeForecastPct}%)   baseline ${o.maeBaselineKg} kg (${o.mapeBaselinePct}%)   gain trend ${o.maeGainTrendKg} kg (${o.mapeGainTrendPct}%)`);
        console.log(`  95% range held the recorded weight ${o.rangeCoveragePct ?? "—"}% of the time`);
        for (const h of r.byHorizon) if (h.cases) console.log(`  ${h.days} days ahead: ${h.cases} comparisons; fitted ${h.maeForecastKg} kg, baseline ${h.maeBaselineKg} kg, gain trend ${h.maeGainTrendKg} kg`);
      }
      console.log("  " + r.verdict.text + (r.verdict.candidate ? " " + r.verdict.candidate : ""));
    };
    console.log(`Growth forecast backtest (${BACKTEST_VERSION}), ${result.ranAt}`);
    line("All farms together", all);
    for (const f of farms) line(`Farm ${f.farm}…`, f);
  }
} finally {
  await db.$disconnect();
}
