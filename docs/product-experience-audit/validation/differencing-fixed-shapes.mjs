// Does restricting queries to whole months/quarters and one-parish-or-all stop differencing? Synthetic rows only.
import { pathToFileURL } from "node:url";
const { runQuery } = await import(pathToFileURL(process.argv[2] + "/lib/studio-rules.mjs").href);
const now = new Date("2026-12-18T00:00:00Z");
const rows = [];
const add = (farm, day, deaths) => rows.push({ farmId: farm, day, parish: "Saint George", production: "Broiler", birdDays: 1000, deaths, feedKg: null, feedBirdDays: null });
for (let f = 1; f <= 6; f++) { add("S" + f, "2026-01-15", 2); add("S" + f, "2026-02-15", 2); add("S" + f, "2026-03-15", 1); }
add("BIG", "2026-03-20", 40); // in March one farm dominates, so March alone is hidden
const q = (from, to, grain = "none") => runQuery(rows, { measure: "losses", period: { from, to }, grain, groupBy: null, filters: {}, compare: null }, { now });
const v = (r) => r.series[0].points[0];
const jan = v(q("2026-01-01", "2026-01-31")), feb = v(q("2026-02-01", "2026-02-28")), mar = v(q("2026-03-01", "2026-03-31")), q1 = v(q("2026-01-01", "2026-03-31"));
const show = (p) => (p.published ? p.value : "hidden " + p.reason);
console.log("Jan", show(jan), "| Feb", show(feb), "| Mar", show(mar), "| Q1", show(q1));
if (q1.published && jan.published && feb.published && !mar.published) console.log("Q1 - Jan - Feb =", q1.value - jan.value - feb.value, "= March, which is hidden => DISCLOSED");
const byMonth = q("2026-01-01", "2026-03-31", "month");
console.log("Same quarter by month in one query:", byMonth.series[0].points.map(show).join(", "));
