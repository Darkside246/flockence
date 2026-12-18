// Differencing test against lib/studio-rules.mjs runQuery (synthetic rows, no real farm data).
import { pathToFileURL } from "node:url";
const { runQuery } = await import(pathToFileURL(process.argv[2] + "/lib/studio-rules.mjs").href);
const now = new Date("2026-12-18T00:00:00Z");
const days = (from, n) => Array.from({ length: n }, (_, i) => new Date(Date.parse(from) + i * 864e5).toISOString().slice(0, 10));
const rows = [];
// 6 farms in Saint Philip, 2 in Saint Lucy (Lucy alone must be hidden: fewer than 5 farms)
for (let f = 1; f <= 6; f++) for (const d of days("2026-03-01", 31)) rows.push({ farmId: "SP" + f, day: d, parish: "Saint Philip", production: "Broiler", birdDays: 1000, deaths: 1, feedKg: null, feedBirdDays: null });
for (let f = 1; f <= 2; f++) for (const d of days("2026-03-01", 31)) rows.push({ farmId: "SL" + f, day: d, parish: "Saint Lucy", production: "Broiler", birdDays: 2000, deaths: 3 + f, feedKg: null, feedBirdDays: null });
const truth = { lucy: 31 * (4 + 5) };
const q = (filters, period = { from: "2026-03-01", to: "2026-03-31" }, groupBy = null) => runQuery(rows, { measure: "losses", period, grain: "none", groupBy, filters, compare: null }, { now });
const v = (r) => r.series[0].points[0];
const direct = v(q({ parish: ["Saint Lucy"] }));
const both = v(q({ parish: ["Saint Philip", "Saint Lucy"] }));
const sp = v(q({ parish: ["Saint Philip"] }));
console.log("A. Saint Lucy asked directly:", direct.published ? direct.value : "hidden (" + direct.reason + ")");
console.log("A. Philip+Lucy:", both.published ? both.value : "hidden", "| Philip only:", sp.published ? sp.value : "hidden");
console.log("A. Difference:", both.value - sp.value, "| true Saint Lucy losses:", truth.lucy, both.value - sp.value === truth.lucy ? "=> RECOVERED" : "");
// B. Date differencing: one extra farm records only on 31 March
rows.push({ farmId: "LONE", day: "2026-03-31", parish: "Saint Philip", production: "Broiler", birdDays: 500, deaths: 17, feedKg: null, feedBirdDays: null });
const r30 = v(q({ parish: ["Saint Philip"] }, { from: "2026-03-01", to: "2026-03-30" }));
const r31 = v(q({ parish: ["Saint Philip"] }, { from: "2026-03-01", to: "2026-03-31" }));
const r31only = v(q({ parish: ["Saint Philip"] }, { from: "2026-03-31", to: "2026-03-31" }));
console.log("B. 1-30 Mar:", r30.value, "| 1-31 Mar:", r31.value, "| difference:", r31.value - r30.value, "(6 known farms x 1 + LONE 17 = 23)");
console.log("B. 31 Mar alone:", r31only.published ? r31only.value : "hidden (" + r31only.reason + ")", "farms", r31only.contributingFarms);
// C. Grouped query: two hidden parts recovered together from the total
const g = q({}, undefined, "parish");
const hidden = g.series.filter((s) => !s.points[0].published).map((s) => s.group + ":" + s.points[0].reason);
const shown = g.series.filter((s) => s.points[0].published).reduce((a, s) => a + s.points[0].value, 0);
console.log("C. Grouped by parish, total:", g.totals[0].published ? g.totals[0].value : "hidden", "| hidden parts:", hidden.join(", "), "| total - shown =", g.totals[0].value - shown);
