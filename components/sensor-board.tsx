"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Reading = { name: string; pen: string | null; readAt: string; temperatureC: number | null; humidityPercent: number | null; status: "HIGH" | "LOW" | "OK"; highC: number | null; lowC: number | null };
type Board = { show: { temperature: boolean; humidity: boolean }; sensors: Reading[] };

const ago = (iso: string) => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`; };

/** Dashboard: the latest reading of each sensor ticked in Settings → Devices → Sensors and pens. Refreshes every 2 minutes. */
export function SensorBoard() {
  const [board, setBoard] = useState<Board | null>(null);
  const [reading, setReading] = useState(false), [note, setNote] = useState("");
  async function readNow() {
    setReading(true); setNote("");
    try {
      const r = await fetch("/api/sensor-layout", { method: "POST", cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "The sensors could not be read.");
      if (d.board) setBoard(d.board);
      setNote(d.stored ? "Updated." : "Read, but no newer values yet: sensors upload every few minutes.");
    } catch (e) { setNote(e instanceof Error ? e.message : "The sensors could not be read."); } finally { setReading(false); }
  }
  useEffect(() => {
    let live = true;
    const load = () => fetch("/api/sensor-layout?board=1", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (live && d) setBoard(d); }).catch(() => undefined);
    void load();
    const t = setInterval(load, 120_000);
    return () => { live = false; clearInterval(t); };
  }, []);
  if (!board || board.sensors.length === 0) return null;
  return <div className="sensor-board" aria-label="Pen sensors">
    <div className="sensor-board-head"><h3>Pen sensors</h3>
      <span className="sensor-board-tools">
        {note && <span className="sensor-tile-sub" role="status">{note}</span>}
        <button type="button" className="button" disabled={reading} onClick={() => void readNow()}>{reading ? "Reading…" : "Read now"}</button>
        <Link href="/settings#devices">Choose sensors and limits</Link>
      </span></div>
    <ul>{board.sensors.map((s) => {
      const stale = Date.now() - Date.parse(s.readAt) > 30 * 60_000;
      return <li key={s.name} className={`sensor-tile${s.status === "HIGH" ? " is-hot" : s.status === "LOW" ? " is-cold" : ""}${stale ? " is-stale" : ""}`}>
        <span className="sensor-tile-name">{s.pen ?? s.name}</span>
        {s.pen && <span className="sensor-tile-sub">{s.name}</span>}
        <span className="sensor-tile-value">
          {s.temperatureC != null && <strong>{s.temperatureC.toFixed(1)} °C</strong>}
          {s.humidityPercent != null && <span>{s.humidityPercent.toFixed(0)}%</span>}
        </span>
        <span className="sensor-tile-sub">{s.status === "HIGH" ? `Too hot (limit ${s.highC} °C)` : s.status === "LOW" ? `Too cold (limit ${s.lowC} °C)` : stale ? `Last reading ${ago(s.readAt)}` : ago(s.readAt)}</span>
      </li>;
    })}</ul>
  </div>;
}
