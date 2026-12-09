"use client";

import { useEffect, useState } from "react";
import { MAX_ROWS_PER_REQUEST, parseThermometerCsv, sensorFromFileName, type CsvDevice, type CsvRow } from "@/lib/thermometer-csv.mjs";

type Sensor = { name: string; readings: number; first: string | null; last: string | null };
type FileRow = { id: string; file: string; sensor: string; device: CsvDevice; rows: CsvRow[]; read: number; skipped: number; first: string; last: string; error?: string;
  state: "ready" | "sending" | "done" | "failed"; sent: number; added: number; message?: string };

const MAX_FILE_BYTES = 30 * 1024 * 1024;
const short = (local: string) => new Date(`${local.slice(0, 10)}T12:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/**
 * Settings > Devices: bring in thermometer history from export files (the Govee Home app's "Export data", sent by email, and similar).
 * Files are read on this device; only 5-minute averages are sent, 2,000 at a time. Importing a file twice adds nothing.
 */
export function ThermometerImport() {
  const [sensors, setSensors] = useState<Sensor[]>([]);
  const [files, setFiles] = useState<FileRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const loadSensors = () => fetch("/api/thermometers/import", { cache: "no-store" }).then((r) => r.ok ? r.json() : null)
    .then((d: { sensors?: Sensor[] } | null) => { if (d?.sensors) setSensors(d.sensors); }).catch(() => undefined);
  useEffect(() => { void loadSensors(); }, []);

  async function choose(list: FileList | null) {
    setError("");
    const picked: FileRow[] = [];
    for (const f of Array.from(list ?? []).slice(0, 24)) {
      const id = `${f.name}:${f.size}:${f.lastModified}`;
      if (files.some((x) => x.id === id) || picked.some((x) => x.id === id)) continue;
      const base = { id, file: f.name, sensor: sensorFromFileName(f.name), device: "OTHER" as CsvDevice, rows: [], read: 0, skipped: 0, first: "", last: "", state: "failed" as const, sent: 0, added: 0 };
      if (f.size > MAX_FILE_BYTES) { picked.push({ ...base, error: "Larger than 30 MB. Export one month at a time." }); continue; }
      const parsed = parseThermometerCsv(await f.text());
      picked.push(parsed.ok ? { ...base, ...parsed, state: "ready" } : { ...base, error: parsed.error });
    }
    setFiles((now) => [...now, ...picked]);
  }

  async function send() {
    setBusy(true); setError("");
    for (const f of files.filter((x) => x.state === "ready")) {
      const update = (patch: Partial<FileRow>) => setFiles((now) => now.map((x) => x.id === f.id ? { ...x, ...patch } : x));
      update({ state: "sending", sent: 0, added: 0 });
      let added = 0, failed = "";
      for (let i = 0; i < f.rows.length; i += MAX_ROWS_PER_REQUEST) {
        const r = await fetch("/api/thermometers/import", { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sensor: f.sensor.trim(), device: f.device, rows: f.rows.slice(i, i + MAX_ROWS_PER_REQUEST) }) }).catch(() => null);
        const d = r ? await r.json().catch(() => ({})) as { added?: number; error?: string } : {};
        if (!r?.ok) { failed = d.error ?? "Could not send. Check the connection and try again."; break; }
        added += d.added ?? 0;
        update({ sent: Math.min(f.rows.length, i + MAX_ROWS_PER_REQUEST), added });
      }
      update(failed ? { state: "failed", message: failed } : { state: "done", added });
      if (failed) { setError(failed); break; }
    }
    setBusy(false);
    void loadSensors();
  }

  const ready = files.filter((f) => f.state === "ready");
  return <section className="section card">
    <div className="section-head"><div><div className="hero-kicker">History</div><h3>Import thermometer readings</h3>
      <p>Bring in past readings from your thermometer app&apos;s export file (in the Govee Home app: the thermometer, then Export data; Govee emails you the file). Months of history let the heat forecast learn each pen sooner and suggest your farm&apos;s own hot hours. SensorPush history comes in by itself once the account is connected above; Govee and SwitchBot only share the latest reading with other apps, so their past readings come from the export file.</p></div></div>
    <label className="thermo-import-pick button">Choose CSV files<input type="file" accept=".csv,text/csv" multiple onChange={(e) => { void choose(e.target.files); e.target.value = ""; }} /></label>
    {files.length > 0 && <ul className="thermo-import-list">
      {files.map((f) => <li key={f.id} className={"thermo-import-file is-" + f.state}>
        <div className="thermo-import-name"><strong>{f.file}</strong>
          <span className="muted">{f.error ?? `${short(f.first)} to ${short(f.last)} · ${f.rows.length.toLocaleString()} five-minute readings from ${f.read.toLocaleString()} rows${f.skipped ? ` · ${f.skipped} unreadable rows left out` : ""}`}</span></div>
        {!f.error && <label className="thermo-import-sensor">Thermometer
          <input list="thermo-import-sensors" value={f.sensor} maxLength={60} disabled={f.state !== "ready"} onChange={(e) => { const sensor = e.target.value; setFiles((now) => now.map((x) => x.id === f.id ? { ...x, sensor } : x)); }} /></label>}
        <div className="thermo-import-state">
          {f.state === "sending" && <><progress max={f.rows.length} value={f.sent} /><span className="muted">{Math.round((f.sent / f.rows.length) * 100)}%</span></>}
          {f.state === "done" && <span>Added {f.added.toLocaleString()}{f.added < f.rows.length ? ` · ${(f.rows.length - f.added).toLocaleString()} already there` : ""}</span>}
          {f.state === "failed" && f.message && <span className="error-text">{f.message}</span>}
          {(f.state === "ready" || f.error) && <button type="button" className="secondary" disabled={busy} onClick={() => setFiles((now) => now.filter((x) => x.id !== f.id))}>Remove</button>}
        </div>
      </li>)}
    </ul>}
    <datalist id="thermo-import-sensors">{sensors.map((s) => <option key={s.name} value={s.name} />)}</datalist>
    {files.length > 0 && <p className="muted">Use the same thermometer name as in your pen layout below, so readings land in the right pen. Times in the file are taken as your farm&apos;s clock. A five-minute slot that already has a reading is left as it is, so importing a file twice adds nothing.</p>}
    {error && <p className="error-text" role="alert">{error}</p>}
    {ready.length > 0 && <div className="ds-actions"><button type="button" disabled={busy || ready.some((f) => !f.sensor.trim())} onClick={() => void send()}>
      {busy ? "Importing…" : `Import ${ready.length} file${ready.length === 1 ? "" : "s"}`}</button></div>}
  </section>;
}
