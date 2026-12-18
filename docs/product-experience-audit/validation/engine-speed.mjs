import { pathToFileURL } from "node:url";
const { runQuery } = await import(pathToFileURL(process.argv[2] + "/lib/studio-rules.mjs").href);
const now = new Date("2026-12-18T00:00:00Z");
const P = ["Christ Church","Saint Andrew","Saint George","Saint James","Saint John","Saint Joseph","Saint Lucy","Saint Michael","Saint Peter","Saint Philip","Saint Thomas"];
for (const [farms, ndays] of [[100, 365], [1000, 365], [10000, 30], [10000, 90]]) {
  const rows = [];
  const start = Date.parse("2025-09-01");
  for (let f = 0; f < farms; f++) for (let d = 0; d < ndays; d++) rows.push({ farmId: "F" + f, day: new Date(start + d * 864e5).toISOString().slice(0, 10), parish: P[f % 11], production: f % 4 ? "Broiler" : "Layer", birdDays: 1000 + f, deaths: f % 3, feedKg: 120, feedBirdDays: 1000 + f });
  const period = { from: "2025-09-01", to: new Date(start + (ndays - 1) * 864e5).toISOString().slice(0, 10) };
  const t0 = performance.now();
  runQuery(rows, { measure: "mortality_rate", period, grain: "month", groupBy: "parish", filters: {}, compare: null }, { now });
  const t1 = performance.now();
  console.log(`${farms} farms x ${ndays} days = ${rows.length.toLocaleString("en-GB")} rows: ${Math.round(t1 - t0)} ms, heap ${Math.round(process.memoryUsage().heapUsed / 1e6)} MB`);
}
