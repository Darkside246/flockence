"use client";
import { Unit } from "@/components/ds";
import { useSaveNote } from "@/components/save-note";
import { useSubmitOnce } from "@/components/use-submit-once";

import { DayRecordsNotice } from "@/components/day-records-notice";
import { useEffect, useMemo, useState } from "react";
import { calendarDateInTimeZone } from "@/lib/poultry-metrics.mjs";
import { FlockInsightsPanel, LiveBirdsPanel, useFlockLedger } from "@/components/flock-numbers";

type Batch = { id: string; name: string; initialChicks: number; status: string; productionType?: string | null; species?: string; liveBirdCount?: number | null; placementHouse?: string | null };

type DailyCheckPayload = {
  batchId: string;
  date: string;
  /** null: worked out from the starting birds, deaths and birds sent to slaughter. */
  liveCount: number | null;
  /** Birds found dead at this check; saved as a mortality record for the same day. */
  diedCount: number | null;
  diedReason: string;
  culledCount: number | null;
  /** One id per press of Save, so a retry after a dropped connection never counts the same deaths twice. */
  submissionId: string;
  feedKg: number | null;
  /** When feed was counted in bags, pounds, grams or a farm measure: the server converts it to kg. */
  feedAmount?: number | null;
  feedUnit?: string;
  feedMeasureId?: string | null;
  leftoverKg: number | null;
  spillageKg: number | null;
  returnedKg: number | null;
  waterLiters: number | null;
  waterReadingL: number | null;
  waterSource: string;
  waterKind: "METER" | "TANK";
  waterAddedL: number | null;
  disposal: string;
  avgWeightKg: number | null;
  weightSampleQuantity: number | null;
  temperatureC: number | null;
  humidityPercent: number | null;
  ammoniaPpm: number | null;
  litterCondition: string;
  pantingObserved: boolean;
  wingSpreadingObserved: boolean;
  notes: string;
  /** Only after the server found the day's check has different readings (inventory fix 1). */
  mode?: "ADD" | "EDIT";
  expectedUpdatedAt?: string;
};

type Conflict = { field: string; label: string; recorded: unknown; entered: unknown };
type ConflictReply = { code: "DAILY_CHECK_CONFLICT"; error: string; existing: { id: string; updatedAt: string }; conflicts: Conflict[] };

/** A refused save, with the server's reply so the form can offer the choice it asks for. */
class SendError extends Error {
  data: Record<string, unknown>;
  constructor(message: string, data: Record<string, unknown>) { super(message); this.data = data; }
}

const shown = (v: unknown) => {
  if (v && typeof v === "object" && "avgWeightKg" in v) { const w = v as { quantity: number; avgWeightKg: number }; return `${w.quantity} birds at ${w.avgWeightKg} kg`; }
  return v == null || v === "" ? "blank" : String(v);
};

type QueueItem = {
  id: string;
  payload: DailyCheckPayload;
  queuedAt: string;
  attempts: number;
  lastError?: string;
};

const queueKey = "chicken-op.daily-flock-check-queue";

const numberOrNull = (value: string) => value === "" ? null : Number(value);
const today = () => calendarDateInTimeZone(new Date()) ?? new Date().toISOString().slice(0, 10);

function readQueue(): QueueItem[] {
  try {
    const value = window.localStorage.getItem(queueKey);
    if (!value) return [];
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeQueue(items: QueueItem[]) {
  window.localStorage.setItem(queueKey, JSON.stringify(items));
}

async function send(payload: DailyCheckPayload) {
  const response = await fetch("/api/daily-flock-check", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new SendError(data.error || "Could not save daily flock check.", data);
  return data;
}

export function DailyFlockCheckForm({ batches }: { batches: Batch[] }) {
  const { busy: formBusy, once: submitOnce } = useSubmitOnce();
  const [batchId, setBatchId] = useState("");
  const [date, setDate] = useState(today());
  const [liveCount, setLiveCount] = useState("");
  const [diedCount, setDiedCount] = useState("");
  const [diedReason, setDiedReason] = useState("");
  const [culledCount, setCulledCount] = useState("");
  const [feedKg, setFeedKg] = useState("");
  const [feedUnit, setFeedUnit] = useState("KG"), [feedMeasureId, setFeedMeasureId] = useState("");
  const [measures, setMeasures] = useState<{ id: string; name: string; kgPerUnit: number | null; active: boolean }[]>([]);
  useEffect(() => {
    fetch("/api/feed-measures").then(r => r.ok ? r.json() : []).then(m => Array.isArray(m) && setMeasures(m.filter((x: { active: boolean }) => x.active))).catch(() => {});
    try { const u = localStorage.getItem("flockence-feed-unit"); if (u) setFeedUnit(u); } catch { /* storage blocked */ }
  }, []);
  const [leftoverKg, setLeftoverKg] = useState(""), [spillageKg, setSpillageKg] = useState(""), [returnedKg, setReturnedKg] = useState("");
  const [waterLiters, setWaterLiters] = useState("");
  const [waterReadingL, setWaterReadingL] = useState(""), [waterAddedL, setWaterAddedL] = useState("");
  const [waterKind, setWaterKind] = useState<"METER" | "TANK">("METER");
  const [waterSource, setWaterSource] = useState("");
  useEffect(() => { try { const saved = localStorage.getItem("flockence-water-source"); if (saved) setWaterSource(saved); } catch { /* storage blocked */ } }, []);
  const [disposal, setDisposal] = useState("");
  const [avgWeightKg, setAvgWeightKg] = useState("");
  const [weightSampleQuantity, setWeightSampleQuantity] = useState("");
  const [temperatureC, setTemperatureC] = useState("");
  const [humidityPercent, setHumidityPercent] = useState("");
  const [ammoniaPpm, setAmmoniaPpm] = useState("");
  const [litterCondition, setLitterCondition] = useState("");
  const [pantingObserved, setPantingObserved] = useState(false);
  const [wingSpreadingObserved, setWingSpreadingObserved] = useState(false);
  const [notes, setNotes] = useState("");
  const { note: message, say, fail, clear } = useSaveNote();
  const [conflict, setConflict] = useState<{ payload: DailyCheckPayload; reply: ConflictReply } | null>(null);
  const [queueCount, setQueueCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [online, setOnline] = useState(false);

  const [revision, setRevision] = useState(0);
  const ledger = useFlockLedger(batchId, date, revision);
  const selectedBatch = useMemo(() => batches.find(batch => batch.id === batchId), [batches, batchId]);

  const refreshQueueCount = () => setQueueCount(readQueue().length);

  const syncQueue = async () => {
    if (!navigator.onLine) {
      refreshQueueCount();
      return;
    }
    const current = readQueue();
    if (!current.length || syncing) {
      refreshQueueCount();
      return;
    }

    setSyncing(true);
    const remaining: QueueItem[] = [];
    for (const item of current) {
      try {
        try { await send(item.payload); }
        catch (error) {
          // A queued check for a day that now has different readings keeps the recorded ones; everything else in it
          // (deaths, feed, water, filled blanks) is still added, and what was typed is kept in the record's history.
          if (error instanceof SendError && error.data.code === "DAILY_CHECK_CONFLICT") await send({ ...item.payload, mode: "ADD" });
          else throw error;
        }
      } catch (error) {
        remaining.push({
          ...item,
          attempts: item.attempts + 1,
          lastError: error instanceof Error ? error.message : "Sync failed.",
        });
      }
    }
    writeQueue(remaining);
    setQueueCount(remaining.length);
    setSyncing(false);
    if (remaining.length === 0) say("Offline daily flock checks synced successfully.");
    else fail(remaining.length + " offline flock check(s) remain queued. The farm will retry when the connection is available.");
  };

  useEffect(() => {
    setOnline(navigator.onLine);
    refreshQueueCount();
    const onOnline = () => {
      setOnline(true);
      void syncQueue();
    };
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    if (navigator.onLine) void syncQueue();
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  function enqueue(payload: DailyCheckPayload) {
    const current = readQueue().filter(item => !(item.payload.batchId === payload.batchId && item.payload.date === payload.date));
    current.push({
      id: crypto.randomUUID(),
      payload,
      queuedAt: new Date().toISOString(),
      attempts: 0,
    });
    writeQueue(current);
    setQueueCount(current.length);
  }

  function saved(result: { liveBirdsNow?: number | null; lossesRecorded?: number; feedBasis?: string | null; waterBasis?: string | null }, day: string) {
    try { if (waterSource.trim()) localStorage.setItem("flockence-water-source", waterSource.trim()); } catch { /* storage blocked */ }
    setDiedCount("");setDiedReason("");setCulledCount("");setLiveCount("");setWaterReadingL("");setWaterAddedL("");
    setConflict(null);
    setRevision(v=>v+1);say("Flock check saved for "+day+"."+(result?.liveBirdsNow!=null?" "+result.liveBirdsNow+" live birds remaining"+(result.lossesRecorded?" after "+result.lossesRecorded+" lost today":"")+".":"")+(result?.feedBasis?" Feed: "+result.feedBasis+".":"")+(result?.waterBasis?" "+result.waterBasis:""));
  }

  /** The person's choice after the server found different readings: keep the recorded ones, or replace them. */
  async function resolve(mode: "ADD" | "EDIT") {
    if (!conflict) return;
    const payload = { ...conflict.payload, mode, ...(mode === "EDIT" ? { expectedUpdatedAt: conflict.reply.existing.updatedAt } : {}) };
    try {
      saved(await send(payload), payload.date);
    } catch (error) {
      setConflict(error instanceof SendError && error.data.code === "DAILY_CHECK_CONFLICT" ? { payload: conflict.payload, reply: error.data as unknown as ConflictReply } : null);
      fail(error instanceof Error ? error.message : "Could not save today's flock check.");
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clear();
    const counted = liveCount.trim() !== "";
    if ([diedCount, culledCount].some(v => v.trim() !== "" && (!Number.isSafeInteger(Number(v)) || Number(v) < 0))) {
      fail("Birds that died must be a whole number of 0 or more.");
      return;
    }
    if (!batchId || !date || (counted && (!Number.isSafeInteger(Number(liveCount)) || Number(liveCount) < 0))) {
      fail("Choose the flock and date. A counted live bird number must be a whole number.");
      return;
    }

    const payload: DailyCheckPayload = {
      batchId,
      date,
      liveCount: counted ? Number(liveCount) : null,
      diedCount: diedCount.trim() === "" ? null : Number(diedCount),
      diedReason,
      culledCount: culledCount.trim() === "" ? null : Number(culledCount),
      submissionId: crypto.randomUUID(),
      feedKg: feedUnit === "KG" ? numberOrNull(feedKg) : null,
      ...(feedUnit !== "KG" && feedKg !== "" ? { feedAmount: Number(feedKg), feedUnit, feedMeasureId: feedUnit === "MEASURE" ? feedMeasureId : null } : {}),
      leftoverKg: numberOrNull(leftoverKg), spillageKg: numberOrNull(spillageKg), returnedKg: numberOrNull(returnedKg),
      waterLiters: numberOrNull(waterLiters),
      waterReadingL: numberOrNull(waterReadingL), waterSource: waterSource.trim(), waterKind, waterAddedL: numberOrNull(waterAddedL),
      disposal,
      avgWeightKg: numberOrNull(avgWeightKg),
      weightSampleQuantity: numberOrNull(weightSampleQuantity),
      temperatureC: numberOrNull(temperatureC),
      humidityPercent: numberOrNull(humidityPercent),
      ammoniaPpm: numberOrNull(ammoniaPpm),
      litterCondition,
      pantingObserved,
      wingSpreadingObserved,
      notes,
    };

    if (!navigator.onLine) {
      try {
        enqueue(payload);
        setDiedCount("");setDiedReason("");setCulledCount("");setLiveCount("");
        say("No connection. This flock check is saved on this device for automatic sync.");
      } catch {
        fail("No connection, and the device could not save the offline record. Do not leave the page until the connection returns.");
      }
      return;
    }

    try {
      saved(await send(payload), payload.date);
    } catch (error) {
      if (error instanceof SendError && error.data.code === "DAILY_CHECK_CONFLICT") {
        setConflict({ payload, reply: error.data as unknown as ConflictReply });
        return;
      }
      if (!navigator.onLine) {
        try {
          enqueue(payload);
          say("The connection dropped. This flock check is saved on this device for automatic sync.");
        } catch {
          fail("The connection dropped and the device could not save the offline record.");
        }
      } else {
        fail(error instanceof Error ? error.message : "Could not save today's flock check.");
      }
    }
  }

  return <div className="section card">
    <div className="section-head">
      <div><h2>Daily flock check</h2><p>One pass records the birds, feed, water, weight, climate and visible heat/welfare signs.</p></div>
      <span className={"ds-chip " + (queueCount > 0 || !online ? "warn" : "ok")}>{queueCount > 0 ? queueCount + " waiting to send" : online ? "Online" : "Offline"}</span>
    </div>
    {queueCount > 0 && <p className="notice-warning" role="status">{syncing ? "Syncing offline flock checks..." : queueCount + " flock check" + (queueCount === 1 ? "" : "s") + " waiting for a connection. They are kept by flock and date on this device."}</p>}
    <form className="form check-form" onSubmit={submitOnce(submit)}>
      <fieldset className="check-section">
        <legend>Flock and date</legend>
        <p className="muted check-section-hint">Live birds, the house and what is already recorded today are filled in for you.</p>
        <div className="grid2">
          <label>Flock<select value={batchId} onChange={event => setBatchId(event.target.value)} required><option value="">Select flock</option>{batches.filter(batch => batch.status === "ACTIVE").map(batch => <option key={batch.id} value={batch.id}>{batch.name}</option>)}</select></label>
          <label>Date<input value={date} type="date" max={today()} onChange={event => setDate(event.target.value)} required/></label>
          {selectedBatch && <p className="muted span-2 check-context" role="status">House: <strong>{selectedBatch.placementHouse || "not set on the flock"}</strong> · filled in from the flock record.</p>}
          <div className="span-2"><LiveBirdsPanel ledger={ledger} date={date}/><DayRecordsNotice batchId={batchId} date={date} type="DAILY_CHECK" revision={revision}/></div>
          {batchId && <div className="span-2"><FlockInsightsPanel batchId={batchId} revision={revision}/></div>}
        </div>
      </fieldset>
      <fieldset className="check-section">
        <legend>Mortality</legend>
        <div className="grid2">
          <label>Birds that died (count these first)<Unit unit="birds"><input value={diedCount} onChange={event => setDiedCount(event.target.value)} type="number" min="0" step="1" placeholder="0" aria-describedby="died-birds-hint"/></Unit>
            <small id="died-birds-hint" className="muted">Count the dead birds you found today. They are saved as deaths for this day and taken off the flock first. Leave blank if none.</small></label>
          {diedCount.trim() !== "" && Number(diedCount) > 0 && <label>How the dead birds were disposed of<select value={disposal} onChange={e => setDisposal(e.target.value)}><option value="">Not recorded</option><option value="BURIED">Buried</option><option value="BURNED">Burned</option><option value="COMPOSTED">Composted</option><option value="RENDERED">Rendered</option><option value="COLLECTED">Collected by a contractor</option></select></label>}
          <label>Cause, if known<select value={diedReason} onChange={event => setDiedReason(event.target.value)}><option value="">Not known</option><option>Found dead at the round</option><option>Sickness signs</option><option>Heat stress</option><option>Crushed or smothered</option><option>Culled (weak or injured)</option><option>Predator</option></select></label>
          <label>Birds culled (optional)<Unit unit="birds"><input value={culledCount} onChange={event => setCulledCount(event.target.value)} type="number" min="0" step="1" placeholder="0"/></Unit></label>
          <label>Live birds (only if you counted them)<Unit unit="birds"><input value={liveCount} onChange={event => setLiveCount(event.target.value)} type="number" min="0" max={selectedBatch?.initialChicks ?? undefined} step="1" placeholder={selectedBatch?.liveBirdCount != null ? String(selectedBatch.liveBirdCount) : "Worked out for you"} aria-describedby="live-birds-hint"/></Unit>
            <small id="live-birds-hint" className="muted">{selectedBatch?.liveBirdCount != null ? `Worked out from your records: ${selectedBatch.liveBirdCount} (starting birds minus deaths and birds sent). ` : "Worked out from your records. "}Leave blank unless you did a head count. If you do count, count after the dead birds are removed; the deaths above are taken off first.</small></label>
        </div>
      </fieldset>
      <fieldset className="check-section">
        <legend>Feed and water</legend>
        <div className="grid2">
          <label>Feed put in the feeders<span className="inline-pair"><input value={feedKg} onChange={event => setFeedKg(event.target.value)} type="number" min="0" step="any" aria-label="Amount of feed"/><select value={feedUnit} onChange={event => { setFeedUnit(event.target.value); try { localStorage.setItem("flockence-feed-unit", event.target.value); } catch { /* storage blocked */ } }} aria-label="Counted in"><option value="KG">kg</option><option value="BAG">bags</option><option value="LB">lb</option><option value="G">g</option>{measures.length > 0 && <option value="MEASURE">my measure</option>}</select></span></label>
          {feedUnit === "MEASURE" && <label>Which measure<select value={feedMeasureId} onChange={event => setFeedMeasureId(event.target.value)} required><option value="">Choose</option>{measures.map(m => <option key={m.id} value={m.id}>{m.name}{m.kgPerUnit ? ` (${m.kgPerUnit} kg)` : " (weight not set)"}</option>)}</select></label>}
          {feedKg !== "" && <>
            <label>Left in the feeders (if weighed)<Unit unit="kg"><input value={leftoverKg} onChange={event => setLeftoverKg(event.target.value)} type="number" min="0" step="0.001" placeholder="Not weighed"/></Unit></label>
            <label>Spilt or spoiled<Unit unit="kg"><input value={spillageKg} onChange={event => setSpillageKg(event.target.value)} type="number" min="0" step="0.001" placeholder="0"/></Unit></label>
            <label>Taken back to the store<Unit unit="kg"><input value={returnedKg} onChange={event => setReturnedKg(event.target.value)} type="number" min="0" step="0.001" placeholder="0"/></Unit></label>
            <small className="muted span-2">How much was eaten is worked out from these. Weigh what is left in the feeders to get it; if you do not, it shows as "put out", not "eaten".</small>
          </>}
          <label>Water meter or tank<input value={waterSource} onChange={event => setWaterSource(event.target.value)} placeholder="For example: House 1 meter" maxLength={80}/></label>
          <label>Reading<span className="inline-pair"><select value={waterKind} onChange={event => setWaterKind(event.target.value as "METER" | "TANK")} aria-label="Meter or tank"><option value="METER">Meter dial</option><option value="TANK">Tank level</option></select><Unit unit="litres"><input value={waterReadingL} onChange={event => setWaterReadingL(event.target.value)} type="number" min="0" step="0.1" aria-label="Reading in litres"/></Unit></span></label>
          {waterKind === "TANK" && waterReadingL !== "" && <label>Refilled since the last reading<Unit unit="litres"><input value={waterAddedL} onChange={event => setWaterAddedL(event.target.value)} type="number" min="0" step="0.1" placeholder="0"/></Unit></label>}
          <label>Water used{waterReadingL !== "" ? " (worked out from the reading)" : ""}<Unit unit="litres"><input value={waterLiters} onChange={event => setWaterLiters(event.target.value)} type="number" min="0" step="0.1" placeholder={waterReadingL !== "" ? "Leave blank" : ""}/></Unit></label>
        </div>
      </fieldset>
      <fieldset className="check-section">
        <legend>Weight</legend>
        <div className="grid2">
          <label>Average weight<Unit unit="kg"><input value={avgWeightKg} onChange={event => setAvgWeightKg(event.target.value)} type="number" min="0" step="0.001"/></Unit></label>
          <label>Birds weighed<Unit unit="birds"><input value={weightSampleQuantity} onChange={event => setWeightSampleQuantity(event.target.value)} type="number" min="1" step="1"/></Unit></label>
        </div>
      </fieldset>
      <fieldset className="check-section">
        <legend>Environment</legend>
        <div className="grid2">
          <label>House temperature<Unit unit="°C"><input value={temperatureC} onChange={event => setTemperatureC(event.target.value)} type="number" step="0.1"/></Unit></label>
          <label>House humidity<Unit unit="%"><input value={humidityPercent} onChange={event => setHumidityPercent(event.target.value)} type="number" min="0" max="100" step="0.1"/></Unit></label>
          <label>Ammonia<Unit unit="ppm"><input value={ammoniaPpm} onChange={event => setAmmoniaPpm(event.target.value)} type="number" min="0" step="0.1"/></Unit></label>
          <label>Litter condition<select value={litterCondition} onChange={event => setLitterCondition(event.target.value)}><option value="">Not recorded</option><option value="DRY">Dry</option><option value="ACCEPTABLE">Acceptable</option><option value="WET">Wet</option><option value="VERY_WET">Very wet</option></select></label>
        </div>
      </fieldset>
      <fieldset className="check-section">
        <legend>Welfare observations</legend>
        <div className="grid2">
          <fieldset className="check-pair span-2"><legend>Heat signs seen</legend>
            <label><input checked={pantingObserved} onChange={event => setPantingObserved(event.target.checked)} type="checkbox"/> Panting observed</label>
            <label><input checked={wingSpreadingObserved} onChange={event => setWingSpreadingObserved(event.target.checked)} type="checkbox"/> Wing spreading observed</label>
          </fieldset>
        </div>
      </fieldset>
      <fieldset className="check-section">
        <legend>Notes</legend>
        <div className="grid2">
          <label className="span-2">Notes for today<textarea value={notes} onChange={event => setNotes(event.target.value)} placeholder="Anything unusual in the house today"/></label>
        </div>
      </fieldset>
    {conflict && <div className="notice-warning check-conflict" role="alert">
      <p><strong>This day's check already has different readings.</strong> Nothing has been saved yet.</p>
      <ul>{conflict.reply.conflicts.map((c) => <li key={c.field}>{c.label}: recorded {shown(c.recorded)}, you entered {shown(c.entered)}</li>)}</ul>
      <p className="muted">Either way, the deaths, feed and water you entered are added, and every version is kept in the record's history.{conflict.reply.conflicts.some((c) => c.field === "avgWeightKg") ? " Keeping adds your weighing to the day's as one combined sample." : ""}</p>
      <div className="ds-actions check-conflict-actions">
        <button type="button" className="button" disabled={formBusy} onClick={() => void submitOnce(() => resolve("ADD"))()}>Keep the recorded readings</button>
        <button type="button" className="button" disabled={formBusy} onClick={() => void submitOnce(() => resolve("EDIT"))()}>Replace with mine</button>
      </div>
    </div>}
      {message}
      <div className="check-submit">
        <p className="muted">Fill in only what you checked. A blank field is saved as not recorded, never as 0, and live birds are worked out from your records.</p>
        <button className="button button-primary" type="submit" disabled={formBusy}>{formBusy ? "Saving…" : "Save today's flock check"}</button>
      </div>
    </form>
    <p className="muted check-offline">Offline mode is a capture aid. A queued record is not authoritative until Flockence accepts it and the server returns success.</p>
  </div>;
}
