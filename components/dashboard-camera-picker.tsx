"use client";

import { useEffect, useState } from "react";

type Cam = { name: string; source: "blink" | "rtsp" };

/**
 * Which cameras appear on the dashboard's camera tiles (owner, Settings → Camera connections). Unticked cameras stay on
 * the Cameras page, in Farm Vision and in recordings; this only changes the dashboard. New cameras are shown until
 * unticked. The dashboard shows up to four tiles.
 */
export function DashboardCameraPicker() {
  const [cams, setCams] = useState<Cam[] | null>(null);
  const [hidden, setHidden] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false), [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(""), [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    Promise.all([
      fetch("/api/cameras/cameras", { cache: "no-store" }).then(async (r) => { const d = await r.json().catch(() => null); if (!r.ok || !Array.isArray(d)) throw new Error(d?.error || "The camera list is not available."); return d as Cam[]; }),
      fetch("/api/dashboard-choices", { cache: "no-store" }).then((r) => r.ok ? r.json() : Promise.reject(new Error("Your dashboard choices could not be loaded."))),
    ]).then(([list, choices]) => {
      if (!live) return;
      setCams(list);
      setHidden(Array.isArray(choices.hiddenCameras) ? choices.hiddenCameras : []);
      setLoaded(true);
    }).catch((e) => { if (live) setError(e instanceof Error ? e.message : "The camera list is not available."); });
    return () => { live = false; };
  }, []);

  const shownCount = (cams ?? []).filter((c) => !hidden.includes(c.name)).length;

  async function save() {
    setBusy(true); setMsg("");
    // Names no longer on the camera list are dropped, so a removed camera does not stay hidden for ever.
    const names = new Set((cams ?? []).map((c) => c.name));
    const r = await fetch("/api/dashboard-choices", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ hiddenCameras: hidden.filter((n) => names.has(n)) }) }).catch(() => null);
    setBusy(false);
    setMsg(r?.ok ? "Saved. The dashboard shows these cameras the next time it opens." : "Could not save. Try again.");
  }

  return <section className="section card">
    <div className="section-head"><div><div className="hero-kicker">Dashboard</div><h3>Cameras on the dashboard</h3>
      <p>Tick the cameras to show on the dashboard. Unticked cameras are still on the Cameras page, in Farm Vision and in recordings. The dashboard shows up to four.</p></div></div>
    {error && <p className="notice" role="status">{error}</p>}
    {!error && !loaded && <p className="muted" role="status">Loading cameras…</p>}
    {loaded && cams?.length === 0 && <p className="muted">No cameras are connected yet.</p>}
    {loaded && (cams?.length ?? 0) > 0 && <>
      <div className="cam-picks">{cams!.map((c) => <label key={c.name} className="check-line">
        <input type="checkbox" checked={!hidden.includes(c.name)} onChange={(e) => setHidden((h) => e.target.checked ? h.filter((n) => n !== c.name) : [...h, c.name])} />
        <span><strong>{c.name}</strong><small className="muted"> {c.source === "blink" ? "Blink" : "Network camera"}</small></span>
      </label>)}</div>
      <p className="muted" style={{ marginTop: 8 }}>{shownCount === 0 ? "No camera will show on the dashboard." : `${shownCount} ticked${shownCount > 4 ? "; the dashboard shows the first four and links to the rest" : ""}.`}</p>
      <div className="row-actions">
        <button type="button" className="button button-primary" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save dashboard cameras"}</button>
        <button type="button" className="button" disabled={busy} onClick={() => setHidden([])}>Tick all</button>
      </div>
      {msg && <p className="notice" role="status">{msg}</p>}
    </>}
  </section>;
}
