import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { currentFarmId } from "@/lib/operations";
import { loadFlockLedger } from "@/lib/flock-ledger";
import { convertFeed } from "@/lib/feed-entry";
import { captureForm, checkCaptureValues, saleableEggs } from "@/lib/capture-forms.mjs";
import { validateEggCollectionInput, isCollectionDateWithinWithdrawal } from "@/lib/poultry-metrics.mjs";
import { ledgerHensOnDate } from "@/lib/egg-live-hens.mjs";
import { meterUsage, tankUsage } from "@/lib/farm-engine.mjs";
import { actorMayRecord, actorSchema, captureContext, captureRespond, requestIdSchema, signedCapture } from "@/lib/oriya-capture";

export const runtime = "nodejs";

/**
 * Checks a filled capture form WITHOUT saving anything (docs/whatsapp-capture/HANDOVER_PROMPT.md section 5): each
 * answer's problem in plain words, what is still missing, what will change ("Broilers: 1,000 -> 997 birds"), and
 * records already on that day that may be the same thing. Oriya shows this before the farmer says YES. Saving runs
 * every check again; nothing here is trusted later.
 */
const schema = z.strictObject({
  purpose: z.literal("flockence.capture.check.v1"),
  farmId: z.string(),
  requestId: requestIdSchema,
  actor: actorSchema,
  formId: z.string().max(40),
  version: z.number().int().positive(),
  values: z.record(z.string().max(40), z.union([z.string().max(1000), z.number(), z.null()])),
});

type Change = { label: string; before: number | null; after: number | null; unit: string };
type Possible = { kind: string; date: string; summary: string; recordedAt: string };

const dayStart = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const startDay = (d: Date) => dayStart(d.toISOString().slice(0, 10));

export async function POST(request: Request) {
  return signedCapture(request, schema, "check", 60, 8192, async ({ body }) => {
    if (!actorMayRecord(body.actor)) return captureRespond({ error: "ROLE_CANNOT_RECORD" }, 403);
    const form = captureForm(body.formId, body.version);
    if (!form) return captureRespond({ error: "UNKNOWN_FORM" }, 404);
    const context = await captureContext();
    const checked = checkCaptureValues(form, body.values, context);
    const errors = { ...checked.errors };
    const changes: Change[] = [];
    const derived: Record<string, number | null> = {};
    const possibleDuplicates: Possible[] = [];
    const v = checked.values;
    const farmId = currentFarmId();
    const warnings: string[] = [];

    if (typeof v.batchId === "string" && typeof v.date === "string" && !errors.batchId && !errors.date) {
      const batchId = v.batchId;
      const isoDate = v.date;
      const date = dayStart(v.date);
      await prisma.$transaction(async (tx) => {
        const batch = await tx.batch.findFirst({
          where: { id: batchId, farmId },
          select: { name: true, startDate: true, productionType: true, species: true, layerStage: true },
        });
        if (!batch) { errors.batchId = "That flock is not on this farm."; return; }
        if (date < startDay(batch.startDate)) { errors.date = "That day is before this flock was placed."; return; }

        if (form.id === "mortality") {
          const ledger = await loadFlockLedger(tx, batchId, date);
          const live = ledger?.balance.ok ? ledger.balance.live ?? null : null;
          if (live == null) errors.batchId = ledger?.balance.error ?? "This flock's records do not add up on that day. Check them in Flockence first.";
          const quantity = typeof v.quantity === "number" ? v.quantity : null;
          if (live != null && quantity != null && quantity > live) errors.quantity = `Only ${live} birds were in this flock on that day.`;
          derived.liveBirdsBefore = live;
          derived.liveBirdsAfter = live != null && quantity != null && !errors.quantity ? live - quantity : null;
          changes.push({ label: `${batch.name}: birds`, before: live, after: derived.liveBirdsAfter, unit: "birds" });
          const same = await tx.mortalityEvent.findMany({
            where: { batchId, date }, orderBy: { createdAt: "desc" }, take: 5,
            select: { quantity: true, kind: true, reason: true, createdAt: true },
          });
          for (const row of same) possibleDuplicates.push({
            kind: "mortality", date: isoDate,
            summary: `${row.quantity} ${row.kind.toLowerCase()}${row.reason ? ` (${row.reason.slice(0, 60)})` : ""}`,
            recordedAt: row.createdAt.toISOString(),
          });
        }

        if (form.id === "feed-usage" && typeof v.amount === "number" && typeof v.unit === "string" && !errors.amount && !errors.unit) {
          const conv = await convertFeed(tx, farmId, {
            amount: v.amount, unit: v.unit,
            feedProductId: typeof v.feedProductId === "string" ? v.feedProductId : null,
            measureId: typeof v.measureId === "string" ? v.measureId : null,
          });
          // A bag with no known weight, or a measure with no weight, is asked about, never guessed.
          if (!conv.ok) errors.unit = conv.error;
          else if (conv.kg <= 0) errors.amount = "Give how much feed was used.";
          derived.quantityKg = conv.ok ? Math.round(conv.kg * 1000) / 1000 : null;
          if (conv.ok) changes.push({ label: `${batch.name}: feed used that day`, before: null, after: derived.quantityKg, unit: "kg" });
          const same = await tx.feedUsage.findMany({
            where: { batchId, date }, orderBy: { createdAt: "desc" }, take: 5,
            select: { quantityKg: true, feedType: true, createdAt: true },
          });
          for (const row of same) possibleDuplicates.push({
            kind: "feed-usage", date: isoDate,
            summary: `${Number(row.quantityKg)} kg ${row.feedType}`.slice(0, 120),
            recordedAt: row.createdAt.toISOString(),
          });
        }

        if (form.id === "egg-collection") {
          if (!(batch.productionType === "LAYER" || batch.species.toUpperCase() === "LAYER")) { errors.batchId = "That flock is not a layer flock."; return; }
          // The flock's stage on that day, worked out exactly as the egg collection route does.
          const endOfDay = new Date(date.getTime() + 86400000);
          const [onDate, next, count] = await Promise.all([
            tx.layerStageEvent.findFirst({ where: { farmId, batchId, date: { lt: endOfDay } }, orderBy: [{ date: "desc" }, { createdAt: "desc" }], select: { toStage: true } }),
            tx.layerStageEvent.findFirst({ where: { farmId, batchId, date: { gte: endOfDay } }, orderBy: [{ date: "asc" }, { createdAt: "asc" }], select: { fromStage: true } }),
            tx.layerStageEvent.count({ where: { farmId, batchId } }),
          ]);
          const stage = onDate?.toStage ?? next?.fromStage ?? (count === 0 ? batch.layerStage : null);
          if (stage !== "LAYING") {
            errors.date = stage
              ? `This flock was in the ${String(stage).replaceAll("_", " ").toLowerCase()} stage on that day. Eggs are recorded only in the Laying stage.`
              : "No Laying stage covers that day. Check the flock's stage history in Flockence first.";
            return;
          }
          const hens = ledgerHensOnDate(await loadFlockLedger(tx, batchId, date), isoDate);
          derived.liveHens = hens.ok ? hens.live : null;
          if (!hens.ok) errors.batchId = hens.error;
          const saleable = saleableEggs(v);
          derived.saleableEggs = saleable;
          if (typeof v.totalEggs === "number" && saleable == null) errors.totalEggs = "The other eggs add up to more than the total. Check the numbers.";
          if (hens.ok && saleable != null) {
            const result = validateEggCollectionInput({
              ...v, liveHens: hens.live, totalEggs: v.totalEggs, saleableEggs: saleable,
              dirtyEggs: v.dirtyEggs, crackedEggs: v.crackedEggs, floorEggs: v.floorEggs, rejectedEggs: v.rejectedEggs,
              grades: [{ grade: "UNGRADED", quantity: saleable }],
            });
            if (!result.valid) errors.totalEggs = result.errors.join(" ");
            else if (typeof v.totalEggs === "number" && v.totalEggs > hens.live * 2) warnings.push(`${v.totalEggs} eggs from ${hens.live} hens is more than two a hen. Check the total.`);
            if (typeof v.totalEggs === "number") changes.push({ label: `${batch.name}: eggs that day`, before: null, after: v.totalEggs, unit: "eggs" });
          }
          // A second collection for the same flock and day replaces the first in the app, size split included.
          const existing = await tx.eggCollection.findUnique({
            where: { batchId_date: { batchId, date } },
            select: { totalEggs: true, saleableEggs: true, createdAt: true, grades: { select: { grade: true, quantity: true } } },
          });
          if (existing) {
            const sized = existing.grades.some((g) => g.grade !== "UNGRADED" && g.quantity > 0);
            possibleDuplicates.push({
              kind: "egg-collection", date: isoDate,
              summary: `${existing.totalEggs} eggs (${existing.saleableEggs} saleable)${sized ? ", sorted by size" : ""}`,
              recordedAt: existing.createdAt.toISOString(),
            });
            const before = changes.find((c) => c.unit === "eggs");
            if (before) before.before = existing.totalEggs;
            warnings.push(`Saving REPLACES the ${existing.totalEggs} eggs already recorded for that day${sized ? " and their size split" : ""}. To add more eggs, give the new full-day total.`);
          }
          const treatments = await tx.treatment.findMany({
            where: { farmId, batchId, startedAt: { lt: endOfDay }, OR: [{ status: "ACTIVE", withdrawalClearsAt: null }, { withdrawalClearsAt: { gt: date } }] },
            select: { productName: true, startedAt: true, withdrawalClearsAt: true }, take: 5,
          });
          const blocking = treatments.filter((t) => isCollectionDateWithinWithdrawal(t.startedAt, t.withdrawalClearsAt, date));
          if (blocking.length) warnings.push(`These eggs are under a medicine withdrawal (${blocking.map((t) => t.productName).join(", ").slice(0, 120)}). They will be recorded but cannot be sold.`);
        }
      });
    }

    if (form.id === "water-reading" && typeof v.source === "string" && typeof v.kind === "string" && typeof v.readingL === "number" && !errors.source && !errors.kind && !errors.readingL) {
      const source = v.source;
      const kind = v.kind;
      const readingL = v.readingL;
      const readAt = typeof v.readAt === "string" && !errors.readAt ? new Date(v.readAt) : new Date();
      const prev = await prisma.waterReading.findFirst({
        where: { farmId, source, kind, readAt: { lt: readAt } }, orderBy: { readAt: "desc" },
        select: { readingL: true, readAt: true },
      });
      // Usage since the last reading, the same arithmetic the app shows after saving. Unknown is shown as unknown.
      const [interval] = !prev ? [null] : kind === "METER"
        ? meterUsage([{ at: prev.readAt, reading: Number(prev.readingL) }, { at: readAt, reading: readingL }])
        : tankUsage([{ at: prev.readAt, levelL: Number(prev.readingL) }, { at: readAt, levelL: readingL, addedL: typeof v.addedL === "number" ? v.addedL : 0, otherUseL: typeof v.otherUseL === "number" ? v.otherUseL : 0 }]);
      derived.usedSinceLastL = interval && interval.status === "MEASURED" ? interval.litres : null;
      if (!prev) warnings.push(`This is the first reading for ${source}. Water used is worked out from the next reading.`);
      else if (interval?.note) warnings.push(String(interval.note));
      if (prev) changes.push({ label: `${source}: reading`, before: Number(prev.readingL), after: readingL, unit: "L" });
      if (typeof v.readAt === "string" && !errors.readAt) {
        const same = await prisma.waterReading.findMany({
          where: { farmId, source, kind, readAt: { gte: new Date(readAt.getTime() - 3600000), lte: new Date(readAt.getTime() + 3600000) } },
          take: 3, select: { readingL: true, readAt: true, createdAt: true },
        });
        for (const row of same) possibleDuplicates.push({
          kind: "water-reading", date: row.readAt.toISOString(), summary: `${Number(row.readingL)} L`, recordedAt: row.createdAt.toISOString(),
        });
      }
    }

    const complete = !checked.missing.length && !Object.keys(errors).length;
    return captureRespond({
      version: 1, formId: form.id, formVersion: form.version, values: v, errors, missing: checked.missing, complete,
      derived, changes, possibleDuplicates, warnings,
      note: possibleDuplicates.length ? "Similar records already exist. Ask whether this is a new one, a correction, or the same thing." : null,
    });
  });
}
