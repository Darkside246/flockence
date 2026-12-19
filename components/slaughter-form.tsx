"use client";
import { postEvent } from "@/lib/submission-key";
import { Unit } from "@/components/ds";
import { useSaveNote } from "@/components/save-note";

import { FormEvent, useEffect, useState } from "react";
import { calendarDateInTimeZone } from "@/lib/poultry-metrics.mjs";

type Batch = { id: string; name: string };
type Location = { id: string; name: string; type?: string; active?: boolean };
type Plan = {
  ok: boolean; error?: string; liveBirds: number | null; birdsAvailable: boolean; ageDays: number | null;
  liveWeight: { kg: number; status: string; basis: string } | null;
  expected: { carcassKg: number; rangeKg: [number, number]; basis: string } | null;
  storage: { ok: boolean; fits?: boolean; requiredKg?: number; freeKg?: number; shortfallKg?: number; warning?: string | null; note?: string; location?: string } | null;
  missing: string[];
};
const today = () => calendarDateInTimeZone(new Date()) ?? new Date().toISOString().slice(0, 10);

/**
 * Record birds sent to slaughter. While the farmer types, a pre-slaughter check shows the birds available, the expected
 * meat and whether it fits the chosen store. The check advises; a slaughter that has happened can always be recorded.
 */
export function SlaughterForm({ batches, onSaved }: { batches: Batch[]; onSaved?: (message: string) => void }) {
  const [batchId, setBatchId] = useState(""), [date, setDate] = useState(today());
  const [sent, setSent] = useState(""), [slaughtered, setSlaughtered] = useState(""), [condemned, setCondemned] = useState("0");
  // Dead on arrival and refused alive by the processor (AgriData 1b): neither is slaughtered nor condemned.
  const [doa, setDoa] = useState("0"), [rejected, setRejected] = useState("0"), [rejectReason, setRejectReason] = useState(""), [rejectedTo, setRejectedTo] = useState("");
  const [liveKg, setLiveKg] = useState(""), [dressedKg, setDressedKg] = useState(""), [definition, setDefinition] = useState("");
  const [costPerBird, setCost] = useState("2.00"), [chilling, setChilling] = useState(""), [notes, setNotes] = useState("");
  const [locations, setLocations] = useState<Location[]>([]), [locationId, setLocationId] = useState("");
  const [plan, setPlan] = useState<Plan | null>(null), [override, setOverride] = useState(""), [stockNow, setStockNow] = useState(true);
  const { note, say, fail, clear } = useSaveNote();
  const [busy, setBusy] = useState(false);

  useEffect(() => { fetch("/api/storage-locations").then(r => r.ok ? r.json() : []).then(rows => Array.isArray(rows) && setLocations(rows.filter((l: Location) => l.active !== false))).catch(() => {}); }, []);
  // The farm's own slaughter cost (Settings, Costs) fills the box, unless the person has already changed it.
  useEffect(() => { fetch("/api/settings").then(r => r.ok ? r.json() : null).then(d => {
    const own = (d?.settings ?? []).find((x: { key: string }) => x.key === "default_slaughter_cost")?.value;
    if (own != null && own !== "" && Number.isFinite(Number(own))) setCost(current => current === "2.00" ? String(own) : current);
  }).catch(() => {}); }, []);
  useEffect(() => {
    setPlan(null);
    const birds = Number(sent);
    if (!batchId || !Number.isSafeInteger(birds) || birds < 1) return;
    const controller = new AbortController();
    const t = setTimeout(() => {
      fetch("/api/slaughter/intelligence?" + new URLSearchParams({ batchId, birds: String(birds), date, ...(locationId ? { storageLocationId: locationId } : {}), definition: definition || "CARCASS" }), { signal: controller.signal })
        .then(r => r.json()).then(d => { if (!controller.signal.aborted) setPlan(d); }).catch(() => {});
    }, 250);
    return () => { clearTimeout(t); controller.abort(); };
  }, [batchId, sent, date, locationId, definition]);

  const noRoom = plan?.storage?.ok && plan.storage.fits === false;
  const whole = (v: string) => (v.trim() === "" ? 0 : Number(v));
  const others = whole(condemned) + whole(doa) + whole(rejected);
  const slaughteredNow = slaughtered.trim() === "" ? Math.max(0, whole(sent) - others) : whole(slaughtered);
  const unaccounted = whole(sent) - slaughteredNow - others;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (dressedKg && !definition) { fail("Say whether the dressed weight includes the giblets."); return; }
    if (noRoom && !override.trim()) { fail("The store looks too full. Say where the extra meat will go before saving."); return; }
    if (unaccounted !== 0) { fail("Every bird sent must be counted once: slaughtered + condemned + dead on arrival + rejected must equal birds sent."); return; }
    if (whole(rejected) > 0 && (!rejectReason || !rejectedTo)) { fail("Say why birds were rejected and what happened to them."); return; }
    setBusy(true); clear();
    const birds = slaughteredNow;
    try {
      const r = await postEvent("/api/slaughter", {
        batchId, date, sentQuantity: Number(sent), slaughtered: slaughtered.trim() === "" ? null : Number(slaughtered), condemned: whole(condemned),
        deadOnArrival: whole(doa), rejected: whole(rejected), rejectionReason: whole(rejected) > 0 ? rejectReason : null, rejectedDisposition: whole(rejected) > 0 ? rejectedTo : null,
        slaughterCostMinor: Math.round(Number(costPerBird || 0) * birds * 100),
        liveWeightKg: liveKg ? Number(liveKg) : null, dressedWeightKg: dressedKg ? Number(dressedKg) : null, dressedDefinition: definition || null,
        chillingCompletedAt: chilling || null, notes: notes || null, stockNow: Boolean(stockNow && locationId && dressedKg && definition), storageLocationId: locationId || null, storageOverrideReason: noRoom ? override.trim() : null, submissionId: crypto.randomUUID(),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "That did not save.");
      const m = `Saved. ${sent} birds sent to slaughter${d.liveBirdsNow != null ? `; ${d.liveBirdsNow} live birds left in the flock` : ""}. ${d.stocked ? `${d.stocked.quantity} whole birds (${d.stocked.weightKg} kg) are now in ${d.stocked.location}. Add giblets, feet or cuts under Processing pack.` : "Record the meat under Processing pack to put it in stock."}`;
      say(m); onSaved?.(m);
      setSent(""); setSlaughtered(""); setCondemned("0"); setDoa("0"); setRejected("0"); setRejectReason(""); setRejectedTo(""); setLiveKg(""); setDressedKg(""); setDefinition(""); setNotes(""); setOverride(""); setChilling("");
    } catch (err) { fail(err instanceof Error ? err.message : "That did not save."); } finally { setBusy(false); }
  }

  return <form className="card form check-form" onSubmit={submit}>
    <div className="section-head"><div><h3>Slaughter event</h3><p>Birds sent, what happened to each of them, and the meat they gave.</p></div></div>
    <fieldset className="check-section"><legend>Flock and date</legend><div className="ds-form-grid ops-fields">
    <label>Flock<select value={batchId} onChange={e => setBatchId(e.target.value)} required><option value="">Select flock</option>{batches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
    <label>Date<input type="date" value={date} max={today()} onChange={e => setDate(e.target.value)} required /></label>
    <label>Store the meat in<select value={locationId} onChange={e => setLocationId(e.target.value)}><option value="">Choose to check space</option>{locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
    </div></fieldset>
    <fieldset className="check-section"><legend>Birds</legend><div className="ds-form-grid ops-fields">
    <label>Birds sent<Unit unit="birds"><input type="number" min="1" step="1" value={sent} onChange={e => setSent(e.target.value)} required /></Unit></label>
    <label>Birds slaughtered<Unit unit="birds"><input type="number" min="0" step="1" value={slaughtered} placeholder={sent ? String(Math.max(0, whole(sent) - others)) : ""} onChange={e => setSlaughtered(e.target.value)} /></Unit></label>
    <label>Condemned (failed inspection)<Unit unit="birds"><input type="number" min="0" step="1" value={condemned} onChange={e => setCondemned(e.target.value)} /></Unit></label>
    <label>Dead on arrival<Unit unit="birds"><input type="number" min="0" step="1" value={doa} onChange={e => setDoa(e.target.value)} /></Unit></label>
    <label>Refused alive by the processor<Unit unit="birds"><input type="number" min="0" step="1" value={rejected} onChange={e => setRejected(e.target.value)} /></Unit></label>
    {whole(rejected) > 0 && <>
      <label>Why were they refused?<select value={rejectReason} onChange={e => setRejectReason(e.target.value)} required><option value="">Choose</option><option value="TOO_SMALL">Too small</option><option value="TOO_LARGE">Too large</option><option value="SICK_OR_INJURED">Sick or injured</option><option value="WITHDRAWAL_PERIOD">Still in a medicine withdrawal period</option><option value="PAPERWORK">Paperwork</option><option value="CAPACITY">Processor had no capacity</option><option value="OTHER">Other</option></select></label>
      <label>What happened to them?<select value={rejectedTo} onChange={e => setRejectedTo(e.target.value)} required><option value="">Choose</option><option value="RETURNED_TO_FARM">Brought back to the flock</option><option value="DESTROYED_AT_FACILITY">Destroyed at the processor</option><option value="SOLD_ELSEWHERE">Sold elsewhere</option></select></label>
    </>}
    <label>Slaughter cost per bird<Unit unit="BBD"><input type="number" min="0" step="0.01" value={costPerBird} onChange={e => setCost(e.target.value)} /></Unit></label>
    </div>
    {whole(sent) > 0 && <p className={"slaughter-tally" + (unaccounted !== 0 ? " is-off" : "")} role="status" aria-live="polite">
      {whole(sent)} sent = {slaughteredNow} slaughtered + {whole(condemned)} condemned + {whole(doa)} dead on arrival + {whole(rejected)} refused
      {unaccounted !== 0 ? ` · ${Math.abs(unaccounted)} ${unaccounted > 0 ? "not yet counted" : "too many"}` : " ✓"}
    </p>}
    {plan?.ok && <div className="preflight" role="status" aria-live="polite">
      <strong>Before you slaughter</strong>
      <ul>
        <li>{plan.liveBirds != null ? (plan.birdsAvailable ? `${plan.liveBirds} live birds in the flock` : `Only ${plan.liveBirds} live birds in the flock`) : "Live birds could not be worked out"}{plan.ageDays != null ? ` · ${plan.ageDays} days old` : ""}</li>
        {plan.expected && <li>Expected meat: about {plan.expected.carcassKg} kg (between {plan.expected.rangeKg[0]} and {plan.expected.rangeKg[1]} kg). <span className="muted">Estimate. {plan.expected.basis}</span></li>}
        {plan.storage && (plan.storage.ok
          ? <li className={plan.storage.fits ? "" : "preflight-warn"}>{plan.storage.location}: {plan.storage.freeKg} kg free, up to {plan.storage.requiredKg} kg needed. {plan.storage.fits ? "It fits." : `About ${plan.storage.shortfallKg} kg short.`}{plan.storage.warning ? ` ${plan.storage.warning}` : ""}</li>
          : <li className="preflight-warn">{plan.storage.note}</li>)}
        {plan.missing.map(m => <li key={m} className="muted">{m}</li>)}
      </ul>
    </div>}
    {noRoom && <label>Where will the extra meat go?<input value={override} onChange={e => setOverride(e.target.value)} placeholder="For example: second chest freezer, or sold fresh the same day" maxLength={300} required /></label>}
    </fieldset>
    <fieldset className="check-section"><legend>Meat</legend><div className="ds-form-grid ops-fields">
    <label>Total live weight (if weighed)<Unit unit="kg"><input type="number" min="0" step="0.001" value={liveKg} onChange={e => setLiveKg(e.target.value)} /></Unit></label>
    <label>Total dressed weight<Unit unit="kg"><input type="number" min="0" step="0.001" value={dressedKg} onChange={e => setDressedKg(e.target.value)} /></Unit></label>
    <label>Chilling completed<input type="datetime-local" value={chilling} onChange={e => setChilling(e.target.value)} /></label>
    {dressedKg && <label>Does the dressed weight include the giblets?<select value={definition} onChange={e => setDefinition(e.target.value)} required><option value="">Choose</option><option value="CARCASS">No, carcass only</option><option value="CARCASS_WITH_GIBLETS">Yes, giblets packed inside</option></select></label>}
    </div>
    {dressedKg && locationId && <label className="check-line"><input type="checkbox" checked={stockNow} onChange={e => setStockNow(e.target.checked)} /> Put the whole dressed birds in {locations.find(l => l.id === locationId)?.name ?? "the store"} now</label>}
    <label>Notes<input value={notes} onChange={e => setNotes(e.target.value)} maxLength={400} /></label>
    </fieldset>
    {note}
    <button type="submit" className="button button-primary" disabled={busy}>{busy ? "Saving…" : "Record slaughter"}</button>
  </form>;
}
