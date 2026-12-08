import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { currentFarmId } from "@/lib/operations";
import { loadFlockLedger } from "@/lib/flock-ledger";
import { convertFeed } from "@/lib/feed-entry";
import { captureForm, checkCaptureValues } from "@/lib/capture-forms.mjs";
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

    if (typeof v.batchId === "string" && typeof v.date === "string" && !errors.batchId && !errors.date) {
      const batchId = v.batchId;
      const isoDate = v.date;
      const date = dayStart(v.date);
      await prisma.$transaction(async (tx) => {
        const batch = await tx.batch.findFirst({ where: { id: batchId, farmId }, select: { name: true, startDate: true } });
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
      });
    }

    const complete = !checked.missing.length && !Object.keys(errors).length;
    return captureRespond({
      version: 1, formId: form.id, formVersion: form.version, values: v, errors, missing: checked.missing, complete,
      derived, changes, possibleDuplicates,
      note: possibleDuplicates.length ? "Records already exist for this flock on that day. Ask whether this is a new one, a correction, or the same thing." : null,
    });
  });
}
