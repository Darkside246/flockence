import { prisma } from "@/lib/prisma";
import { currentFarmId } from "@/lib/operations";
import { loadFlockLedger } from "@/lib/flock-ledger";
import { feedStoreReport } from "@/lib/ledger-gaps";
import { feedStore } from "@/lib/feed-ledger";
import { feedOnHand } from "@/lib/farm-engine.mjs";
import { DQ_LIMITS, DQ_VERSION, duplicateGroups, implausibleWeights, missingDays, openTransfers, sortIssues, staleSensors, weighingGap, withImpact } from "@/lib/data-quality-rules.mjs";
import { farmSetupSchema } from "@/lib/farm-setup";
import { DEFAULT_RULES, METHODOLOGY_VERSION } from "@/lib/publishing-rules.mjs";

/**
 * AgriData 1c, for the farm itself: how complete and consistent its records are, and a census-ready summary. Both
 * read only this farm's own records, share nothing, and say "not recorded" rather than guess.
 */

const DAY = 86_400_000;
const dayKey = (d: Date) => d.toISOString().slice(0, 10);

export type QualityIssue = {
  area: "FLOCK" | "FEED" | "DAILY_CHECK" | "DUPLICATE" | "WEIGHT" | "EGGS" | "SENSOR" | "MOVEMENT";
  severity: "CHECK" | "FIX"; title: string; detail: string; href?: string;
  /** What the problem throws off (directive §31: operational impact). */
  impact?: string | null;
  /** The records that raised it, as a farmer would recognise them. */
  records?: string[];
};

export async function dataQuality(now = new Date()) {
  const farmId = currentFarmId();
  // Its own transaction, so it runs first: the restricted database mode refuses nested transactions.
  const stores = await feedStoreReport();
  return prisma.$transaction(async (tx) => {
    const flocks = await tx.batch.findMany({ where: { farmId, status: "ACTIVE" }, select: { id: true, name: true, startDate: true, hatchDate: true, productionType: true, species: true, layerStage: true } });
    const issues: QualityIssue[] = [];
    let balanced = 0;

    for (const f of flocks) {
      const ledger = await loadFlockLedger(tx, f.id);
      if (!ledger?.balance.ok) { issues.push({ area: "FLOCK", severity: "FIX", title: `${f.name}: the numbers do not add up`, detail: ledger?.balance.error ?? "The flock's records do not balance.", href: "/operations#records" }); continue; }
      const gap = ledger.balance.unaccounted ?? 0;
      if (gap !== 0) issues.push({ area: "FLOCK", severity: "CHECK", title: `${f.name}: head counts differ from the records by ${Math.abs(gap)} birds`, detail: gap < 0 ? "Counted fewer birds than the records expect. Deaths, sales or moves may be missing." : "Counted more birds than the records expect. A loss or sale may have been entered twice.", href: "/operations#records" });
      else balanced += 1;
      if (ledger.balance.houseWarning) issues.push({ area: "FLOCK", severity: "CHECK", title: `${f.name}: birds by house do not add up`, detail: ledger.balance.houseWarning, href: "/house" });
    }

    // Daily checks over the last 14 days (or since the flock started).
    let expectedDays = 0, recordedDays = 0;
    // 14 calendar days including today, from midnight, so a check saved for the first day is found (phase 13 review: it
    // counted 15 days and never found the first).
    const since = new Date(dayKey(new Date(now.getTime() - 13 * DAY)) + "T00:00:00Z");
    const checks = flocks.length ? await tx.dailyFlockCheck.findMany({ where: { farmId, batchId: { in: flocks.map((f) => f.id) }, date: { gte: since } }, select: { batchId: true, date: true } }) : [];
    for (const f of flocks) {
      const start = new Date(Math.max(since.getTime(), f.startDate.getTime()));
      const days = new Set(checks.filter((c) => c.batchId === f.id).map((c) => dayKey(c.date)));
      const missing: string[] = [];
      for (let d = new Date(dayKey(start) + "T00:00:00Z"); d <= now; d = new Date(d.getTime() + DAY)) { expectedDays += 1; if (days.has(dayKey(d))) recordedDays += 1; else missing.push(dayKey(d)); }
      if (missing.length) issues.push({ area: "DAILY_CHECK", severity: missing.length > 3 ? "FIX" : "CHECK", title: `${f.name}: ${missing.length} day(s) without a daily check in the last 14`, detail: `Missing: ${missing.slice(-5).join(", ")}${missing.length > 5 ? "…" : ""}.`, href: "/operations#round" });
    }

    // Feed: counted stores, and feeds bought in the last 60 days that were never counted.
    const counted = new Set(stores.map((s) => s.feedType.trim().toLowerCase()));
    for (const s of stores) {
      const last = s.periods.filter((p) => p.status === "RECONCILED").at(-1);
      if (last && last.varianceKg != null && Math.abs(last.varianceKg) > Math.max(0.5, (last.bookKg ?? 0) * 0.01) && !last.reason) issues.push({ area: "FEED", severity: "CHECK", title: `${s.feedType}: the last count differed from the books by ${last.varianceKg} kg`, detail: "No reason was given.", href: "/movements#feed" });
    }
    const recentFeed = await tx.feedPurchase.findMany({ where: { farmId, date: { gte: new Date(now.getTime() - 60 * DAY) } }, select: { feedType: true } });
    for (const feed of [...new Set(recentFeed.map((p) => p.feedType.trim()))]) {
      if (!counted.has(feed.toLowerCase())) issues.push({ area: "FEED", severity: "CHECK", title: `${feed}: never counted in the store`, detail: "Without a count, feed in the store is what was bought minus what was put out, not a checked figure.", href: "/movements#feed" });
    }

    // Directive §31, phase 12c: more checks, each with the records that raised it and what it affects.
    const allNames = new Map((await tx.batch.findMany({ where: { farmId }, select: { id: true, name: true } })).map((b) => [b.id, b.name]));
    const flockName = (id: string | null) => (id ? allNames.get(id) ?? "A flock" : "Farm store");
    const since60 = new Date(now.getTime() - DQ_LIMITS.duplicateLookbackDays * DAY);

    // Feed store below zero: more feed put out than was ever recorded as bought.
    const store = feedOnHand(await feedStore(tx, farmId));
    if (store.problem) issues.push({ area: "FEED", severity: "FIX", title: "Feed in store is below zero", detail: store.problem, href: "/inventory#stock" });

    // The same entry saved twice.
    const [deaths, feedOut, weighings, bought] = await Promise.all([
      tx.mortalityEvent.findMany({ where: { batch: { farmId }, date: { gte: since60 } }, select: { id: true, batchId: true, date: true, createdAt: true, quantity: true, kind: true } }),
      tx.feedUsage.findMany({ where: { batch: { farmId }, date: { gte: since60 } }, select: { id: true, batchId: true, date: true, createdAt: true, quantityKg: true, feedType: true } }),
      tx.weightRecord.findMany({ where: { batch: { farmId }, date: { gte: since60 } }, select: { id: true, batchId: true, date: true, createdAt: true, avgWeightKg: true, liveOrDressed: true, quantity: true } }),
      tx.feedPurchase.findMany({ where: { farmId, date: { gte: since60 } }, select: { id: true, batchId: true, date: true, createdAt: true, feedType: true, quantityBags: true, bagSizeKg: true } }),
    ]);
    const dup = <R extends { batchId: string | null; date: Date }>(label: string, groups: R[][], href: string, what: (first: R) => string) => {
      for (const g of groups) issues.push({ area: "DUPLICATE", severity: "CHECK", title: `${flockName(g[0].batchId || null)}: ${label} on ${dayKey(g[0].date)} may be entered ${g.length} times`,
        detail: `${g.length} identical entries saved within ${DQ_LIMITS.duplicateWindowMinutes} minutes of each other. If it happened once, cancel the extra ones; the cancelled record and your reason are kept.`, href, records: [what(g[0])] });
    };
    dup("losses", duplicateGroups(deaths, (r) => `${r.kind}|${r.quantity}`), "/operations#records", (r) => `${r.quantity} birds each time`);
    const feedRows = feedOut.map((r) => ({ ...r, kg: Number(r.quantityKg) }));
    dup("feed put out", duplicateGroups(feedRows, (r) => `${r.feedType}|${r.kg}`), "/operations#records", (r) => `${r.kg} kg of ${r.feedType} each time`);
    const weighRows = weighings.map((r) => ({ ...r, kg: Number(r.avgWeightKg) }));
    dup("a weighing", duplicateGroups(weighRows, (r) => `${r.liveOrDressed}|${r.kg}|${r.quantity}`), "/operations#records-growth", (r) => `${r.kg} kg average each time`);
    const boughtRows = bought.map((r) => ({ ...r, batchId: r.batchId ?? "", bags: Number(r.quantityBags), bagKg: Number(r.bagSizeKg) }));
    dup("a feed purchase", duplicateGroups(boughtRows, (r) => `${r.feedType}|${r.bags}|${r.bagKg}`), "/operations#records", (r) => `${r.bags} bags of ${r.feedType} each time`);

    // Broiler weighings: implausible values, and flocks not weighed for a while.
    const isLayer = (f: { productionType: string | null; species: string }) => f.productionType === "LAYER" || (f.productionType == null && /layer/i.test(f.species));
    const broilers = flocks.filter((f) => !isLayer(f));
    const live = broilers.length ? await tx.weightRecord.findMany({ where: { batchId: { in: broilers.map((f) => f.id) }, liveOrDressed: "LIVE" }, select: { id: true, batchId: true, date: true, avgWeightKg: true } }) : [];
    for (const f of broilers) {
      const mine = live.filter((w) => w.batchId === f.id).map((w) => ({ id: w.id, date: w.date, avgWeightKg: Number(w.avgWeightKg) }));
      const odd = implausibleWeights(mine);
      if (odd.length) issues.push({ area: "WEIGHT", severity: "CHECK", title: `${f.name}: ${odd.length} weighing${odd.length === 1 ? "" : "s"} look wrong`, detail: "Check the unit (kg, not grams) and the birds weighed. Correct it by recording the right weighing.", href: "/operations#records-growth", records: odd.map((o) => o.detail) });
      const born = f.hatchDate ?? f.startDate;
      const last = mine.reduce<Date | null>((m, w) => (!m || w.date > m ? w.date : m), null);
      const gap = weighingGap({ ageDays: Math.floor((now.getTime() - born.getTime()) / DAY), lastWeighed: last, now });
      if (gap) issues.push({ area: "WEIGHT", severity: "CHECK", title: `${f.name}: not weighed for a while`, detail: `${gap.detail} Weigh a sample of birds; the weight forecast and harvest plan rest on it.`, href: "/operations#records-growth" });
    }

    // Laying flocks: days without an egg collection.
    const laying = flocks.filter((f) => isLayer(f) && f.layerStage === "LAYING");
    const eggSince = new Date(now.getTime() - (DQ_LIMITS.eggGapLookbackDays - 1) * DAY);
    const eggs = laying.length ? await tx.eggCollection.findMany({ where: { farmId, batchId: { in: laying.map((f) => f.id) }, date: { gte: new Date(dayKey(eggSince) + "T00:00:00Z") } }, select: { batchId: true, date: true } }) : [];
    for (const f of laying) {
      const from = new Date(Math.max(eggSince.getTime(), f.startDate.getTime()));
      const gaps = missingDays({ recorded: eggs.filter((e) => e.batchId === f.id).map((e) => e.date), from, to: now });
      if (gaps.length) issues.push({ area: "EGGS", severity: gaps.length > 3 ? "FIX" : "CHECK", title: `${f.name}: ${gaps.length} day(s) without an egg collection in the last ${DQ_LIMITS.eggGapLookbackDays}`, detail: "A day with no collection is left out of the laying rate, not counted as no eggs. Record it if eggs were collected.", href: "/layers#collection", records: gaps.slice(-7) });
    }

    // Thermometers that have gone quiet.
    const sensors = await tx.thermometerReading.groupBy({ by: ["sensor"], where: { farmId, readAt: { gte: new Date(now.getTime() - 30 * DAY) } }, _max: { readAt: true } });
    for (const s of staleSensors(sensors.filter((x) => x._max.readAt).map((x) => ({ sensor: x.sensor, lastAt: x._max.readAt as Date })), now))
      issues.push({ area: "SENSOR", severity: "CHECK", title: `${s.sensor}: no readings for ${s.hours} hours`, detail: "House alerts use the latest reading. Check the thermometer's battery and connection.", href: "/devices" });

    // Transfers sent and not received.
    const transfers = await tx.farmTransfer.findMany({ where: { farmId, role: "SENDER", status: "PENDING" }, select: { reference: true, kind: true, quantity: true, unit: true, date: true, role: true, status: true, counterpartName: true } });
    for (const t of openTransfers(transfers, now))
      issues.push({ area: "MOVEMENT", severity: "CHECK", title: `Transfer ${t.reference} not received yet`, detail: `${Number(t.quantity)} ${t.unit} sent on ${dayKey(t.date)}${t.counterpartName ? ` to ${t.counterpartName}` : ""}. Ask them to record it as received, or cancel it if it never left.`, href: "/movements#transfers" });

    // Where the records came from.
    const tables = [
      ["Losses", tx.mortalityEvent.groupBy({ by: ["provenance"], where: { batch: { farmId } }, _count: { _all: true } })],
      ["Feed bought", tx.feedPurchase.groupBy({ by: ["provenance"], where: { farmId }, _count: { _all: true } })],
      ["Feed put out", tx.feedUsage.groupBy({ by: ["provenance"], where: { batch: { farmId } }, _count: { _all: true } })],
      ["Slaughter", tx.slaughterEvent.groupBy({ by: ["provenance"], where: { batch: { farmId } }, _count: { _all: true } })],
    ] as const;
    const provenance = [] as Array<{ records: string; provenance: string; count: number }>;
    for (const [records, query] of tables) for (const row of await query) provenance.push({ records, provenance: row.provenance, count: row._count._all });

    const consents = await tx.sharingConsent.count({ where: { farmId, withdrawnAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] } });
    return {
      checkedAt: now.toISOString(),
      flocks: { active: flocks.length, balanced },
      dailyChecks: { expectedDays, recordedDays, percent: expectedDays ? Math.round((recordedDays / expectedDays) * 100) : null },
      feedStoresCounted: stores.length,
      version: DQ_VERSION,
      limits: DQ_LIMITS,
      issues: sortIssues(issues).map(withImpact),
      provenance,
      sharing: {
        activeConsents: consents,
        rules: { ...DEFAULT_RULES, methodologyVersion: METHODOLOGY_VERSION },
        explanation: consents
          ? "If figures are published, any figure from fewer than 5 farms, or where one farm is more than 60% of the total, is hidden. Figures are labelled as participants' totals, never national ones."
          : "Nothing from this farm is shared. If you ever join a programme, figures from fewer than 5 farms, or where one farm is more than 60% of the total, are hidden.",
      },
    };
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Census-ready summary
// ---------------------------------------------------------------------------------------------------------------------

const AGE_BANDS: Array<[string, number, number]> = [["Under 3 weeks", 0, 20], ["3 to 8 weeks", 21, 55], ["8 to 18 weeks", 56, 125], ["18 weeks to 1 year", 126, 364], ["Over 1 year", 365, Infinity]];
const typeOf = (b: { productionType: string | null; species: string }) => b.productionType === "LAYER" || /layer/i.test(b.species) ? "Layers" : b.productionType === "BROILER" || /broiler/i.test(b.species) ? "Broilers" : "Other poultry";

export async function censusSummary(now = new Date()) {
  const farmId = currentFarmId();
  return prisma.$transaction(async (tx) => {
    const [farm, profileRow, flocks, users, penRows] = await Promise.all([
      tx.farm.findUnique({ where: { id: farmId }, select: { name: true } }),
      tx.setting.findUnique({ where: { farmId_key: { farmId, key: "FARM_PROFILE_V1" } }, select: { value: true } }),
      tx.batch.findMany({ where: { farmId, status: "ACTIVE" }, select: { id: true, name: true, species: true, productionType: true, layerStage: true, breed: true, sex: true, hatchDate: true, startDate: true, placementHouse: true } }),
      tx.user.groupBy({ by: ["role"], where: { farmId }, _count: { _all: true } }),
      tx.setting.findMany({ where: { farmId, key: { startsWith: "PEN::" } }, select: { key: true, value: true } }),
    ]);
    let profile: ReturnType<typeof farmSetupSchema.parse> | null = null;
    try { const parsed = farmSetupSchema.safeParse(JSON.parse(profileRow?.value ?? "null")); profile = parsed.success ? parsed.data : null; } catch { profile = null; }

    // Poultry by type, age band and sex, from the flock ledger.
    const rows: Array<{ type: string; band: string; sex: string; birds: number; flocks: string[] }> = [];
    const unknownAge: string[] = [];
    for (const b of flocks) {
      const ledger = await loadFlockLedger(tx, b.id);
      const live = ledger?.balance.ok ? (ledger.balance.live as number) : null;
      if (!live) continue;
      const born = b.hatchDate ?? b.startDate;
      const ageDays = Math.floor((now.getTime() - born.getTime()) / DAY);
      if (!b.hatchDate) unknownAge.push(b.name);
      const band = AGE_BANDS.find(([, lo, hi]) => ageDays >= lo && ageDays <= hi)?.[0] ?? "Unknown";
      // Mixed first: "Mixed" starts with M. Whole words only, so "Male" never matches "Mixed" and "F" means female.
      const raw = (b.sex ?? "").trim();
      const sex = /\b(mix(ed)?|straight.?run|as.?hatched|both)\b/i.test(raw) ? "Mixed"
        : /^(f|female|females|hens?|pullets?)$/i.test(raw) ? "Female"
        : /^(m|male|males|cocks?|cockerels?|roosters?)$/i.test(raw) ? "Male" : "Not recorded";
      const type = typeOf(b);
      const row = rows.find((r) => r.type === type && r.band === band && r.sex === sex);
      if (row) { row.birds += live; row.flocks.push(b.name); } else rows.push({ type, band, sex, birds: live, flocks: [b.name] });
    }

    // Housing: pens from the farm profile, and pens set up on the Pens page (by name, once).
    const pens = new Map<string, { name: string; areaM2: number | null; capacity: number | null; status: string | null }>();
    for (const p of profile?.pens ?? []) {
      const toM = (v: number) => (profile?.unit === "ft" ? v * 0.3048 : v);
      pens.set(p.name.toLowerCase(), { name: p.name, areaM2: Math.round(toM(p.length) * toM(p.width) * 10) / 10, capacity: p.capacity, status: p.status });
    }
    for (const r of penRows) {
      if (r.key.includes("::name::")) continue;
      try {
        const v = JSON.parse(r.value) as { name?: string; lengthM?: number; widthM?: number; capacity?: number };
        if (v?.name && !pens.has(v.name.toLowerCase())) pens.set(v.name.toLowerCase(), { name: v.name, areaM2: v.lengthM && v.widthM ? Math.round(v.lengthM * v.widthM * 10) / 10 : null, capacity: typeof v.capacity === "number" ? v.capacity : null, status: null });
      } catch { /* not a pen */ }
    }
    const penList = [...pens.values()];
    const houses = [...new Set(flocks.map((f) => f.placementHouse).filter(Boolean) as string[])];
    const roleLabel: Record<string, string> = { OWNER: "Owners", MANAGER: "Supervisors", WORKER: "Farm hands", READ_ONLY: "Read only" };

    return {
      preparedAt: now.toISOString(),
      holding: { name: farm?.name ?? null, country: profile?.country || null, parish: profile?.parish || null, community: profile?.community || null, operation: profile?.operation || null },
      poultry: { rows: rows.sort((a, b) => a.type.localeCompare(b.type) || AGE_BANDS.findIndex(([n]) => n === a.band) - AGE_BANDS.findIndex(([n]) => n === b.band)), totalBirds: rows.reduce((s, r) => s + r.birds, 0), ageFromStartDate: unknownAge },
      housing: { pens: penList, totalCapacity: penList.some((p) => p.capacity != null) ? penList.reduce((s, p) => s + (p.capacity ?? 0), 0) : null, totalAreaM2: penList.some((p) => p.areaM2 != null) ? Math.round(penList.reduce((s, p) => s + (p.areaM2 ?? 0), 0) * 10) / 10 : null, housesNamed: houses },
      labour: { teamByRole: users.map((u) => ({ role: roleLabel[u.role] ?? u.role, people: u._count._all })) },
      notRecorded: [
        "Total land area and how the land is used",
        "Irrigation",
        "Age and condition of each building",
        "Household members and employees: sex, age, education, months worked a year and hours a day",
        "Trees, crops and other animals on the holding",
      ],
    };
  });
}
