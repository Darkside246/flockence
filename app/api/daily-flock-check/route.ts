import { setRecordChannel } from "@/lib/farm-scope";
import { offlineEventId } from "@/lib/offline-event";
import { MISSING_KEY_MESSAGE, SUBMISSION_KEY } from "@/lib/submission-rules.mjs";
import { NextResponse } from "next/server";
import { currentUserOrResponse, currentUserOrRoleResponse } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";
import { currentFarmId, ensureFarm } from "@/lib/operations";
import { lockFlockOperations } from "@/lib/poultry-lock";
import { calendarDateInTimeZone, isCalendarDateNotFuture, parseCalendarDate } from "@/lib/poultry-metrics.mjs";
import { meterUsage, tankUsage } from "@/lib/farm-engine.mjs";
import { convertFeed } from "@/lib/feed-entry";
import { closeIfEmpty, liveBirdsOn, loadFlockLedger } from "@/lib/flock-ledger";
import { penRecordDenied } from "@/lib/pen-access";
import { mergeDailyCheck, mergeWeight, type CheckConflict, type SaveMode } from "@/lib/record-revision-rules.mjs";
import { recordRevision } from "@/lib/record-revisions";

/** The day already has a check and some typed readings differ from it: the person chooses (inventory fix 1). */
class CheckConflictError extends Error {
  existing: { id: string; updatedAt: string };
  conflicts: CheckConflict[];
  constructor(existing: { id: string; updatedAt: string }, conflicts: CheckConflict[]) { super("DAILY_CHECK_CONFLICT"); this.existing = existing; this.conflicts = conflicts; }
}
const CLEARABLE = ["temperatureC", "humidityPercent", "ammoniaPpm", "litterCondition", "waterLiters", "avgWeightKg", "pantingObserved", "wingSpreadingObserved", "notes"];

function invalidNumber(value: unknown, min = 0) {
  return value !== "" && value != null && validNumber(value, min) === null;
}

function validNumber(value: unknown, min = 0) {
  if (value === "" || value == null) return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= min ? n : null;
}

export async function GET(request: Request) {
  const session = await currentUserOrResponse(request);
  if (session.response) return session.response;
  await ensureFarm();
  const { searchParams } = new URL(request.url);
  const batchId = searchParams.get("batchId");
  const rows = await prisma.dailyFlockCheck.findMany({
    where: { farmId: currentFarmId(), ...(batchId ? { batchId } : {}) },
    include: { batch: true },
    orderBy: { date: "desc" },
    take: 100,
  });
  return NextResponse.json(rows);
}

export async function POST(request: Request) {
  const session = await currentUserOrRoleResponse(request);
  if (session.response) return session.response;
  try {
    await ensureFarm();
    const input = await request.json();
    const syncId = input.offline === undefined ? undefined : offlineEventId(request, input.offline, session.user);
    if (syncId === null) return NextResponse.json({ error: "Sign in as the original farm account to sync this entry." }, { status: 403 });
    // Inventory fix 3: the check and the deaths, feed, water and weight it saves are marked as made by the daily check
    // (a synced offline check stays OFFLINE).
    if (!syncId) setRecordChannel("DAILY_CHECK");
    if (syncId && Object.keys(input).some(key => !["batchId", "date", "feedKg", "offline"].includes(key))) {
      return NextResponse.json({ error: "Offline feed entries accept only the flock, date and feed amount." }, { status: 400 });
    }
    const batchId = String(input.batchId || "");
    const penDenied = await penRecordDenied(session.user, { batchId });
    if (penDenied) return penDenied;
    // Owner, 2026-11-02: deaths are easy to record, live birds are hard to count. The live count is optional: left
    // blank, it is worked out from the starting birds, recorded deaths and birds sent to slaughter; a number typed in
    // is a head count and becomes the new starting point.
    const counted = input.liveCount !== "" && input.liveCount != null;
    const countedLive = counted ? Number(input.liveCount) : null;
    // Deaths are counted first, then the live count follows from them. Deaths typed here are saved as a mortality record
    // for the same day, in the same step as the check, so the two can never disagree.
    const diedText = input.diedCount === "" || input.diedCount == null ? "" : String(input.diedCount);
    const diedCount = diedText === "" ? 0 : Number(diedText);
    if (!Number.isSafeInteger(diedCount) || diedCount < 0) {
      return NextResponse.json({ error: "Birds that died must be a whole number of 0 or more." }, { status: 400 });
    }
    const culledText = input.culledCount === "" || input.culledCount == null ? "" : String(input.culledCount);
    const culledCount = culledText === "" ? 0 : Number(culledText);
    if (!Number.isSafeInteger(culledCount) || culledCount < 0) {
      return NextResponse.json({ error: "Birds culled must be a whole number of 0 or more." }, { status: 400 });
    }
    const disposal = ["BURIED", "BURNED", "COMPOSTED", "RENDERED", "COLLECTED"].includes(String(input.disposal)) ? String(input.disposal) : null;
    const diedReason = typeof input.diedReason === "string" && input.diedReason.trim() ? input.diedReason.trim().slice(0, 120) : null;
    const submissionId = typeof input.submissionId === "string" && SUBMISSION_KEY.test(input.submissionId) ? input.submissionId : null;
    // Inventory fix 2: deaths, culls, feed and water saved with the check are keyed, so a resend never counts them twice.
    if (!submissionId && !syncId) return NextResponse.json({ error: MISSING_KEY_MESSAGE, code: "SUBMISSION_KEY_REQUIRED" }, { status: 400 });
    // A second save for the same day (inventory fix 1): none = fill and add, refused if a reading differs; ADD = keep the
    // recorded reading where they differ; EDIT = replace it (needs the version the person opened). Blank = unchanged.
    const mode: SaveMode | null = input.mode === "ADD" || input.mode === "EDIT" ? input.mode : null;
    if (input.mode != null && !mode) return NextResponse.json({ error: "Choose whether to keep the recorded readings or replace them." }, { status: 400 });
    const expectedUpdatedAt = typeof input.expectedUpdatedAt === "string" ? input.expectedUpdatedAt : null;
    if (mode === "EDIT" && !expectedUpdatedAt) return NextResponse.json({ error: "Open the day's check again before replacing its readings." }, { status: 400 });
    const clear = Array.isArray(input.clear) ? input.clear.filter((f: unknown): f is string => typeof f === "string" && CLEARABLE.includes(f)) : [];
    const dateText = String(input.date || "");
    if (!batchId || !dateText || (counted && (!Number.isSafeInteger(countedLive) || countedLive! < 0))) {
      return NextResponse.json({ error: "Batch and date are required, and a counted live bird number must be a whole number of 0 or more." }, { status: 400 });
    }

    const batch = await prisma.batch.findFirst({ where: { id: batchId, farmId: currentFarmId() }, select: { id: true, startDate: true, initialChicks: true } });
    if (!batch) return NextResponse.json({ error: "Batch not found." }, { status: 404 });

    const date = parseCalendarDate(dateText);
    if (!date || !isCalendarDateNotFuture(date)) {
      return NextResponse.json({ error: "Enter a valid current or historical calendar date for the flock check." }, { status: 400 });
    }
    if (countedLive != null && countedLive > batch.initialChicks) {
      return NextResponse.json({ error: "Live bird count cannot exceed the flock's initial bird count." }, { status: 400 });
    }
    const batchStartDate = new Date(`${batch.startDate.toISOString().slice(0, 10)}T00:00:00.000Z`);
    if (date < batchStartDate) {
      return NextResponse.json({ error: "A flock check cannot be dated before the flock start date." }, { status: 400 });
    }

    // Feed can be entered the way the farm counts it (bags, kg, g, lb or its own scoop or pan); it is stored as kg.
    let feedKg = validNumber(input.feedKg);
    let feedEntry: { enteredQuantity: number; enteredUnit: string; basis: string } | null = null;
    const feedProductId = typeof input.feedProductId === "string" && input.feedProductId ? input.feedProductId : null;
    if (input.feedAmount !== undefined && input.feedAmount !== null && input.feedAmount !== "") {
      const conv = await prisma.$transaction(tx => convertFeed(tx, currentFarmId(), { amount: input.feedAmount, unit: input.feedUnit, feedProductId, measureId: typeof input.feedMeasureId === "string" ? input.feedMeasureId : null }));
      if (!conv.ok) return NextResponse.json({ error: conv.error }, { status: 400 });
      feedKg = conv.kg;
      feedEntry = { enteredQuantity: conv.enteredQuantity, enteredUnit: conv.enteredUnit, basis: conv.basis };
    }
    // Offline checks carry kilograms; a converted entry (bags, pounds, a scoop) is checked by its own conversion above.
    if (syncId && !feedEntry && (feedKg == null || feedKg > 999999999 || Number(feedKg.toFixed(3)) !== feedKg)) {
      return NextResponse.json({ error: "Enter feed in kilograms with three decimal places or fewer." }, { status: 400 });
    }
    // What happened to the feed put out: still in the feeders at the end of the day, spilt or spoiled, or taken back to
    // the store. Only what was weighed is recorded; eaten is worked out from these, never typed in.
    const leftoverKg = validNumber(input.leftoverKg), spillageKg = validNumber(input.spillageKg), returnedKg = validNumber(input.returnedKg);
    if ([input.leftoverKg, input.spillageKg, input.returnedKg].some(v => invalidNumber(v))) {
      return NextResponse.json({ error: "Feed left, spilt and returned must be zero or more kilograms." }, { status: 400 });
    }
    if ((leftoverKg != null || spillageKg != null || returnedKg != null) && feedKg == null) {
      return NextResponse.json({ error: "Enter the feed put out before what was left, spilt or returned." }, { status: 400 });
    }
    if (feedKg != null && (spillageKg ?? 0) + (returnedKg ?? 0) > feedKg) {
      return NextResponse.json({ error: "Spilt and returned feed cannot be more than the feed put out." }, { status: 400 });
    }
    // A water meter or tank reading: the litres used are worked out from the reading before it, so they are not typed twice.
    const waterReadingL = validNumber(input.waterReadingL);
    const waterSource = typeof input.waterSource === "string" && input.waterSource.trim() ? input.waterSource.trim().slice(0, 80) : null;
    const waterKind = input.waterKind === "TANK" ? "TANK" : "METER";
    const waterAddedL = validNumber(input.waterAddedL);
    if (invalidNumber(input.waterReadingL) || invalidNumber(input.waterAddedL)) return NextResponse.json({ error: "Water readings must be zero or more litres." }, { status: 400 });
    if (waterReadingL != null && !waterSource) return NextResponse.json({ error: "Name the meter or tank the reading is from." }, { status: 400 });
    let waterLiters = validNumber(input.waterLiters);
    let waterBasis: string | null = null;
    const avgWeightKg = validNumber(input.avgWeightKg, 0.001);
    const weightSampleQuantity = input.weightSampleQuantity === "" || input.weightSampleQuantity == null ? null : Number(input.weightSampleQuantity);
    const temperatureC = validNumber(input.temperatureC, -100);
    const humidityPercent = validNumber(input.humidityPercent);
    const ammoniaPpm = validNumber(input.ammoniaPpm);
    const invalidOptionalNumber = (value: unknown, min = 0) =>
      value !== "" && value != null && validNumber(value, min) === null;
    if (invalidOptionalNumber(input.feedKg)
      || invalidOptionalNumber(input.waterLiters)
      || invalidOptionalNumber(input.avgWeightKg, 0.001)
      || invalidOptionalNumber(input.temperatureC, -100)
      || invalidOptionalNumber(input.humidityPercent)
      || invalidOptionalNumber(input.ammoniaPpm)) {
      return NextResponse.json({ error: "Feed, water, weight, temperature, humidity and ammonia values must be valid numbers within their permitted ranges." }, { status: 400 });
    }
    if (weightSampleQuantity != null && (!Number.isSafeInteger(weightSampleQuantity) || weightSampleQuantity < 1)) {
      return NextResponse.json({ error: "Weight sample quantity must be a positive whole number." }, { status: 400 });
    }
    if (avgWeightKg != null && weightSampleQuantity == null) {
      return NextResponse.json({ error: "Weight sample quantity is required when average weight is recorded." }, { status: 400 });
    }
    if (avgWeightKg != null && weightSampleQuantity != null && countedLive != null && weightSampleQuantity > countedLive) {
      return NextResponse.json({ error: "Weight sample quantity cannot exceed the live bird count recorded for that day." }, { status: 400 });
    }
    if (humidityPercent != null && humidityPercent > 100) return NextResponse.json({ error: "Humidity cannot exceed 100%." }, { status: 400 });

    const latestBatchFeedPurchase = await prisma.feedPurchase.findFirst({
      where: { farmId: currentFarmId(), batchId, date: { lte: date } },
      orderBy: { date: "desc" },
    });
    const latestFeedPurchase = latestBatchFeedPurchase || await prisma.feedPurchase.findFirst({
      where: { farmId: currentFarmId(), batchId: null, date: { lte: date } },
      orderBy: { date: "desc" },
    });
    const row = await prisma.$transaction(async tx => {
      if (syncId) await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${syncId}, 0))::text`;
      await lockFlockOperations(tx, [batchId]);
      if (syncId) {
        const receipt = await tx.dailyFlockCheck.findUnique({ where: { id: syncId } });
        if (receipt) {
          if (receipt.batchId !== batchId || receipt.date.getTime() !== date.getTime() || feedKg == null || !receipt.feedKg?.equals(feedKg)) {
            throw new Error("OFFLINE_FEED_CONFLICT: This feed entry already synced with different details.");
          }
          return receipt;
        }
        // Feed recorded elsewhere that day is no conflict: the check adds its own record (D-18). A daily check already
        // saved for that date is, because the queued entry would replace it.
        if (await tx.dailyFlockCheck.findUnique({ where: { batchId_date: { batchId, date } } })) {
          throw new Error("OFFLINE_FEED_CONFLICT: This flock already has a daily check for that date. Review the records online.");
        }
      }

      // 0. Before anything is written: does this save fit the day's check as it is now? (inventory fix 1)
      const existingCheck = syncId ? null : await tx.dailyFlockCheck.findUnique({ where: { batchId_date: { batchId, date } } });
      // The same save sent again (the reply was lost, or a queued copy syncs) already made its revision of this check:
      // return the check as it is, so its feed, water and weight are not added a second time.
      if (existingCheck && submissionId && await tx.recordRevision.findFirst({
        where: { farmId: currentFarmId(), entity: "DailyFlockCheck", entityId: existingCheck.id, submissionId }, select: { id: true },
      })) {
        const now = await loadFlockLedger(tx, batchId);
        return { ...existingCheck, liveBirdsNow: now?.balance.live ?? null, lossesRecorded: diedCount + culledCount, waterBasis: null, feedBasis: null, repeated: true };
      }
      const dayWeight = avgWeightKg != null || existingCheck
        ? await tx.weightRecord.findFirst({ where: { batchId, date, scope: "SAMPLE", liveOrDressed: "LIVE" }, orderBy: { createdAt: "desc" } })
        : null;
      // The day's weight is the weight record when there is one (it may have come from the weights page).
      const recordedForMerge = existingCheck || dayWeight ? {
        ...(existingCheck ?? {}),
        avgWeightKg: dayWeight ? Number(dayWeight.avgWeightKg) : existingCheck?.avgWeightKg ?? null,
        weightSampleQuantity: dayWeight ? dayWeight.quantity : existingCheck?.weightSampleQuantity ?? null,
      } : null;
      const typed = {
        temperatureC, humidityPercent, ammoniaPpm, litterCondition: input.litterCondition ? String(input.litterCondition) : null,
        waterLiters, waterFromMeter: waterReadingL != null && waterLiters == null, feedKg, avgWeightKg, weightSampleQuantity,
        pantingObserved: Boolean(input.pantingObserved), wingSpreadingObserved: Boolean(input.wingSpreadingObserved),
        notes: input.notes ? String(input.notes) : null,
      };
      if (recordedForMerge) {
        const check = mergeDailyCheck(recordedForMerge, typed, mode, { clear });
        if (check.conflicts.length && !mode) throw new CheckConflictError({ id: existingCheck?.id ?? "", updatedAt: (existingCheck?.updatedAt ?? dayWeight?.updatedAt ?? new Date()).toISOString() }, check.conflicts);
        if (mode === "EDIT" && existingCheck && existingCheck.updatedAt.toISOString() !== expectedUpdatedAt) {
          throw new Error("DAILY_CHECK_CHANGED: Someone changed this day's check since you opened it. Check the new figures and save again.");
        }
      }

      // 1. Losses first: found dead, then culled (removed on purpose). Each is its own record so they are never mixed.
      // A repeat of the same submission (a retry after a dropped connection) is recognised and not counted twice.
      const losses: Array<[kind: "DIED" | "CULLED", count: number, prefix: string, reason: string | null]> = [["DIED", diedCount, "daily-died:", diedReason], ["CULLED", culledCount, "daily-culled:", null]];
      for (const [kind, count, prefix, reason] of losses) {
        if (count <= 0) continue;
        const lossId = submissionId ? prefix + submissionId : undefined;
        if (lossId && await tx.mortalityEvent.findUnique({ where: { id: lossId } })) continue;
        const available = await liveBirdsOn(tx, batchId, date);
        if (count > available) throw new Error(`${count} birds recorded as ${kind === "DIED" ? "dead" : "culled"}, but only ${available} were on the farm on that date.`);
        await tx.mortalityEvent.create({ data: { ...(lossId ? { id: lossId } : {}), batchId, date, quantity: count, kind, reason, disposal, notes: "Counted at the daily flock check." } });
        await tx.birdCount.create({ data: { batchId, date, liveCount: available - count, note: "Calculated after mortality entry" } });
      }
      if (diedCount > 0 || culledCount > 0) {
        const after = await loadFlockLedger(tx, batchId);
        if (!after?.balance.ok) throw new Error(after?.balance.error ?? "These losses do not fit the flock's later records.");
        await closeIfEmpty(tx, batchId);
      }

      // Water from a meter or tank reading, against the last reading of the same meter or tank.
      if (waterReadingL != null && waterSource) {
        const readAt = dateText === calendarDateInTimeZone(new Date()) ? new Date() : new Date(dateText + "T12:00:00.000Z");
        const readingId = submissionId ? "water:" + submissionId : undefined;
        const current = (readingId ? await tx.waterReading.findUnique({ where: { id: readingId } }) : null)
          ?? await tx.waterReading.create({ data: { ...(readingId ? { id: readingId } : {}), farmId: currentFarmId(), batchId, source: waterSource, kind: waterKind, readingL: waterReadingL, addedL: waterKind === "TANK" ? waterAddedL : null, readAt, createdByUserId: session.user!.id } });
        const prev = await tx.waterReading.findFirst({ where: { farmId: currentFarmId(), source: waterSource, kind: waterKind, readAt: { lt: current.readAt } }, orderBy: { readAt: "desc" } });
        if (prev && waterLiters == null) {
          const [interval] = waterKind === "METER"
            ? meterUsage([{ at: prev.readAt, reading: Number(prev.readingL) }, { at: current.readAt, reading: Number(current.readingL) }])
            : tankUsage([{ at: prev.readAt, levelL: Number(prev.readingL) }, { at: current.readAt, levelL: Number(current.readingL), addedL: current.addedL == null ? 0 : Number(current.addedL) }]);
          if (interval?.litres != null) { waterLiters = interval.litres; waterBasis = `Measured: ${waterSource} reading ${Number(current.readingL)} L against ${Number(prev.readingL)} L on ${prev.readAt.toISOString().slice(0, 10)}.`; }
          else waterBasis = interval?.note ?? null;
        } else if (!prev) waterBasis = `First reading for ${waterSource}. Water used is worked out from the next reading.`;
      }

      // 2. Then the live count, which now already has those deaths taken off.
      const maximumOnFarmCount = await liveBirdsOn(tx, batchId, date);
      if (countedLive != null && countedLive > maximumOnFarmCount) {
        throw new Error(`You counted ${countedLive}, but the records only account for ${maximumOnFarmCount} birds on that date. If birds were added, record them under Change bird numbers first.`);
      }
      const liveCount = countedLive ?? maximumOnFarmCount;
      if (avgWeightKg != null && weightSampleQuantity != null && weightSampleQuantity > liveCount) {
        throw new Error("Weight sample quantity cannot exceed the live bird count for that day.");
      }

      // The check's own figures: new, or merged into the day's check as chosen. Water worked out from a meter reading
      // above is now known, so it is merged here (litres since the last reading add to the day's water).
      const merged = mergeDailyCheck(recordedForMerge, { ...typed, waterLiters, waterFromMeter: waterReadingL != null && typed.waterLiters == null }, mode, { clear });
      const v = merged.values;
      const action = existingCheck ? (mode === "EDIT" ? "EDIT" : "ADD") : "CREATE";
      const channel = syncId ? "OFFLINE" as const : input.source === "quick-log" ? "QUICK_LOG" as const : "WEB" as const;
      const checkData = {
        liveCount, feedKg: v.feedKg, waterLiters: v.waterLiters, avgWeightKg: v.avgWeightKg, weightSampleQuantity: v.weightSampleQuantity,
        temperatureC: v.temperatureC, humidityPercent: v.humidityPercent, ammoniaPpm: v.ammoniaPpm, litterCondition: v.litterCondition,
        pantingObserved: v.pantingObserved, wingSpreadingObserved: v.wingSpreadingObserved, notes: v.notes,
      };
      const check = existingCheck
        ? await tx.dailyFlockCheck.update({ where: { id: existingCheck.id }, data: checkData })
        : await tx.dailyFlockCheck.create({ data: { ...(syncId ? { id: syncId } : {}), farmId: currentFarmId(), batchId, date, ...checkData } });
      await recordRevision(tx, {
        entity: "DailyFlockCheck", entityId: check.id, batchId, action, before: existingCheck, after: check,
        entered: Object.keys(merged.keptOut).length ? { keptOut: merged.keptOut } : null,
        userId: session.user!.id, channel, submissionId,
      });

      // A head count becomes a new dated snapshot (ordered after earlier flock events); a worked-out count is not
      // stored as one, so it can never hide a death recorded later for the same day.
      if (countedLive != null) {
        await tx.birdCount.create({
          data: { batchId, date, liveCount: countedLive, note: "Head count from daily flock check." },
        });
      }

      // The weighing goes to the day's weight record the same way: combined on Add, replaced on Edit, new otherwise.
      if (avgWeightKg != null && weightSampleQuantity != null) {
        const w = mergeWeight(dayWeight ? { quantity: dayWeight.quantity, avgWeightKg: Number(dayWeight.avgWeightKg) } : null, { quantity: weightSampleQuantity, avgWeightKg }, mode ?? (dayWeight ? null : "ADD"));
        // A combined sample is held to the same limit as one typed in (as on the weights page).
        if (w.value && w.value.quantity > liveCount) throw new Error("Birds weighed that day cannot exceed the live bird count for that date.");
        if (dayWeight && w.value && w.action) {
          const updated = await tx.weightRecord.update({ where: { id: dayWeight.id }, data: { quantity: w.value.quantity, avgWeightKg: w.value.avgWeightKg } });
          await recordRevision(tx, { entity: "WeightRecord", entityId: dayWeight.id, batchId, action: w.action as "ADD" | "EDIT", before: dayWeight, after: updated, entered: mode === "ADD" ? { quantity: weightSampleQuantity, avgWeightKg } : null, userId: session.user!.id, channel, submissionId, reason: "From the daily flock check." });
        } else if (!dayWeight) {
          const created = await tx.weightRecord.create({ data: { batchId, date, quantity: weightSampleQuantity, avgWeightKg, scope: "SAMPLE", liveOrDressed: "LIVE" } });
          await recordRevision(tx, { entity: "WeightRecord", entityId: created.id, batchId, action: "CREATE", before: null, after: created, userId: session.user!.id, channel, submissionId, reason: "From the daily flock check." });
        }
      }

      if (feedKg != null && latestFeedPurchase && Number(latestFeedPurchase.bagSizeKg) > 0) {
        const costPerKg = latestFeedPurchase.unitCostMinor / Number(latestFeedPurchase.bagSizeKg);
        const values = {quantityKg:feedKg,costMinor:Math.round(feedKg * costPerKg),feedType:latestFeedPurchase.feedType,leftoverKg,spillageKg,returnedKg,feedProductId:feedProductId ?? latestFeedPurchase.feedProductId ?? null,enteredQuantity:feedEntry?.enteredQuantity ?? null,enteredUnit:feedEntry?.enteredUnit ?? null};
        // Owner decision D-18 (KI-16): the daily check adds its own feed record and never overwrites feed recorded
        // elsewhere (Feed used, Record activity, Quick log). A resend of the same check is recognised by its key.
        const feedId = submissionId ? "daily-feed:" + submissionId : syncId ? "daily-feed:" + syncId : undefined;
        const already = feedId ? await tx.feedUsage.findUnique({ where: { id: feedId }, select: { id: true } }) : null;
        if (!already) await tx.feedUsage.create({ data: { ...(feedId ? { id: feedId } : {}), batchId, date, ...values, note: "From the daily flock check." } });
      }

      if (temperatureC != null || humidityPercent != null || ammoniaPpm != null || input.litterCondition || input.pantingObserved || input.wingSpreadingObserved) {
        const { temperatureC: tC, humidityPercent: hP, notes: kept } = v;
        const symptom = (input.pantingObserved || input.wingSpreadingObserved) ? "Heat / welfare signs observed" : "Daily environment check";
        const existingObservation = await tx.healthObservation.findFirst({ where: { batchId, observedAt: date, symptom } });
        const observationData = {
          farmId: currentFarmId(), batchId, observedAt: date, symptom, category: "ENVIRONMENT",
          affectedCount: liveCount, severity: (input.pantingObserved || input.wingSpreadingObserved) ? "HIGH" : "LOW" as any,
          notes: kept, temperatureC: tC, humidityPercent: hP,
        };
        if (existingObservation) await tx.healthObservation.update({ where: { id: existingObservation.id }, data: observationData });
        else await tx.healthObservation.create({ data: observationData });
      }

      const now = await loadFlockLedger(tx, batchId);
      return { ...check, liveBirdsNow: now?.balance.live ?? null, lossesRecorded: diedCount + culledCount, waterBasis, feedBasis: feedEntry?.basis ?? null };
    });

    return NextResponse.json(row, { status: 201 });
  } catch (error) {
    if (error instanceof CheckConflictError) {
      return NextResponse.json({
        error: "This day's check already has different readings. Keep the recorded ones (your other figures are still added) or replace them with yours.",
        code: "DAILY_CHECK_CONFLICT", existing: error.existing, conflicts: error.conflicts,
      }, { status: 409 });
    }
    const message = error instanceof Error ? error.message : "Could not save daily flock check.";
    const conflict = message.startsWith("OFFLINE_FEED_CONFLICT:") || message.startsWith("DAILY_CHECK_CHANGED:");
    return NextResponse.json({ error: message.replace(/^(OFFLINE_FEED_CONFLICT|DAILY_CHECK_CHANGED): /, "") }, { status: conflict ? 409 : 400 });
  }
}
