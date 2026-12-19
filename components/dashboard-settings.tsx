"use client";

import { useEffect, useState } from "react";
import { DASHBOARD_SECTIONS } from "@/lib/dashboard-sections";

/** Which sections the dashboard shows. Hidden sections are not loaded, which also makes the dashboard faster. */
export function DashboardSettings() {
  const [hidden, setHidden] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  useEffect(() => {
    // Its own route: /api/settings only takes the farm's number settings, so the choices were never saved through it.
    fetch("/api/dashboard-choices", { cache: "no-store" }).then(r => r.json()).then(d => {
      if (Array.isArray(d.hiddenSections)) setHidden(d.hiddenSections);
      setLoaded(true);
    }).catch(() => { setFailed(true); setMsg("Settings could not be loaded."); });
  }, []);
  async function save() {
    setBusy(true); setMsg("");
    const r = await fetch("/api/dashboard-choices", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ hiddenSections: hidden }) });
    setBusy(false);
    setFailed(!r.ok);
    setMsg(r.ok ? "Dashboard saved. It applies the next time the dashboard opens." : "Could not save. Try again.");
  }
  return <section className="section card form">
    <h2>What the dashboard shows</h2>
    <p className="muted">Tick what you want to see on the dashboard. Everything is shown until you change it.</p>
    <div className="dash-choices">{DASHBOARD_SECTIONS.map(s => <label key={s.id} className="check-line">
      <input type="checkbox" disabled={!loaded} checked={!hidden.includes(s.id)} onChange={e => setHidden(h => (e.target.checked ? h.filter(x => x !== s.id) : [...h, s.id]))} />
      <span><strong>{s.label}</strong><small className="muted"> {s.hint}</small></span>
    </label>)}</div>
    <div className="ds-actions"><button type="button" className="button button-primary" onClick={() => void save()} disabled={!loaded || busy}>{busy ? "Saving…" : "Save dashboard"}</button><button type="button" className="button" onClick={() => setHidden([])}>Show everything</button></div>
    {msg && <p className={failed ? "notice-danger" : "ops-message"} role={failed ? "alert" : "status"}>{msg}</p>}
  </section>;
}
