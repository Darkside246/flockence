import type { Prisma } from "@prisma/client";
import { feederConsumption, feederStock, sumKg } from "./farm-engine.mjs";

type Tx = Prisma.TransactionClient;
const key = (d: Date) => d.toISOString().slice(0, 10);
const kg = (v: unknown) => (v == null ? null : Number(v));

/**
 * Feed on the farm, from the records alone. There is no separate "feed remaining" to type.
 * - In the store: bought − put out + taken back.
 * - In the houses (owner decision D-14, directive §63): what is still in each active flock's feeders. Feed put out
 *   stays farm stock until a weighed leftover shows it was eaten (lib/farm-engine.mjs feederStock).
 * - Farm total: store + houses. Putting feed out moves it; only eating (or spilling) takes it off the farm.
 * Without a counted opening stock this is the stock bought through Flockence; say so on screen.
 */
export async function feedStore(tx: Tx, farmId: string) {
  const [bought, usage, flocks] = await Promise.all([
    tx.feedPurchase.findMany({ where: { farmId }, select: { bagSizeKg: true, quantityBags: true } }),
    tx.feedUsage.findMany({ where: { batch: { farmId } }, select: { batchId: true, date: true, quantityKg: true, leftoverKg: true, returnedKg: true, spillageKg: true } }),
    tx.batch.findMany({ where: { farmId, status: "ACTIVE" }, select: { id: true, name: true, placementHouse: true } }),
  ]);
  const boughtKg = sumKg(bought.map(b => Number(b.bagSizeKg) * Number(b.quantityBags)));
  const issuedKg = sumKg(usage.map(u => kg(u.quantityKg)));
  const returnedKg = sumKg(usage.map(u => kg(u.returnedKg)));
  const spiltKg = sumKg(usage.map(u => kg(u.spillageKg)));
  const inStoreKg = sumKg([boughtKg, -issuedKg, returnedKg]);
  const usageByFlock = new Map<string, typeof usage>();
  for (const u of usage) usageByFlock.set(u.batchId, [...(usageByFlock.get(u.batchId) ?? []), u]);
  const houses = flocks.map(f => {
    const byDay = new Map<string, { issued: number[]; left: (number | null)[]; spill: number[]; ret: number[] }>();
    for (const u of usageByFlock.get(f.id) ?? []) {
      const d = byDay.get(key(u.date)) ?? { issued: [], left: [], spill: [], ret: [] };
      d.issued.push(Number(u.quantityKg)); d.left.push(kg(u.leftoverKg)); d.spill.push(kg(u.spillageKg) ?? 0); d.ret.push(kg(u.returnedKg) ?? 0);
      byDay.set(key(u.date), d);
    }
    const stock = feederStock([...byDay.entries()].map(([date, d]) => ({
      date, issuedKg: sumKg(d.issued), spillageKg: sumKg(d.spill), returnedKg: sumKg(d.ret),
      leftoverKg: d.left.every(v => v != null) ? sumKg(d.left as number[]) : null,
    })));
    return { batchId: f.id, name: f.name, house: f.placementHouse, ...stock };
  });
  // A flock whose feeder records do not add up is shown with its reason and left out of the total, never counted as 0.
  const counted = houses.filter(h => h.ok && h.inFeedersKg != null);
  const inHousesKg = sumKg(counted.map(h => h.inFeedersKg));
  return {
    boughtKg, issuedKg, returnedKg, spiltKg, inStoreKg, status: "CALCULATED" as const,
    basis: "Feed bought − feed put out + feed taken back to the store.",
    houses, inHousesKg, farmTotalKg: sumKg([inStoreKg, inHousesKg]),
    housesBasis: "Feed in the feeders stays farm stock until a weighed leftover shows it was eaten.",
    housesIncomplete: houses.filter(h => !h.ok).map(h => h.name),
  };
}

/** Per day for one flock: put out, left, spilt, returned and eaten (only where the leftover was weighed). */
export async function flockFeed(tx: Tx, batchId: string, from?: Date, to?: Date) {
  const rows = await tx.feedUsage.findMany({
    where: { batchId, ...(from || to ? { date: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}) },
    select: { date: true, quantityKg: true, leftoverKg: true, spillageKg: true, returnedKg: true }, orderBy: { date: "asc" },
  });
  const byDay = new Map<string, { issued: number[]; left: (number | null)[]; spill: number[]; ret: number[] }>();
  for (const r of rows) {
    const k = key(r.date);
    const d = byDay.get(k) ?? { issued: [], left: [], spill: [], ret: [] };
    d.issued.push(Number(r.quantityKg)); d.left.push(kg(r.leftoverKg)); d.spill.push(kg(r.spillageKg) ?? 0); d.ret.push(kg(r.returnedKg) ?? 0);
    byDay.set(k, d);
  }
  // a day counts as weighed only if every feed entry that day has its leftover weighed
  return feederConsumption([...byDay.entries()].map(([date, d]) => ({
    date, issuedKg: sumKg(d.issued), spillageKg: sumKg(d.spill), returnedKg: sumKg(d.ret),
    leftoverKg: d.left.every(v => v != null) ? sumKg(d.left) : null,
  })));
}

/**
 * One flock's feed so far: kilograms, bags (at the farm's bag size), cost, per bird placed, per bird per day (from the
 * actual live birds each day) and feed conversion when two live weighings allow it. Missing inputs give null, not 0.
 */
export async function flockFeedSummary(tx: Tx, farmId: string, batchId: string) {
  const { birdBalance, dailyPopulation, birdDays, feedConversion, kgToBags, perBirdDay } = await import("./farm-engine.mjs");
  const { loadFlockLedger, flockBirdEvents } = await import("./flock-ledger");
  const [usage, batch, bag, weights] = await Promise.all([
    tx.feedUsage.findMany({ where: { batchId }, select: { date: true, quantityKg: true, costMinor: true } , orderBy: { date: "asc" } }),
    tx.batch.findFirst({ where: { id: batchId, farmId }, select: { initialChicks: true, startDate: true } }),
    tx.setting.findUnique({ where: { farmId_key: { farmId, key: "default_bag_kg" } } }),
    tx.weightRecord.findMany({ where: { batchId, liveOrDressed: "LIVE" }, orderBy: { date: "asc" }, select: { date: true, avgWeightKg: true } }),
  ]);
  if (!batch) return null;
  const totalKg = sumKg(usage.map(u => Number(u.quantityKg)));
  const costMinor = usage.reduce((s, u) => s + u.costMinor, 0);
  const bagKg = Number(bag?.value) > 0 ? Number(bag!.value) : null;
  let kgPerBirdDay: number | null = null, fcr: { value: number; method: string } | null = null, fcrNote: string | null = null;
  const ledger = await loadFlockLedger(tx, batchId);
  if (usage.length && ledger) {
    // bird-days over the days feed was recorded, from the actual live birds each day
    // The same bird events as the flock ledger (losses, slaughter, additions, live sales, transfers, splits and merges).
    const allEvents = await flockBirdEvents(tx, batchId);
    const pop = dailyPopulation({ initialBirds: batch.initialChicks, events: allEvents, from: usage[0].date, to: usage.at(-1)!.date });
    kgPerBirdDay = perBirdDay(totalKg, birdDays(pop));
    if (weights.length >= 2) {
      const first = weights[0], last = weights.at(-1)!;
      const live = (d: Date) => birdBalance({ initialBirds: batch.initialChicks, events: allEvents, asOf: d }).live ?? null;
      const between = sumKg(usage.filter(u => u.date > first.date && u.date <= last.date).map(u => Number(u.quantityKg)));
      const f = feedConversion({ feedKg: between, startBirds: live(first.date), startAvgKg: Number(first.avgWeightKg), endBirds: live(last.date), endAvgKg: Number(last.avgWeightKg) });
      if (f.ok) fcr = { value: f.fcr!, method: `${f.method}, between the weighings on ${first.date.toISOString().slice(0, 10)} and ${last.date.toISOString().slice(0, 10)}. Feed recorded as put out.` };
      else fcrNote = f.note ?? null;
    } else fcrNote = "Feed conversion needs birds weighed on at least two days.";
  }
  return {
    totalKg, bags: kgToBags(totalKg, bagKg), bagKg, costMinor, entries: usage.length,
    perBirdPlacedKg: batch.initialChicks > 0 && usage.length ? Math.round((totalKg / batch.initialChicks) * 1000) / 1000 : null,
    kgPerBirdDay, fcr, fcrNote,
  };
}
