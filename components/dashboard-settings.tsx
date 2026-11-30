"use client";

import { useEffect, useState } from "react";
import { DASHBOARD_SECTIONS } from "@/lib/dashboard-sections";

function list(value: string | undefined) {
  try { const v = JSON.parse(value ?? "[]"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []; } catch { return []; }
}

/**
 * Which sections the dashboard shows. Hidden sections are not loaded, which also makes the dashboard faster.
 * Which cameras show is chosen in Settings → Cameras (DashboardCameraChoice).
 */
export function DashboardSettings() {
  const [hidden, setHidden] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/settings").then(r => r.json()).then(d => {
      const rows: { key: string; value: string }[] = d.settings ?? [];
      setHidden(list(rows.find(x => x.key === "dashboard_hidden")?.value));
      setLoaded(true);
    }).catch(() => setMsg("Settings could not be loaded."));
  }, []);

  async function save() {
    setBusy(true); setMsg("");
    const r = await fetch("/api/settings", {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ settings: [{ key: "dashboard_hidden", value: JSON.stringify(hidden) }] }),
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

    <div className="row-actions"><button type="button" onClick={() => void save()} disabled={!loaded || busy}>{busy ? "Saving…" : "Save dashboard"}</button><button type="button" className="button" onClick={() => setHidden([])}>Show everything</button></div>
    {msg && <p className="notice" role="status">{msg}</p>}
  </div>;
}
