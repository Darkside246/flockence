import test from "node:test";
import assert from "node:assert/strict";
import { parseFarmNote, matchFlock, toNumber, saleableFromProposal, noteDate } from "../lib/quick-log-rules.mjs";

const flocks = [
  { id: "L1", name: "Hens A", productionType: "LAYER", status: "ACTIVE" },
  { id: "B1", name: "Broilers Dec", productionType: "BROILER", status: "ACTIVE" },
  { id: "B0", name: "Old broilers", productionType: "BROILER", status: "CLOSED" },
];
const feeds = [{ id: "F1", name: "Layer mash" }, { id: "F2", name: "Broiler starter" }];
const today = "2026-12-03";
const parse = (text, extra = {}) => parseFarmNote(text, { today, flocks, feeds, ...extra });

test("numbers: digits, thousands, decimal comma and words", () => {
  assert.equal(toNumber("1,200"), 1200);
  assert.equal(toNumber("2,5"), 2.5);
  assert.equal(toNumber("three"), 3);
  assert.equal(toNumber("x"), null);
});

test("deaths, culls and missing birds become separate loss proposals", () => {
  const r = parse("3 birds died in Broilers Dec from heat stress. Culled 2 broilers and 1 missing");
  const losses = r.entries.filter((e) => e.type === "MORTALITY");
  assert.deepEqual(losses.map((e) => [e.kind, e.quantity]), [["DIED", 3], ["CULLED", 2], ["MISSING", 1]]);
  assert.equal(losses[0].flockId, "B1");
  assert.equal(losses[0].reason, "heat stress");
  assert.ok(losses.every((e) => e.status === "PROPOSED" && e.date === today));
});

test("spoken words: 'three dead yesterday'", () => {
  const r = parse("three dead yesterday in hens a");
  assert.equal(r.entries[0].type, "MORTALITY");
  assert.equal(r.entries[0].quantity, 3);
  assert.equal(r.entries[0].date, "2026-12-02");
  assert.equal(r.entries[0].flockId, "L1");
});

test("an egg note becomes one collection with its damaged eggs, on the only layer flock", () => {
  const r = parse("Collected 950 eggs today, 30 broken and 5 dirty");
  assert.equal(r.entries.length, 1);
  const e = r.entries[0];
  assert.equal(e.type, "EGGS");
  assert.equal(e.flockId, "L1");
  assert.deepEqual([e.totalEggs, e.brokenEggs, e.dirtyEggs], [950, 30, 5]);
  assert.equal(saleableFromProposal(e), 915);
  assert.deepEqual(e.missing, []);
});

test("eggs counted in trays need the tray size; nothing is assumed", () => {
  assert.equal(parse("32 trays of 30").entries[0].totalEggs, 960);
  const r = parse("32 trays of eggs");
  assert.equal(r.entries[0].totalEggs, null);
  assert.ok(r.entries[0].missing.includes("eggs per tray"));
});

test("feed put out: kg or bags, matched to the catalogue; a purchase is not feed use", () => {
  const r = parse("fed 4 bags of layer mash to Hens A");
  assert.equal(r.entries[0].type, "FEED");
  assert.deepEqual([r.entries[0].amount, r.entries[0].unit, r.entries[0].feedProductId, r.entries[0].flockId], [4, "BAG", "F1", "L1"]);
  assert.equal(parse("used 120 kg feed in broilers dec").entries[0].unit, "KG");
  const bought = parse("bought 10 bags of feed for 450");
  assert.equal(bought.entries.length, 0);
  assert.equal(bought.unparsed.length, 1);
  assert.match(bought.notes[0], /Finances/);
});

test("weights: average and sample size; grams and pounds converted", () => {
  const r = parse("weighed 20 birds average 2.1 kg");
  assert.deepEqual([r.entries[0].type, r.entries[0].avgWeightKg, r.entries[0].quantity], ["WEIGHT", 2.1, 20]);
  assert.equal(parse("average weight 2100 g").entries[0].avgWeightKg, 2.1);
  assert.ok(parse("average weight 2100 g").entries[0].missing.includes("birds weighed"));
});

test("expenses: amount, what for, and a category guess; no flock needed", () => {
  const r = parse("paid $150 for electricity");
  assert.deepEqual([r.entries[0].type, r.entries[0].amount, r.entries[0].description, r.entries[0].category], ["EXPENSE", 150, "Electricity", "Utilities"]);
  assert.deepEqual(r.entries[0].missing, []);
  assert.equal(parse("spent 45.50 on vaccines").entries[0].category, "Veterinary");
});

test("unclear flock is reported missing, never guessed", () => {
  const twoBroilers = [...flocks, { id: "B2", name: "Broilers Jan", productionType: "BROILER", status: "ACTIVE" }];
  const r = parseFarmNote("5 died", { today, flocks: twoBroilers });
  assert.equal(r.entries[0].flockId, null);
  assert.ok(r.entries[0].missing.includes("flock"));
  assert.equal(matchFlock("5 died in broilers jan", twoBroilers), "B2");
  assert.equal(matchFlock("x", flocks, "LAYER"), "L1", "closed flocks are ignored");
});

test("water and unrelated text are left for the person, with a reason", () => {
  const r = parse("water 300 litres. checked the fans");
  assert.equal(r.entries.length, 0);
  assert.equal(r.unparsed.length, 2);
  assert.match(r.notes.join(" "), /meter or tank/);
});

test("empty input and a bad farm date", () => {
  assert.deepEqual(parse("  "), { entries: [], unparsed: [], notes: [] });
  assert.throws(() => parseFarmNote("3 died", { today: "today" }));
});

test("note date: yesterday moves back one calendar day, across a month end", () => {
  assert.equal(noteDate("2 died yesterday", "2026-12-01"), "2026-11-30");
  assert.equal(noteDate("2 died", "2026-12-01"), "2026-12-01");
});

test("a mixed spoken round becomes one proposal per record", () => {
  const r = parse("3 died in broilers dec. collected 950 eggs, 30 broken. fed 4 bags layer mash to hens a. paid 150 for electricity");
  assert.deepEqual(r.entries.map((e) => e.type).sort(), ["EGGS", "EXPENSE", "FEED", "MORTALITY"]);
  assert.ok(r.entries.every((e) => e.status === "PROPOSED"));
});
