"use client";

import { useEffect, useState } from "react";
import { DASHBOARD_SECTIONS } from "@/lib/dashboard-sections";

type Cam = { name: string; source: "blink" | "rtsp" };

function list(value: string | undefined) {
  try { const v = JSON.parse(value ?? "[]"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []; } catch { return []; }
}

/**
 * Which sections and which cameras the dashboard shows. Hidden sections are not loaded, which also makes the
 * dashboard faster. A camera hidden here stays on the Cameras page for the people allowed to see it.
 */
export function DashboardSettings() {
  const [hidden, setHidden] = useState<string[]>([]);
  const [hiddenCams, setHiddenCams] = useState<string[]>([]);
  const [cams, setCams] = useState<Cam[] | null>(null);
  const [camError, setCamError] = useState("");
  const [loaded, setLoaded] = useState(false), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/settings").then(r => r.json()).then(d => {
      const rows: { key: string; value: string }[] = d.settings ?? [];
      setHidden(list(rows.find(x => x.key === "dashboard_hidden")?.value));
      setHiddenCams(list(rows.find(x => x.key === "dashboard_cameras_hidden")?.value));
      setLoaded(true);
    }).catch(() => setMsg("Settings could not be loaded."));
    fetch("/api/cameras/cameras", { cache: "no-store" }).then(async r => {
      const d = await r.json().catch(() => null);
      if (!r.ok || !Array.isArray(d)) throw new Error(d?.error || "The camera service is not available.");
      setCams(d as Cam[]);
    }).catch(e => setCamError(e instanceof Error ? e.message : "The camera service is not available."));
  }, []);

  async function save() {
    setBusy(true); setMsg("");
    // Keep hidden names of cameras that are offline right now, so they stay hidden when they come back.
    const r = await fetch("/api/settings", {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ settings: [
        { key: "dashboard_hidden", value: JSON.stringify(hidden) },
        { key: "dashboard_cameras_hidden", value: JSON.stringify(hiddenCams.slice(0, 50)) },
      ] }),
    });
    setBusy(false);
    setMsg(r.ok ? "Dashboard saved. It applies the next time the dashboard opens." : "Could not save. Try again.");
  }

  const toggle = (set: (f: (h: string[]) => string[]) => void, id: string, show: boolean) => set(h => show ? h.filter(x => x !== id) : [...h, id]);

  return <div className="form">
    <p className="muted">Tick what you want to see on the dashboard. Everything is shown until you change it.</p>
    <div className="dash-choices">{DASHBOARD_SECTIONS.map(s => <label key={s.id} className="check-line">
      <input type="checkbox" disabled={!loaded} checked={!hidden.includes(s.id)} onChange={e => toggle(setHidden, s.id, e.target.checked)} />
      <span><strong>{s.label}</strong><small className="muted"> {s.hint}</small></span>
    </label>)}</div>

    <fieldset className="dash-cam-choices" disabled={!loaded || hidden.includes("cameras")}>
      <legend>Cameras on the dashboard</legend>
      <p className="muted">Untick a private camera to keep it off the dashboard. It stays on the Cameras page.</p>
      {camError ? <p className="muted" role="status">{camError} Cameras can be chosen once it is running.</p>
        : cams === null ? <p className="muted" role="status">Finding your cameras…</p>
        : cams.length === 0 ? <p className="muted">No cameras are connected yet.</p>
        : <div className="dash-cam-grid">{cams.map(c => <label key={c.name} className={"dash-cam-choice" + (hiddenCams.includes(c.name) ? "" : " is-on")}>
            <input type="checkbox" checked={!hiddenCams.includes(c.name)} onChange={e => toggle(setHiddenCams, c.name, e.target.checked)} />
            <span className="dash-cam-name">{c.name}</span>
            <span className="dash-cam-source">{c.source === "blink" ? "Blink" : "RTSP"}</span>
          </label>)}</div>}
    </fieldset>

    <div className="row-actions"><button type="button" onClick={() => void save()} disabled={!loaded || busy}>{busy ? "Saving…" : "Save dashboard"}</button><button type="button" className="button" onClick={() => { setHidden([]); setHiddenCams([]); }}>Show everything</button></div>
    {msg && <p className="notice" role="status">{msg}</p>}
  </div>;
}
