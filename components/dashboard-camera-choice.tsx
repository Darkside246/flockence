"use client";

import { useEffect, useState } from "react";

type Cam = { name: string; source: "blink" | "rtsp" };

function list(value: string | undefined) {
  try { const v = JSON.parse(value ?? "[]"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []; } catch { return []; }
}

/**
 * Settings → Cameras: which cameras appear on the dashboard. A camera left unticked (a private one) stays off the
 * dashboard but remains on the Cameras page for the people allowed to see it.
 */
export function DashboardCameraChoice() {
  const [hidden, setHidden] = useState<string[]>([]);
  const [cams, setCams] = useState<Cam[] | null>(null);
  const [camError, setCamError] = useState("");
  const [loaded, setLoaded] = useState(false), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/settings").then(r => r.json()).then(d => {
      const rows: { key: string; value: string }[] = d.settings ?? [];
      setHidden(list(rows.find(x => x.key === "dashboard_cameras_hidden")?.value));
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
    // Names of cameras that are offline right now are kept, so they stay hidden when they come back.
    const r = await fetch("/api/settings", {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ settings: [{ key: "dashboard_cameras_hidden", value: JSON.stringify(hidden.slice(0, 50)) }] }),
    });
    setBusy(false);
    setMsg(r.ok ? "Saved. The dashboard shows your choice the next time it opens." : "Could not save. Try again.");
  }

  return <section className="section card dash-cam-choices">
    <div className="section-head"><div><div className="hero-kicker">Dashboard</div><h3>Cameras on the dashboard</h3><p>Untick a private camera to keep it off the dashboard. It stays on the Cameras page.</p></div></div>
    {camError ? <p className="muted" role="status">{camError} Cameras can be chosen once it is running.</p>
      : cams === null ? <p className="muted" role="status">Finding your cameras…</p>
      : cams.length === 0 ? <p className="muted">No cameras are connected yet. Connect one above.</p>
      : <div className="dash-cam-grid">{cams.map(c => <label key={c.name} className={"dash-cam-choice" + (hidden.includes(c.name) ? "" : " is-on")}>
          <input type="checkbox" disabled={!loaded} checked={!hidden.includes(c.name)} onChange={e => setHidden(h => e.target.checked ? h.filter(x => x !== c.name) : [...h, c.name])} />
          <span className="dash-cam-name">{c.name}</span>
          <span className="dash-cam-source">{c.source === "blink" ? "Blink" : "RTSP"}</span>
        </label>)}</div>}
    {cams && cams.length > 0 && <div className="row-actions"><button type="button" onClick={() => void save()} disabled={!loaded || busy}>{busy ? "Saving…" : "Save camera choice"}</button><button type="button" className="button" disabled={!loaded} onClick={() => setHidden([])}>Show all cameras</button></div>}
    {msg && <p className="notice" role="status">{msg}</p>}
  </section>;
}
