import type { Prisma } from "@prisma/client";
import { BIRD_EVENT_TYPES, birdBalance, type BirdEvent } from "./farm-engine.mjs";

/**
 * The one place that works out how many birds a flock has, from the recorded events:
 *   birds placed (Batch.initialChicks) + BirdMovement ADDITION − MortalityEvent (died, culled, missing)
 *   − SlaughterEvent.sentQuantity, with real head counts (BirdCount rows typed in by a person) as observations.
 *
 * BirdCount rows whose note starts "Calculated after" are projections: shortcuts other pages read. They are never
 * trusted here and can be thrown away and rebuilt at any time with rebuildBirdProjections().
 */
type Tx = Prisma.TransactionClient;

export const PROJECTION_PREFIX = "Calculated after";
const isObservation = (note: string | null) => !note || (!note.startsWith(PROJECTION_PREFIX) && note !== "Initial count");
const KIND_TO_EVENT: Record<string, "MORTALITY" | "CULL" | "MISSING"> = { DIED: "MORTALITY", CULLED: "CULL", MISSING: "MISSING" };

export type FlockLedger = Awaited<ReturnType<typeof loadFlockLedger>>;

export async function loadFlockLedger(tx: Tx, batchId: string, asOf?: Date) {
  const batch = await tx.batch.findFirst({ where: { id: batchId }, select: { id: true, name: true, initialChicks: true, startDate: true, status: true, placementHouse: true } });
  if (!batch) return null;
  const until = asOf ? { lte: asOf } : undefined;
  const [deaths, sent, moves, counts] = await Promise.all([
    tx.mortalityEvent.findMany({ where: { batchId, ...(until ? { date: until } : {}) }, select: { id: true, quantity: true, kind: true, date: true, createdAt: true, reason: true } }),
    tx.slaughterEvent.findMany({ where: { batchId, ...(until ? { date: until } : {}) }, select: { id: true, sentQuantity: true, date: true, createdAt: true } }),
    tx.birdMovement.findMany({ where: { batchId, voidedAt: null, ...(until ? { date: until } : {}) }, select: { id: true, type: true, quantity: true, date: true, createdAt: true, fromHouse: true, toHouse: true } }),
    tx.birdCount.findMany({ where: { batchId, ...(until ? { date: until } : {}) }, select: { liveCount: true, date: true, createdAt: true, note: true } }),
  ]);
  const balance = ledgerBalance(batch, { deaths, sent, moves, counts }, asOf);
  // Birds that ever joined this flock: added, moved in from a split or merge, or received from another farm. Birds the
  // processor sent back were already counted when they left.
  const added = moves.filter(m => m.type === "ADDITION" || m.type === "LINEAGE_IN" || m.type === "FARM_TRANSFER_IN").reduce((s, m) => s + m.quantity, 0);
  return { batch, balance, everInFlock: batch.initialChicks + added };
}

type Count = { liveCount: number; date: Date; createdAt: Date; note: string | null };

/**
 * The flock's bird balance from rows already loaded: the one calculation behind loadFlockLedger. Pages that load many
 * flocks at once (the dashboard) fetch the rows in bulk and call this per flock, so they show the same number as the
 * flock ledger without a query per flock. Projection rows ("Calculated after") are ignored, as in the ledger.
 */
export function ledgerBalance(batch: { initialChicks: number; placementHouse: string | null }, rows: { deaths: Death[]; sent: Sent[]; moves: Move[]; counts: Count[] }, asOf?: Date) {
  const events = toBirdEvents(rows.deaths, rows.sent, rows.moves);
  const headCounts = rows.counts.filter(c => isObservation(c.note)).map(c => ({ count: c.liveCount, date: c.date, createdAt: c.createdAt }));
  return birdBalance({ initialBirds: batch.initialChicks, events, headCounts, asOf, placementHouse: batch.placementHouse });
}

/** Live birds from rows already loaded, or null when the flock's records do not add up (never 0 in its place). */
export function ledgerLive(batch: { initialChicks: number; placementHouse: string | null }, rows: { deaths: Death[]; sent: Sent[]; moves: Move[]; counts: Count[] }, asOf?: Date): number | null {
  const balance = ledgerBalance(batch, rows, asOf);
  return balance.ok && typeof balance.live === "number" ? balance.live : null;
}

type Death = { quantity: number; kind: string; date: Date; createdAt: Date };
type Sent = { sentQuantity: number; date: Date; createdAt: Date };
type Move = { type: string; quantity: number; date: Date; createdAt: Date; fromHouse: string | null; toHouse: string | null };

/** The one mapping from records to bird events. Every population figure (ledger, feed per bird, insights) uses it. */
export function toBirdEvents(deaths: Death[], sent: Sent[], moves: Move[]): BirdEvent[] {
  return [
    ...deaths.map(d => ({ type: KIND_TO_EVENT[d.kind] ?? "MORTALITY", quantity: d.quantity, date: d.date, createdAt: d.createdAt })),
    ...sent.map(s => ({ type: "SLAUGHTER", quantity: s.sentQuantity, date: s.date, createdAt: s.createdAt })),
    // A house TRANSFER is two events that cancel out; every other movement type is one event of its own kind.
    ...moves.flatMap((m): BirdEvent[] => m.type === "TRANSFER"
      ? [
          { type: "TRANSFER_OUT", quantity: m.quantity, date: m.date, createdAt: m.createdAt, fromHouse: m.fromHouse },
          { type: "TRANSFER_IN", quantity: m.quantity, date: m.date, createdAt: m.createdAt, toHouse: m.toHouse },
        ]
      : [{ type: m.type, quantity: m.quantity, date: m.date, createdAt: m.createdAt, house: m.toHouse ?? m.fromHouse }]),
  ];
}

/**
 * Bird movements in the shape the snapshot helpers (reconcileLiveBirdsFromSnapshot, calculateLiveBirdsAtDate) take:
 * house transfers are left out (the flock total does not change) and add: true marks birds joining the flock.
 */
export function snapshotMovements(moves: Array<{ type: string; quantity: number; date: Date; createdAt: Date }>) {
  return moves.filter((m) => m.type !== "TRANSFER" && (BIRD_EVENT_TYPES as Record<string, number>)[m.type] !== undefined)
    .map((m) => ({ quantity: m.quantity, date: m.date, createdAt: m.createdAt, add: (BIRD_EVENT_TYPES as Record<string, number>)[m.type] > 0 }));
}

/** Every bird event of a flock (no head counts), for figures that work out the population day by day. */
export async function flockBirdEvents(tx: Tx, batchId: string): Promise<BirdEvent[]> {
  const [deaths, sent, moves] = await Promise.all([
    tx.mortalityEvent.findMany({ where: { batchId }, select: { quantity: true, kind: true, date: true, createdAt: true } }),
    tx.slaughterEvent.findMany({ where: { batchId }, select: { sentQuantity: true, date: true, createdAt: true } }),
    tx.birdMovement.findMany({ where: { batchId, voidedAt: null }, select: { type: true, quantity: true, date: true, createdAt: true, fromHouse: true, toHouse: true } }),
  ]);
  return toBirdEvents(deaths, sent, moves);
}

/** Live birds on a date, or throws with a reason a person can act on. */
export async function liveBirdsOn(tx: Tx, batchId: string, date: Date) {
  const ledger = await loadFlockLedger(tx, batchId, date);
  if (!ledger) throw new Error("Flock not found.");
  if (!ledger.balance.ok) throw new Error(ledger.balance.error ?? "The live bird count could not be worked out from the flock's records.");
  return ledger.balance.live as number;
}

/**
 * Throw away every projection row and write one per addition date, so pages that read "the latest bird count" agree with
 * the ledger after a correction. Head counts and the initial count are never touched.
 */
export async function rebuildBirdProjections(tx: Tx, batchId: string) {
  await tx.birdCount.deleteMany({ where: { batchId, note: { startsWith: PROJECTION_PREFIX } } });
  const additions = await tx.birdMovement.findMany({ where: { batchId, type: "ADDITION", voidedAt: null }, select: { date: true }, orderBy: { date: "asc" } });
  const days = [...new Set(additions.map(a => a.date.toISOString().slice(0, 10)))];
  for (const d of days) {
    const date = new Date(d + "T00:00:00.000Z");
    const live = await liveBirdsOn(tx, batchId, date);
    await tx.birdCount.create({ data: { batchId, date, liveCount: live, note: PROJECTION_PREFIX + " bird addition" } });
  }
}

/** Close a flock that has no birds left; used after any loss or slaughter. Returns the live count. */
export async function closeIfEmpty(tx: Tx, batchId: string, statusWhenEmpty: "CLOSED" | "SLAUGHTERED" = "CLOSED") {
  const ledger = await loadFlockLedger(tx, batchId);
  if (!ledger || !ledger.balance.ok) return null;
  if (ledger.balance.live === 0 && ledger.batch.status === "ACTIVE") await tx.batch.update({ where: { id: batchId }, data: { status: statusWhenEmpty } });
  return ledger.balance.live as number;
}
