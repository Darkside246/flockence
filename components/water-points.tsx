"use client";

import { useSaveNote } from "@/components/save-note";
import { Unit } from "@/components/ds";
import { formatDateTime } from "@/lib/ds-format.mjs";
import { useEffect, useState, type FormEvent } from "react";
import { useSession } from "@/components/auth-gate";

/**
 * Water by water point (lib/water-measure.mjs). The worker answers what they can see: the number on a meter, the depth
 * on a stick, how full the founts were before and after. Flockence turns it into litres. A farm without water points
 * keeps the plain litres form.
 */
type Batch = { id: string; name: string };
type Shape = { type: string; [k: string]: unknown };
export type WaterPoint = { name: string; method: string; unit?: string; shape?: Shape; capacityL?: number; count?: number; bucketL?: number; batchIds?: string[] };

const METHOD_WORDS: Record<string, string> = {
  METER: "Water meter",
  TANK: "Tank filled by hand (read with a stick)",
  AUTO_FILL_TANK: "Tank that refills itself (float valve)",
  DRINKERS: "Founts or bell drinkers",
  BUCKETS: "Buckets poured into troughs",
};
const UNIT_WORDS: Record<string, string> = { L: "litres", M3: "cubic metres (m³)", US_GAL: "US gallons", IMP_GAL: "imperial gallons", FT3: "cubic feet" };
const SHAPE_WORDS: Record<string, string> = {
  UPRIGHT_ROUND: "Round, standing up",
  RECTANGULAR: "Square or rectangular",
  LYING_ROUND: "Drum lying on its side",
  TAPERED_ROUND: "Round, wider at one end",
  CALIBRATED: "Measured with buckets",
};
const SHAPE_FIELDS: Record<string, [string, string][]> = {
  UPRIGHT_ROUND: [["diameterCm", "Across, inside (cm)"], ["heightCm", "Height (cm)"]],
  RECTANGULAR: [["lengthCm", "Length, inside (cm)"], ["widthCm", "Width, inside (cm)"], ["heightCm", "Height (cm)"]],
  LYING_ROUND: [["diameterCm", "Across, inside (cm)"], ["lengthCm", "Length (cm)"]],
  TAPERED_ROUND: [["bottomDiameterCm", "Across at the bottom (cm)"], ["topDiameterCm", "Across at the top (cm)"], ["heightCm", "Height (cm)"]],
};
const FULLNESS: [string, string][] = [["EMPTY", "Empty"], ["QUARTER", "¼"], ["HALF", "½"], ["THREE_QUARTERS", "¾"], ["FULL", "Full"]];

function Choice({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return <div className="water-choice" role="group" aria-label={label}>
    <span className="water-choice-label">{label}</span>
    <div className="water-choice-buttons" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map(([v, words]) => <button key={v} type="button" className={"button" + (value === v ? " button-primary" : "")} aria-pressed={value === v} onClick={() => onChange(v)}>{words}</button>)}
    </div>
  </div>;
}

async function postJson(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(typeof d?.error === "string" ? d.error : "That did not save.");
  return d;
}

/** The reading form: by water point when the farm has them, otherwise (or for "other") plain litres. */
export function WaterReading({ batches }: { batches: Batch[] }) {
  const [points, setPoints] = useState<WaterPoint[]>([]);
  const [sources, setSources] = useState<{ source: string; kind: string; last: { readingL: number; readAt: string } }[]>([]);
  const [pointName, setPointName] = useState("");
  const [batchId, setBatchId] = useState("");
  const [entry, setEntry] = useState<Record<string, unknown>>({});
  // Plain litres form (no water point, or "other").
  const [source, setSource] = useState(""), [kind, setKind] = useState<"METER" | "TANK">("METER");
  const [reading, setReading] = useState(""), [added, setAdded] = useState(""), [other, setOther] = useState("");
  const { note, say, fail, clear } = useSaveNote();
  const [busy, setBusy] = useState(false), [rev, setRev] = useState(0);
  const [submissionId, setSubmissionId] = useState(() => crypto.randomUUID());

  useEffect(() => {
    fetch("/api/water-points").then(r => r.ok ? r.json() : null).then(d => {
      if (!Array.isArray(d?.points)) return;
      setPoints(d.points);
      setPointName(current => current || (d.points[0]?.name ?? ""));
    }).catch(() => {});
    fetch("/api/water-readings").then(r => r.ok ? r.json() : null).then(d => Array.isArray(d?.sources) && setSources(d.sources)).catch(() => {});
  }, [rev]);

  const point = points.find(p => p.name === pointName) ?? null;
  const plain = !point;
  useEffect(() => {
    setEntry(point?.method === "DRINKERS" ? { emptied: false } : {});
    setBatchId(point?.batchIds?.length === 1 ? point.batchIds[0] : "");
  }, [pointName]);
  const set = (k: string) => (v: unknown) => setEntry(e => ({ ...e, [k]: v }));
  const last = plain ? sources.find(x => x.source === source && x.kind === kind)?.last : sources.find(x => x.source === point.name)?.last;
  const unit = UNIT_WORDS[point?.unit ?? "L"];

  const missing = plain ? !source || reading === ""
    : point.method === "METER" || point.method === "AUTO_FILL_TANK" ? entry.meter == null || entry.meter === ""
    : point.method === "TANK" ? entry.depthCm == null || entry.depthCm === "" || (entry.filled === true && (entry.depthAfterCm == null || entry.depthAfterCm === ""))
    : point.method === "DRINKERS" ? !entry.before || !entry.after
    : entry.buckets == null || entry.buckets === "";

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || missing) return;
    setBusy(true); clear();
    try {
      const body = plain
        ? { batchId: batchId || null, source, kind, readingL: Number(reading), addedL: added === "" ? null : Number(added), otherUseL: other === "" ? null : Number(other), submissionId }
        : { batchId: batchId || null, waterPoint: point.name, submissionId, entry: { ...entry, depthAfterCm: entry.filled === true ? entry.depthAfterCm : undefined } };
      const d = await postJson("/api/water-readings", body);
      const used = d.usedSinceLast;
      say(used?.litres != null ? `Saved. ${Number(used.litres).toLocaleString()} L used since the last reading.` : used?.note ?? d.note ?? "Saved.");
      setReading(""); setAdded(""); setOther("");
      setEntry(point?.method === "DRINKERS" ? { emptied: false } : {});
      setSubmissionId(crypto.randomUUID());
      setRev(v => v + 1);
    } catch (err) { fail(err instanceof Error ? err.message : "That did not save."); } finally { setBusy(false); }
  }

  return <form className="form water-reading" onSubmit={submit}>
    <h4>Water reading</h4>
    {points.length > 0 && <label>Water point<select value={pointName} onChange={e => setPointName(e.target.value)}>
      {points.map(p => <option key={p.name} value={p.name}>{p.name} · {METHOD_WORDS[p.method]?.toLowerCase()}</option>)}
      <option value="">Another meter or tank (type litres)</option>
    </select></label>}
    <label>Flock (optional)<select value={batchId} onChange={e => setBatchId(e.target.value)}><option value="">Whole farm</option>{batches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>

    {plain && <>
      <label>Meter or tank<input value={source} onChange={e => setSource(e.target.value)} list="water-sources" placeholder="For example: House 1 meter" maxLength={80} required /></label>
      <datalist id="water-sources">{[...new Set(sources.map(x => x.source))].map(x => <option key={x} value={x} />)}</datalist>
      <label>Type<select value={kind} onChange={e => setKind(e.target.value as "METER" | "TANK")}><option value="METER">Meter dial (total litres)</option><option value="TANK">Tank level (litres in the tank)</option></select></label>
      <label>Reading<Unit unit="litres"><input type="number" min="0" step="0.1" value={reading} onChange={e => setReading(e.target.value)} required /></Unit>{last && <span className="muted">Last reading {last.readingL} L on {formatDateTime(String(last.readAt))}.</span>}</label>
      {kind === "TANK" && <>
        <label>Refilled since the last reading<Unit unit="litres"><input type="number" min="0" step="0.1" value={added} onChange={e => setAdded(e.target.value)} placeholder="0" /></Unit></label>
        <label>Used for other things (cleaning, people)<Unit unit="litres"><input type="number" min="0" step="0.1" value={other} onChange={e => setOther(e.target.value)} placeholder="0" /></Unit></label>
      </>}
    </>}

    {point && (point.method === "METER" || point.method === "AUTO_FILL_TANK") && <>
      {point.method === "AUTO_FILL_TANK" && <p className="muted">This tank refills itself, so its level does not show what the birds drank. Read the meter on the pipe into the tank.</p>}
      <label>{point.method === "AUTO_FILL_TANK" ? "Inlet meter" : "Number on the meter"} ({unit})<input type="number" inputMode="decimal" min="0" step="any" value={String(entry.meter ?? "")} onChange={e => set("meter")(e.target.value)} required />{last && <span className="muted">Last reading {Number(last.readingL).toLocaleString()} L on {formatDateTime(String(last.readAt))}.</span>}</label>
    </>}

    {point?.method === "TANK" && <>
      <label>Depth of water now, before filling (cm)<input type="number" inputMode="decimal" min="0" step="0.5" value={String(entry.depthCm ?? "")} onChange={e => set("depthCm")(e.target.value)} required /></label>
      <Choice label="Did you fill the tank now?" value={entry.filled === true ? "YES" : "NO"} options={[["NO", "No"], ["YES", "Yes"]]} onChange={v => set("filled")(v === "YES")} />
      {entry.filled === true && <label>Depth after filling (cm)<input type="number" inputMode="decimal" min="0" step="0.5" value={String(entry.depthAfterCm ?? "")} onChange={e => set("depthAfterCm")(e.target.value)} required /></label>}
    </>}

    {point?.method === "DRINKERS" && <>
      <p className="muted">{point.count} drinker{point.count === 1 ? "" : "s"} of {point.capacityL} L. Answer at every visit, including each fill.</p>
      <Choice label="How full were they before you did anything?" value={String(entry.before ?? "")} options={FULLNESS} onChange={set("before")} />
      <Choice label="Did you tip the old water out to clean them?" value={entry.emptied === true ? "YES" : "NO"} options={[["NO", "No"], ["YES", "Yes"]]} onChange={v => set("emptied")(v === "YES")} />
      <Choice label="How full are they now?" value={String(entry.after ?? "")} options={FULLNESS} onChange={set("after")} />
    </>}

    {point?.method === "BUCKETS" && <label>Buckets poured ({point.bucketL} L each)<input type="number" inputMode="numeric" min="0" step="1" value={String(entry.buckets ?? "")} onChange={e => set("buckets")(e.target.value)} required /></label>}

    {note}
    <button type="submit" className="button button-primary" disabled={busy || missing}>{busy ? "Saving…" : "Save reading"}</button>
  </form>;
}

const blankPoint = { name: "", method: "METER", unit: "L", shapeType: "UPRIGHT_ROUND", dims: {} as Record<string, string>, calibration: "", capacity: "", capacityUnit: "US_GAL", count: "", bucket: "", bucketUnit: "L", batchIds: [] as string[] };

/** Owners and managers set up the farm's water points: what each one is and how it is read. */
export function WaterPointsSetup({ batches }: { batches: Batch[] }) {
  const session = useSession();
  const canManage = session?.role === "OWNER" || session?.role === "MANAGER";
  const [points, setPoints] = useState<WaterPoint[]>([]);
  const [form, setForm] = useState(blankPoint);
  const [editing, setEditing] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const { note, say, fail, clear } = useSaveNote();
  const [busy, setBusy] = useState(false);
  const [drawdown, setDrawdown] = useState({ name: "", startDepthCm: "", endDepthCm: "", minutes: "60" });
  const [drawdownMsg, setDrawdownMsg] = useState("");

  useEffect(() => { fetch("/api/water-points").then(r => r.ok ? r.json() : null).then(d => Array.isArray(d?.points) && setPoints(d.points)).catch(() => {}); }, []);
  if (!canManage) return null;
  const f = (k: keyof typeof blankPoint) => (v: unknown) => setForm(x => ({ ...x, [k]: v }));
  const tank = form.method === "TANK" || form.method === "AUTO_FILL_TANK";

  function edit(p: WaterPoint) {
    setEditing(p.name); setOpen(true); clear();
    const shape = p.shape ?? { type: "UPRIGHT_ROUND" };
    setForm({
      ...blankPoint, name: p.name, method: p.method, unit: p.unit ?? "L", shapeType: shape.type,
      dims: Object.fromEntries(Object.entries(shape).filter(([k]) => k !== "type" && k !== "points").map(([k, v]) => [k, String(v)])),
      calibration: Array.isArray(shape.points) ? (shape.points as [number, number][]).map(([d, l]) => `${d} = ${l}`).join("\n") : "",
      capacity: p.capacityL ? String(p.capacityL) : "", capacityUnit: p.capacityL ? "L" : "US_GAL", count: p.count ? String(p.count) : "",
      bucket: p.bucketL ? String(p.bucketL) : "", bucketUnit: "L", batchIds: p.batchIds ?? [],
    });
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); clear();
    try {
      let shape: Shape | undefined;
      if (tank && (form.method === "TANK" || form.shapeType === "CALIBRATED" || Object.values(form.dims).some(Boolean))) {
        shape = form.shapeType === "CALIBRATED"
          ? { type: "CALIBRATED", points: form.calibration.split(/\n+/).map(line => line.split(/[=,:\s]+/).filter(Boolean).map(Number)).filter(p => p.length === 2 && p.every(Number.isFinite)) }
          : { type: form.shapeType, ...Object.fromEntries((SHAPE_FIELDS[form.shapeType] ?? []).map(([k]) => [k, Number(form.dims[k])])) };
      }
      if (editing && editing !== form.name.trim()) await postJson("/api/water-points", { name: editing, remove: true });
      const d = await postJson("/api/water-points", {
        name: form.name, method: form.method, unit: form.unit, shape,
        capacity: form.capacity, capacityUnit: form.capacityUnit, count: Number(form.count),
        bucket: form.bucket, bucketUnit: form.bucketUnit, batchIds: form.batchIds,
      });
      setPoints(d.points); setForm(blankPoint); setEditing(null); setOpen(false);
      say("Water point saved. Workers can now pick it when they record water.");
    } catch (err) { fail(err instanceof Error ? err.message : "That did not save."); } finally { setBusy(false); }
  }

  async function remove(name: string) {
    if (!window.confirm(`Remove the water point "${name}"? Its readings are kept.`)) return;
    try { const d = await postJson("/api/water-points", { name, remove: true }); setPoints(d.points); } catch (err) { fail(err instanceof Error ? err.message : "That did not save."); }
  }

  async function runDrawdown(e: FormEvent) {
    e.preventDefault();
    setDrawdownMsg("");
    try {
      const d = await postJson("/api/water-points", { name: drawdown.name, drawdown: { startDepthCm: drawdown.startDepthCm, endDepthCm: drawdown.endDepthCm, minutes: drawdown.minutes } });
      setDrawdownMsg(`${d.litres} L in ${d.minutes} minutes: about ${d.litresPerHour} L an hour at that time of day. Birds drink unevenly, so this is not a daily figure.`);
    } catch (err) { setDrawdownMsg(err instanceof Error ? err.message : "That did not work."); }
  }

  const describe = (p: WaterPoint) => p.method === "DRINKERS" ? `${p.count} × ${p.capacityL} L` : p.method === "BUCKETS" ? `${p.bucketL} L bucket` : p.unit ? UNIT_WORDS[p.unit] : p.shape ? SHAPE_WORDS[p.shape.type] : "";
  const shapedAutoTanks = points.filter(p => p.method === "AUTO_FILL_TANK" && p.shape);

  return <div className="form water-points">
    <h4>Water points</h4>
    <p className="muted">Set up each meter, tank or set of drinkers once. Workers then answer what they can see, and Flockence works out the litres.</p>
    {points.length > 0 && <ul className="water-point-list">{points.map(p => <li key={p.name}>
      <span><strong>{p.name}</strong> · {METHOD_WORDS[p.method]}{describe(p) ? ` · ${describe(p)}` : ""}</span>
      <span className="ds-actions"><button type="button" className="button" onClick={() => edit(p)}>Edit</button><button type="button" className="button" onClick={() => remove(p.name)}>Remove</button></span>
    </li>)}</ul>}
    {!open && <button type="button" className="button" onClick={() => { setForm(blankPoint); setEditing(null); setOpen(true); clear(); }}>Add a water point</button>}
    {open && <form className="form" onSubmit={save}>
      <label>Name<input value={form.name} onChange={e => f("name")(e.target.value)} maxLength={80} placeholder="For example: House 1 meter" required /></label>
      <label>What is it?<select value={form.method} onChange={e => f("method")(e.target.value)}>{Object.entries(METHOD_WORDS).map(([v, w]) => <option key={v} value={v}>{w}</option>)}</select></label>
      {(form.method === "METER" || form.method === "AUTO_FILL_TANK") && <label>{form.method === "AUTO_FILL_TANK" ? "Unit on the inlet meter" : "Unit on the meter"}<select value={form.unit} onChange={e => f("unit")(e.target.value)}>{Object.entries(UNIT_WORDS).map(([v, w]) => <option key={v} value={v}>{w}</option>)}</select>
        <span className="muted">Many mains meters show cubic metres: the black numbers are whole m³ and the red ones are litres.</span></label>}
      {form.method === "AUTO_FILL_TANK" && <p className="muted">No meter yet? A ½" or ¾" inline water meter on the pipe into the tank is the only way to know daily use. The tank&apos;s size below is optional and only used for a timed test with the inlet closed.</p>}
      {tank && <>
        <label>Tank shape{form.method === "AUTO_FILL_TANK" ? " (optional)" : ""}<select value={form.shapeType} onChange={e => f("shapeType")(e.target.value)}>{Object.entries(SHAPE_WORDS).map(([v, w]) => <option key={v} value={v}>{w}</option>)}</select></label>
        {form.shapeType === "CALIBRATED"
          ? <label>Depth after each bucket<textarea rows={4} value={form.calibration} onChange={e => f("calibration")(e.target.value)} placeholder={"10 = 20\n21 = 40\n31 = 60"} /><span className="muted">Pour in known buckets and note the depth after each: depth in cm = litres in the tank, one per line. This is the most accurate.</span></label>
          : <div className="ds-form-grid water-dims">{(SHAPE_FIELDS[form.shapeType] ?? []).map(([k, label]) => <label key={k}>{label}<input type="number" inputMode="decimal" min="0" step="0.5" value={form.dims[k] ?? ""} onChange={e => setForm(x => ({ ...x, dims: { ...x.dims, [k]: e.target.value } }))} required={form.method === "TANK"} /></label>)}</div>}
      </>}
      {form.method === "DRINKERS" && <div className="ds-form-grid water-dims">
        <label>Size of one drinker<input type="number" inputMode="decimal" min="0" step="any" value={form.capacity} onChange={e => f("capacity")(e.target.value)} placeholder="1.5" required /></label>
        <label>Unit on its label<select value={form.capacityUnit} onChange={e => f("capacityUnit")(e.target.value)}>{["L", "US_GAL", "IMP_GAL"].map(v => <option key={v} value={v}>{UNIT_WORDS[v]}</option>)}</select></label>
        <label>How many<input type="number" inputMode="numeric" min="1" step="1" value={form.count} onChange={e => f("count")(e.target.value)} required /></label>
      </div>}
      {form.method === "BUCKETS" && <div className="ds-form-grid water-dims">
        <label>Bucket size<input type="number" inputMode="decimal" min="0" step="any" value={form.bucket} onChange={e => f("bucket")(e.target.value)} required /></label>
        <label>Unit<select value={form.bucketUnit} onChange={e => f("bucketUnit")(e.target.value)}>{["L", "US_GAL", "IMP_GAL"].map(v => <option key={v} value={v}>{UNIT_WORDS[v]}</option>)}</select></label>
      </div>}
      {batches.length > 0 && <fieldset className="water-flocks"><legend>Flocks that drink from it (optional)</legend>
        {batches.map(b => <label key={b.id} className="check"><input type="checkbox" checked={form.batchIds.includes(b.id)} onChange={e => f("batchIds")(e.target.checked ? [...form.batchIds, b.id] : form.batchIds.filter(x => x !== b.id))} />{b.name}</label>)}
      </fieldset>}
      <div className="ds-actions water-actions">
        <button type="submit" className="button button-primary" disabled={busy}>{busy ? "Saving…" : "Save water point"}</button>
        <button type="button" className="button" onClick={() => { setOpen(false); setEditing(null); }}>Cancel</button>
      </div>
    </form>}
    {note}
    {shapedAutoTanks.length > 0 && <form className="form" onSubmit={runDrawdown}>
      <h4>Timed test, inlet closed</h4>
      <p className="muted">Close the valve into the tank, note the depth, wait 15 minutes to a few hours, note it again, then open the valve.</p>
      <div className="ds-form-grid water-dims">
        <label>Tank<select value={drawdown.name} onChange={e => setDrawdown(x => ({ ...x, name: e.target.value }))} required><option value="">Choose</option>{shapedAutoTanks.map(p => <option key={p.name} value={p.name}>{p.name}</option>)}</select></label>
        <label>Depth at the start (cm)<input type="number" min="0" step="0.5" value={drawdown.startDepthCm} onChange={e => setDrawdown(x => ({ ...x, startDepthCm: e.target.value }))} required /></label>
        <label>Depth at the end (cm)<input type="number" min="0" step="0.5" value={drawdown.endDepthCm} onChange={e => setDrawdown(x => ({ ...x, endDepthCm: e.target.value }))} required /></label>
        <label>Minutes<input type="number" min="15" max="360" step="1" value={drawdown.minutes} onChange={e => setDrawdown(x => ({ ...x, minutes: e.target.value }))} required /></label>
      </div>
      <button type="submit" className="button">Work it out</button>
      {drawdownMsg && <p className="notice" role="status">{drawdownMsg}</p>}
    </form>}
  </div>;
}
