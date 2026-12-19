"use client";

import { useEffect, useState } from "react";
import { formatDateTime } from "@/lib/ds-format.mjs";

type Sensor = { name: string; show: boolean; penId: string | null; highC: number | null; lowC: number | null; record: boolean;
  latest: { readAt: string; temperatureC: number; humidityPercent: number | null; source: string } | null; status: "HIGH" | "LOW" | "OK" };
type Pen = { id: string; name: string; cameras: string[] };
type Event = { at: string; penName: string | null; sensor: string; status: "HIGH" | "LOW"; temperatureC: number; limitC: number; cameras: string[]; checked: number; recorded: number; note: string | null };
type Data = { layout: { show: { temperature: boolean; humidity: boolean }; cooldownMinutes: number; dailyLimit: number }; sensors: Sensor[]; pens: Pen[]; events: Event[]; camerasOn: boolean };
type Row = { show: boolean; penId: string; highC: string; lowC: string; record: boolean };

async function send(method: "GET" | "PUT", body?: unknown): Promise<Data> {
  const r = await fetch("/api/sensor-layout", { method, cache: "no-store", headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "That did not work.");
  return d as Data;
}
const ago = (iso: string) => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };

/**
 * Settings → Devices → Sensors and pens. Every sensor Flockence has heard from: tick what the dashboard shows, put each
 * sensor in its pen, and set "too hot" / "too cold". Past a limit, that pen's camera is checked straight away and (if
 * ticked) records a clip at the Blink app's clip length.
 */
export function SensorLayout() {
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState(""), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [show, setShow] = useState({ temperature: true, humidity: true }), [cooldown, setCooldown] = useState("30"), [daily, setDaily] = useState("12");
  const load = (d: Data) => {
    setData(d);
    setRows(Object.fromEntries(d.sensors.map((s) => [s.name, { show: s.show, penId: s.penId ?? "", highC: s.highC?.toString() ?? "", lowC: s.lowC?.toString() ?? "", record: s.record }])));
    setShow(d.layout.show); setCooldown(String(d.layout.cooldownMinutes)); setDaily(String(d.layout.dailyLimit));
  };
  useEffect(() => { send("GET").then(load).catch((e) => setError(e.message)); }, []);
  const [reading, setReading] = useState(false);
  async function readNow() {
    setReading(true); setError(""); setMsg("");
    try {
      const r = await fetch("/api/sensor-layout", { method: "POST", cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "The sensors could not be read.");
      load(await send("GET"));
      setMsg(d.stored ? "Sensors read just now." : "Read, but no newer values yet: sensors upload to their cloud every few minutes.");
    } catch (e) { setError(e instanceof Error ? e.message : "The sensors could not be read."); } finally { setReading(false); }
  }
  const set = (name: string, patch: Partial<Row>) => { setRows((r) => ({ ...r, [name]: { ...r[name], ...patch } })); setMsg(""); };

  async function save() {
    setBusy(true); setError(""); setMsg("");
    try {
      const sensors = Object.fromEntries(Object.entries(rows).map(([name, r]) => [name, { show: r.show, penId: r.penId || null, highC: r.highC === "" ? null : Number(r.highC), lowC: r.lowC === "" ? null : Number(r.lowC), record: r.record }]));
      load(await send("PUT", { show, sensors, cooldownMinutes: Number(cooldown), dailyLimit: Number(daily) }));
      setMsg("Saved. Limits are checked every 10 minutes, after the sensors are read.");
    } catch (e) { setError(e instanceof Error ? e.message : "That did not work."); } finally { setBusy(false); }
  }

  return <section className="section card">
    <div className="section-head"><div><h2>Sensors and pens</h2>
      <p>Tick what the dashboard shows, put each sensor in its pen, and set when it is too hot or too cold. Past a limit, Flockence checks that pen&apos;s camera straight away, alerts you (WhatsApp through Oriya too), and can have the camera record a clip.</p></div></div>
    {error && <p className="notice-danger" role="alert">{error}</p>}
    {!data && !error && <p className="muted" role="status">Loading sensors…</p>}
    {data && data.sensors.length === 0 && <p className="muted">No sensor readings yet. Connect an account above; readings appear within about 10 minutes.</p>}
    {data && data.sensors.length > 0 && <>
      <fieldset className="sensor-show"><legend>On the dashboard, show</legend>
        <label><input type="checkbox" checked={show.temperature} onChange={(e) => setShow((s) => ({ ...s, temperature: e.target.checked }))} /> Temperature</label>
        <label><input type="checkbox" checked={show.humidity} onChange={(e) => setShow((s) => ({ ...s, humidity: e.target.checked }))} /> Humidity</label>
      </fieldset>
      <div className="ds-table-wrap"><table className="ds-table readings-table sensor-layout-table" role="table">
        <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Sensor and latest reading</th><th role="columnheader" scope="col">Pen</th><th role="columnheader" scope="col">Too hot °C</th><th role="columnheader" scope="col">Too cold °C</th><th role="columnheader" scope="col">Show</th><th role="columnheader" scope="col">Record a clip</th></tr></thead>
        <tbody role="rowgroup">{data.sensors.map((s) => {
          const r = rows[s.name]; if (!r) return null;
          const pen = data.pens.find((p) => p.id === r.penId);
          return <tr role="row" key={s.name} className={s.status !== "OK" ? "is-alert" : undefined}>
            <th role="rowheader" scope="row"><strong>{s.name}</strong>
              <div className="reading-note">{s.latest ? <>{s.latest.temperatureC.toFixed(1)} °C{s.latest.humidityPercent != null ? ` · ${s.latest.humidityPercent.toFixed(0)}%` : ""} · {ago(s.latest.readAt)}</> : "No recent reading"}
                {s.status === "HIGH" ? " · too hot" : s.status === "LOW" ? " · too cold" : ""}</div></th>
            <td role="cell" data-label="Pen" className="wide"><select aria-label={`Pen for ${s.name}`} value={r.penId} onChange={(e) => set(s.name, { penId: e.target.value })}>
                <option value="">Not in a pen</option>{data.pens.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
              {pen && <div className="reading-note">{pen.cameras.length ? `Camera: ${pen.cameras.join(", ")}` : "No camera in this pen yet"}</div>}</td>
            <td role="cell" data-label="Too hot °C"><input type="number" inputMode="decimal" step="0.5" min={-10} max={60} aria-label={`Too hot for ${s.name}`} value={r.highC} placeholder="none" disabled={!r.penId} onChange={(e) => set(s.name, { highC: e.target.value })} /></td>
            <td role="cell" data-label="Too cold °C"><input type="number" inputMode="decimal" step="0.5" min={-10} max={60} aria-label={`Too cold for ${s.name}`} value={r.lowC} placeholder="none" disabled={!r.penId} onChange={(e) => set(s.name, { lowC: e.target.value })} /></td>
            <td role="cell" data-label="On the dashboard"><input type="checkbox" aria-label={`Show ${s.name} on the dashboard`} checked={r.show} onChange={(e) => set(s.name, { show: e.target.checked })} /></td>
            <td role="cell" data-label="Record a clip"><input type="checkbox" aria-label={`Record a clip when ${s.name} is past a limit`} checked={r.record} disabled={!r.penId} onChange={(e) => set(s.name, { record: e.target.checked })} /></td>
          </tr>;
        })}</tbody></table></div>
      <div className="sensor-limits">
        <label>Wait between alerts for the same pen<select value={cooldown} onChange={(e) => setCooldown(e.target.value)}>{[15, 30, 60, 120, 240].map((m) => <option key={m} value={m}>{m < 60 ? `${m} minutes` : `${m / 60} hour${m === 60 ? "" : "s"}`}</option>)}</select></label>
        <label>At most, per day<select value={daily} onChange={(e) => setDaily(e.target.value)}>{[4, 8, 12, 24, 48].map((n) => <option key={n} value={n}>{n} camera wake-ups</option>)}</select></label>
      </div>
      <p className="muted">The clip lasts as long as the camera&apos;s clip length in the Blink app (for 20 seconds, set 20 seconds there). Only Blink cameras can record on request; other cameras get a picture check. Clips appear under Cameras → Recordings when the camera is in the farm&apos;s clip archive.{!data.camerasOn && " Cameras are switched off on this server, so limits are recorded but no camera is woken."}</p>
      <p className="muted">When readings are taken: every 10 minutes with the camera round, again just before each camera picture (so the picture and the pen&apos;s readings belong together), and whenever you press <strong>Read now</strong> (at most once a minute). Opening this page does not read them. A sensor sends its values to its own cloud every few minutes, so &quot;now&quot; is that sensor&apos;s latest upload; the time shown is when Flockence received it.</p>
      <div className="actions"><button type="button" className="button button-primary" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save sensors and limits"}</button><button type="button" className="button" disabled={reading} onClick={() => void readNow()}>{reading ? "Reading…" : "Read now"}</button>{msg && <span className="sensor-ok" role="status">{msg}</span>}</div>
      {data.events.length > 0 && <details className="sensor-events"><summary>Recent temperature alerts ({data.events.length})</summary>
        <ul>{data.events.map((e) => <li key={e.at + e.sensor}><strong>{formatDateTime(e.at)}</strong>: {e.penName ?? "A pen"} {e.status === "HIGH" ? "too hot" : "too cold"}, {e.temperatureC} °C (limit {e.limitC} °C, {e.sensor}). {e.checked ? `${e.checked} camera check${e.checked === 1 ? "" : "s"}` : "No camera check"}{e.recorded ? `, ${e.recorded} clip${e.recorded === 1 ? "" : "s"} recording` : ""}.{e.note ? ` ${e.note}` : ""}</li>)}</ul>
      </details>}
    </>}
  </section>;
}
