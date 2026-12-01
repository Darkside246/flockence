import { prisma } from "@/lib/prisma";
import { currentFarmId } from "@/lib/operations";
import { loadFlockLedger } from "@/lib/flock-ledger";
import { feedStoreReport } from "@/lib/ledger-gaps";
import { farmSetupSchema } from "@/lib/farm-setup";
import { DEFAULT_RULES, METHODOLOGY_VERSION } from "@/lib/publishing-rules.mjs";

/**
 * AgriData 1c, for the farm itself: how complete and consistent its records are, and a census-ready summary. Both
 * read only this farm's own records, share nothing, and say "not recorded" rather than guess.
 */

const DAY = 86_400_000;
const dayKey = (d: Date) => d.toISOString().slice(0, 10);

export type QualityIssue = { area: "FLOCK" | "FEED" | "DAILY_CHECK"; severity: "CHECK" | "FIX"; title: string; detail: string; href?: string };

export async function dataQuality(now = new Date()) {
  const farmId = currentFarmId();
  // Its own transaction, so it runs first: the restricted database mode refuses nested transactions.
  const stores = await feedStoreReport();
  return prisma.$transaction(async (tx) => {
    const flocks = await tx.batch.findMany({ where: { farmId, status: "ACTIVE" }, select: { id: true, name: true, startDate: true } });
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
    const since = new Date(now.getTime() - 14 * DAY);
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
      issues,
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
