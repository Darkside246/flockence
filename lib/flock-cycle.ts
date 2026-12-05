import { prisma } from "@/lib/prisma";
import { currentFarmId } from "@/lib/operations";
import { loadFlockLedger } from "@/lib/flock-ledger";
import { rebuildAnalysisArea } from "@/lib/analytics";
import { allocateShared, compareWithPast, costPerKg, earlyWarnings, epef, splitCostTransfers } from "@/lib/economics-rules.mjs";
import { livabilityPercent } from "@/lib/flock-math.mjs";

/**
 * AgriData 1e: a flock's cycle from placement to slaughter, its cash and full cost per kg, early warnings, and a
 * comparison with the farm's own past flocks. From the farm's own records and the analysis area only; nothing shared.
 * Money in minor units. Every figure that cannot be worked out is null with what it needs.
 */

const DAY = 86_400_000;
const n = (v: unknown) => (v == null ? null : Number(v));
const sum = (rows: Array<number | null | undefined>) => rows.reduce<number>((s, v) => s + (v ?? 0), 0);
const dayKey = (d: Date) => d.toISOString().slice(0, 10);

export async function farmCycles(now = new Date()) {
  await rebuildAnalysisArea(false, now);
  const farmId = currentFarmId();
  const flocks = await prisma.batch.findMany({
    where: { farmId, OR: [{ status: "ACTIVE" }, { actualSlaughter: { gte: new Date(now.getTime() - 730 * DAY) } }] },
    select: { id: true, name: true, status: true, startDate: true, hatchDate: true, actualSlaughter: true, initialChicks: true, chickCostMinor: true, breed: true, hatchery: true, productionType: true, derivedFromLineageId: true },
    orderBy: { startDate: "desc" }, take: 13,
  });
  if (!flocks.length) return { preparedAt: now.toISOString(), cycles: [], unallocatedSharedMinor: 0 };
  const ids = flocks.map((f) => f.id);

  // Everything at once, per farm; then per flock in memory.
  const [days, usage, purchases, bedding, expenses, transport, slaughters, saleLines, household, weights] = await Promise.all([
    prisma.flockDayFact.findMany({ where: { farmId }, select: { batchId: true, day: true, liveBirds: true, deaths: true, waterL: true, feedIssuedKg: true, hotDay: true }, orderBy: { day: "asc" } }),
    prisma.feedUsage.groupBy({ by: ["batchId"], where: { batchId: { in: ids } }, _sum: { costMinor: true, quantityKg: true }, _count: { _all: true } }),
    prisma.feedPurchase.findMany({ where: { batchId: { in: ids } }, select: { batchId: true, quantityBags: true, unitCostMinor: true } }),
    prisma.beddingPurchase.findMany({ where: { batchId: { in: ids } }, select: { batchId: true, quantity: true, unitCostMinor: true } }),
    prisma.expense.findMany({ where: { farmId, recordStatus: "ACTUAL" }, select: { batchId: true, date: true, amountMinor: true, economicCost: true, allocationMethod: true, allocationPercent: true } }),
    prisma.transportationExpense.findMany({ where: { farmId }, select: { batchId: true, date: true, actualCashMinor: true, economicMinor: true, allocationMethod: true } }),
    prisma.slaughterEvent.findMany({ where: { batchId: { in: ids } }, select: { batchId: true, sentQuantity: true, slaughtered: true, condemned: true, deadOnArrival: true, rejected: true, liveWeightKg: true, dressedWeightKg: true, slaughterCostMinor: true, date: true } }),
    prisma.saleItem.findMany({ where: { batchId: { in: ids }, sale: { orderStatus: { not: "CANCELLED" }, recordStatus: "ACTUAL" } }, select: { batchId: true, totalMinor: true } }),
    prisma.householdConsumption.findMany({ where: { batchId: { in: ids } }, select: { batchId: true, estimatedValueMinor: true } }),
    prisma.weightRecord.findMany({ where: { batchId: { in: ids }, liveOrDressed: "LIVE" }, select: { batchId: true, date: true, avgWeightKg: true }, orderBy: { date: "asc" } }),
  ]);

  // Shared (farm-wide) costs, split by the birds on the farm each day.
  const liveByFlock: Record<string, Map<string, number>> = {};
  for (const d of days) (liveByFlock[d.batchId] ??= new Map()).set(dayKey(d.day), d.liveBirds ?? 0);
  const shared = (rows: Array<{ day: string; amountMinor: number; method: string }>) => allocateShared(rows, liveByFlock);
  const sharedCash = shared([
    ...expenses.filter((e) => !e.batchId).map((e) => ({ day: dayKey(e.date), amountMinor: e.amountMinor, method: e.allocationMethod })),
    ...transport.filter((t) => !t.batchId).map((t) => ({ day: dayKey(t.date), amountMinor: t.actualCashMinor, method: t.allocationMethod })),
  ]);
  const sharedFull = shared([
    ...expenses.filter((e) => !e.batchId && e.economicCost).map((e) => ({ day: dayKey(e.date), amountMinor: e.amountMinor, method: e.allocationMethod })),
    ...transport.filter((t) => !t.batchId).map((t) => ({ day: dayKey(t.date), amountMinor: Math.max(t.actualCashMinor, t.economicMinor), method: t.allocationMethod })),
  ]);

  type Cycle = { id: string; status: string; productionType: string | null; costs: { chickMinor: number; cashMinor: number; fullMinor: number; [k: string]: number }; perKg: ReturnType<typeof costPerKg>; revenueMinor: number; marginCashMinor: number; [k: string]: unknown };
  const cycles: Cycle[] = [];
  const kgBasis: Record<string, { dressedKg: number | null; liveKgEstimate: number | null }> = {};
  for (const f of flocks) {
    const ledger = await prisma.$transaction((tx) => loadFlockLedger(tx, f.id));
    const b = ledger?.balance;
    const myDays = days.filter((d) => d.batchId === f.id).map((d) => ({ day: dayKey(d.day), liveBirds: d.liveBirds, deaths: d.deaths, waterL: n(d.waterL), feedIssuedKg: n(d.feedIssuedKg), hotDay: d.hotDay }));
    const kill = slaughters.filter((s) => s.batchId === f.id);
    const joined = ledger?.everInFlock ?? f.initialChicks;
    const losses = b?.ok ? (b.mortality ?? 0) + (b.culls ?? 0) + (b.missing ?? 0) : null;
    const livability = livabilityPercent({ joined, losses }); // formula flock.livability v1 (lib/formula-registry.mjs)
    const feedRow = usage.find((u) => u.batchId === f.id);
    const feedKg = n(feedRow?._sum.quantityKg);
    const liveKgSent = kill.length && kill.every((k) => k.liveWeightKg != null) ? sum(kill.map((k) => n(k.liveWeightKg))) : null;
    const dressedKg = kill.length && kill.every((k) => k.dressedWeightKg != null) ? sum(kill.map((k) => n(k.dressedWeightKg))) : null;
    const lastWeight = weights.filter((w) => w.batchId === f.id).at(-1);
    const liveNow = b?.ok ? (b.live as number) : null;
    const liveKgOnFarm = liveNow && lastWeight ? liveNow * Number(lastWeight.avgWeightKg) : liveNow === 0 ? 0 : null;
    const liveKgProduced = liveKgSent !== null || kill.length === 0 ? (liveKgSent ?? 0) + (liveKgOnFarm ?? 0) : null;
    // Cycle FCR the way the industry reports it: all feed put out ÷ all live weight produced (sent + still on the farm).
    const fcr = feedKg && liveKgProduced && liveKgProduced > 0 && (kill.length === 0 ? liveKgOnFarm !== null : true) ? Math.round((feedKg / liveKgProduced) * 100) / 100 : null;
    const sent = sum(kill.map((k) => k.sentQuantity));
    const avgLiveKg = liveKgSent && sent ? Math.round((liveKgSent / sent) * 1000) / 1000 : lastWeight ? Number(lastWeight.avgWeightKg) : null;
    const end = f.status === "ACTIVE" ? now : f.actualSlaughter ?? now;
    const ageDays = Math.floor((end.getTime() - (f.hatchDate ?? f.startDate).getTime()) / DAY);

    const chick = f.derivedFromLineageId ? 0 : f.initialChicks * f.chickCostMinor;
    const feedCost = (feedRow?._count._all ?? 0) > 0 ? (feedRow?._sum.costMinor ?? 0) : sum(purchases.filter((p) => p.batchId === f.id).map((p) => Number(p.quantityBags) * p.unitCostMinor));
    const beddingCost = Math.round(sum(bedding.filter((x) => x.batchId === f.id).map((x) => Number(x.quantity) * x.unitCostMinor)));
    const direct = expenses.filter((e) => e.batchId === f.id);
    const pct = (e: { allocationMethod: string; allocationPercent: unknown }) => (e.allocationMethod === "PERCENTAGE" && e.allocationPercent != null ? Number(e.allocationPercent) / 100 : 1);
    const directCash = Math.round(sum(direct.map((e) => e.amountMinor * pct(e))));
    const directFull = Math.round(sum(direct.filter((e) => e.economicCost).map((e) => e.amountMinor * pct(e))));
    const myTransport = transport.filter((t) => t.batchId === f.id);
    const slaughterCost = sum(kill.map((k) => k.slaughterCostMinor));
    const cashMinor = Math.round(chick + feedCost + beddingCost + directCash + slaughterCost + sum(myTransport.map((t) => t.actualCashMinor)) + (sharedCash.byFlock[f.id] ?? 0));
    const fullMinor = Math.round(chick + feedCost + beddingCost + directFull + slaughterCost + sum(myTransport.map((t) => Math.max(t.actualCashMinor, t.economicMinor))) + (sharedFull.byFlock[f.id] ?? 0));
    const revenueMinor = sum(saleLines.filter((s) => s.batchId === f.id).map((s) => s.totalMinor)) + sum(household.filter((h) => h.batchId === f.id).map((h) => h.estimatedValueMinor));
    kgBasis[f.id] = { dressedKg, liveKgEstimate: kill.length ? null : liveKgOnFarm };
    const perKg = costPerKg({ cashMinor, fullMinor, dressedKg, liveKgEstimate: kill.length ? null : liveKgOnFarm });
    const score = f.productionType === "LAYER" ? null : epef({ livabilityPercent: livability, liveWeightKg: avgLiveKg, ageDays, fcr });

    cycles.push({
      id: f.id, name: f.name, status: f.status, productionType: f.productionType,
      placement: { date: f.startDate.toISOString().slice(0, 10), birds: f.initialChicks, breed: f.breed, hatchery: f.hatchery, fromSplitOrMerge: Boolean(f.derivedFromLineageId) },
      ageDays, daysOnFarm: myDays.length, liveBirds: liveNow, livabilityPercent: livability, mortalityPercent: livability === null ? null : Math.round((100 - livability) * 100) / 100,
      feedKg, avgLiveWeightKg: avgLiveKg, fcr, epef: score,
      slaughter: kill.length ? { sent, slaughtered: sum(kill.map((k) => k.slaughtered)), condemned: sum(kill.map((k) => k.condemned)), deadOnArrival: sum(kill.map((k) => k.deadOnArrival)), rejected: sum(kill.map((k) => k.rejected)), liveKg: liveKgSent, dressedKg, yieldPercent: liveKgSent && dressedKg ? Math.round((dressedKg / liveKgSent) * 1000) / 10 : null } : null,
      costs: { chickMinor: chick, feedMinor: Math.round(feedCost), beddingMinor: beddingCost, directCashMinor: directCash, slaughterMinor: slaughterCost, sharedCashMinor: sharedCash.byFlock[f.id] ?? 0, sharedFullMinor: sharedFull.byFlock[f.id] ?? 0, cashMinor, fullMinor },
      perKg, revenueMinor, marginCashMinor: revenueMinor - cashMinor,
      warnings: f.status === "ACTIVE" ? earlyWarnings(myDays) : [],
      missing: [
        ...(fcr === null ? ["Feed put out and live weight (slaughter live weight, or a recent weighing)"] : []),
        ...(kill.length && dressedKg === null ? ["Dressed weight at slaughter"] : []),
      ],
    });
  }
  // Costs follow the birds through splits and merges (cost-pool method): each leg moves a share of the source's costs
  // to date to the target, in proportion to the birds moved. Reversed splits have voided legs, so they move nothing.
  const outs = await prisma.birdMovement.findMany({ where: { farmId, type: "LINEAGE_OUT", referenceType: "LINEAGE", voidedAt: null, batchId: { in: ids } }, select: { batchId: true, date: true, quantity: true, notes: true } });
  const legs = outs.flatMap((o) => {
    const to = /^To (\S+)$/.exec(o.notes ?? "")?.[1];
    if (!to || !ids.includes(to)) return [];
    const day = dayKey(o.date), prev = dayKey(new Date(o.date.getTime() - DAY));
    const liveBefore = liveByFlock[o.batchId]?.get(prev) ?? flocks.find((f) => f.id === o.batchId)?.initialChicks ?? 0;
    return [{ day, from: o.batchId, to, birds: o.quantity, liveBefore }];
  });
  if (legs.length) {
    const pools = (pick: (c: Cycle) => number) => Object.fromEntries(cycles.map((c) => [c.id, { chickMinor: c.costs.chickMinor, otherMinor: pick(c) - c.costs.chickMinor, birdDays: liveByFlock[c.id] ?? new Map() }]));
    const cash = splitCostTransfers(pools((c) => c.costs.cashMinor), legs);
    const full = splitCostTransfers(pools((c) => c.costs.fullMinor), legs);
    for (const c of cycles) {
      const dc = cash[c.id] ?? 0, df = full[c.id] ?? 0;
      if (!dc && !df) continue;
      Object.assign(c.costs, { splitTransferCashMinor: dc, splitTransferFullMinor: df, cashMinor: c.costs.cashMinor + dc, fullMinor: c.costs.fullMinor + df });
      c.perKg = costPerKg({ cashMinor: c.costs.cashMinor, fullMinor: c.costs.fullMinor, ...kgBasis[c.id] });
      c.marginCashMinor = c.revenueMinor - c.costs.cashMinor;
    }
  }
  // The current flocks against the farm's own finished flocks of the same kind.
  const fields = ["mortalityPercent", "fcr", "avgLiveWeightKg", "epef", "ageDays"];
  for (const c of cycles.filter((x) => x.status === "ACTIVE")) {
    const past = cycles.filter((x) => x.status !== "ACTIVE" && x.productionType === c.productionType);
    (c as typeof c & { comparison?: unknown }).comparison = past.length ? compareWithPast(c as unknown as Record<string, unknown>, past as unknown as Record<string, unknown>[], fields) : null;
  }
  return { preparedAt: now.toISOString(), cycles, unallocatedSharedMinor: sharedCash.unallocatedMinor };
}

/**
 * Early warnings for the farm's active flocks only, without the cost work of farmCycles: for the alert emails and for
 * Oriya (WhatsApp through Operator Mode). Each warning has a stable id (kind, flock, day), so a sender can tell a new one
 * from one already sent. From the analysis area, rebuilt first when older than 6 hours.
 */
export async function farmWarnings(now = new Date()) {
  await rebuildAnalysisArea(false, now);
  const farmId = currentFarmId();
  const flocks = await prisma.batch.findMany({ where: { farmId, status: "ACTIVE" }, select: { id: true, name: true }, orderBy: { startDate: "asc" }, take: 50 });
  if (!flocks.length) return [];
  const since = new Date(now.getTime() - 21 * DAY);
  const days = await prisma.flockDayFact.findMany({
    where: { farmId, batchId: { in: flocks.map((f) => f.id) }, day: { gte: since } },
    select: { batchId: true, day: true, liveBirds: true, deaths: true, waterL: true, feedIssuedKg: true, hotDay: true }, orderBy: { day: "asc" },
  });
  return flocks.flatMap((f) => earlyWarnings(days.filter((d) => d.batchId === f.id).map((d) => ({ day: dayKey(d.day), liveBirds: d.liveBirds, deaths: d.deaths, waterL: n(d.waterL), feedIssuedKg: n(d.feedIssuedKg), hotDay: d.hotDay })))
    .map((w) => ({ id: `${w.kind}:${f.id}:${w.day}`, flockId: f.id, flock: f.name, ...w })));
}
