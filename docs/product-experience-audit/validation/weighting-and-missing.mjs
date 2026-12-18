import { pathToFileURL } from "node:url";
const { runQuery } = await import(pathToFileURL(process.argv[2] + "/lib/studio-rules.mjs").href);
const now = new Date("2026-12-18T00:00:00Z");
const P = { from: "2026-03-01", to: "2026-03-31" };
const days = Array.from({ length: 31 }, (_, i) => `2026-03-${String(i + 1).padStart(2, "0")}`);
// V1: loss rate must be total losses / average live birds, not the mean of farm rates.
const sizes = [10000, 500, 500, 500, 500, 500], deathsPerDay = [10, 2, 2, 2, 2, 2];
const rows = [];
sizes.forEach((n, f) => days.forEach((d) => rows.push({ farmId: "F" + f, day: d, parish: "Saint Philip", production: "Broiler", birdDays: n, deaths: deathsPerDay[f], feedKg: f === 5 ? null : n * 0.12, feedBirdDays: f === 5 ? null : n })));
// Dominance: farm F0 is 10000/12500 = 80% of live birds -> live_birds hidden; use 4 big farms instead for V1.
const rows2 = rows.map((r) => (r.farmId === "F0" ? { ...r, birdDays: 2000, deaths: 10, feedKg: 2000 * 0.12, feedBirdDays: 2000 } : r));
const get = (rs, m) => runQuery(rs, { measure: m, period: P, grain: "none", groupBy: null, filters: {}, compare: null }, { now }).series[0].points[0];
const losses = 31 * (10 + 2 * 5), avgLive = 2000 + 5 * 500;
const weighted = (losses / avgLive) * 100;
const farmRates = [[10, 2000], ...Array(5).fill([2, 500])].map(([d, n]) => (31 * d / n) * 100);
const meanOfRates = farmRates.reduce((a, b) => a + b, 0) / farmRates.length;
const lr = get(rows2, "mortality_rate");
console.log("V1 loss rate:", lr.value, "| expected weighted", weighted.toFixed(2), "| mean of farm rates would be", meanOfRates.toFixed(2), lr.value === Math.round(weighted * 100) / 100 ? "=> WEIGHTED, PASS" : "=> FAIL");
// V2: feed per bird leaves days without feed out of both sides
const fpb = get(rows2, "feed_per_bird");
const fedBirdDays = 31 * (2000 + 4 * 500), feed = 31 * (2000 + 4 * 500) * 0.12;
console.log("V2 feed per bird g/day:", fpb.value, "| expected", (feed / fedBirdDays * 1000).toFixed(1), "| if the unfed farm counted as zero:", (feed / (fedBirdDays + 31 * 500) * 1000).toFixed(1));
// V3: missing feed values are not counted as zero contributions
const fk = runQuery(rows2, { measure: "feed_kg", period: P, grain: "none", groupBy: null, filters: {}, compare: null }, { now }).series[0].points[0];
console.log("V3 feed_kg contributing farms:", fk.contributingFarms, "(5 farms recorded feed; the 6th is missing, not zero)");
// V4: dominance on the original rows (F0 = 80% of live birds)
const lb = get(rows, "live_birds");
console.log("V4 live birds with one farm at 80%:", lb.published ? lb.value : "hidden " + lb.reason);
// V5: live birds is a level: two months of the same flock give the same level, not double
const twoMonths = [];
["2026-03", "2026-04"].forEach((m) => { const n = m === "2026-03" ? 31 : 30; for (let i = 1; i <= n; i++) for (let f = 0; f < 5; f++) twoMonths.push({ farmId: "G" + f, day: `${m}-${String(i).padStart(2, "0")}`, parish: "Saint John", production: "Layer", birdDays: 1000, deaths: 0, feedKg: null, feedBirdDays: null }); });
const lv = runQuery(twoMonths, { measure: "live_birds", period: { from: "2026-03-01", to: "2026-04-30" }, grain: "none", groupBy: null, filters: {}, compare: null }, { now }).series[0].points[0];
console.log("V5 live birds over Mar-Apr, 5 farms x 1000:", lv.value, lv.value === 5000 ? "=> LEVEL, PASS" : "=> FAIL");
