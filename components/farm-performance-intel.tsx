"use client";

import { useCallback, useEffect, useState } from "react";

type Figure = { metric: string; name: string; level: string; version: number; value: number | null; unit: string; missing: string[]; note?: string };
type Flock = { id: string; name: string; status: string; ageDays: number; days: number; figures: Figure[]; trend: Array<{ day: string; liveBirds: number | null; deaths: number; feedIssuedKg: number | null; houseTempMaxC: number | null; outsideTempMaxC: number | null }> };
type Data = { preparedAt: string; flocks: Flock[] };

const LEVEL: Record<string, string> = { FACT: "Recorded", CALCULATED: "Calculated", STATISTICAL: "Association", FORECAST: "Forecast" };

/**
 * Farm Performance Intelligence: each flock's figures from the farm's own records, each labelled with how it was made
 * (recorded, calculated, an association) and what was missing. Nothing is shared and nothing is guessed.
 */
export function FarmPerformanceIntel() {
  const [data, setData] = useState<Data | null>(null), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const load = useCallback((rebuild = false) => {
    setBusy(true); setErr("");
    fetch("/api/farm-performance" + (rebuild ? "?rebuild=1" : ""), { cache: "no-store" }).then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "Could not load."); setData(d); }).catch((e) => setErr(e.message)).finally(() => setBusy(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  return <section className="section card fpi">
    <div className="section-head"><div><div className="hero-kicker">Farm Performance Intelligence</div><h3>How each flock is doing, and why the numbers say so</h3><p>From your own records: birds, feed, weighings, daily checks, house sensors and outside weather, joined day by day. Each figure says how it was made and what is missing.</p></div><button type="button" className="button" disabled={busy} onClick={() => load(true)}>{busy ? "Working…" : "Recalculate"}</button></div>
    {err && <p className="notice" role="alert">{err}</p>}
    {!data && !err && <p className="muted" role="status">Joining your records…</p>}
    {data && data.flocks.length === 0 && <p className="muted">No active or recent flocks.</p>}
    {data?.flocks.map((f) => <article key={f.id} className="fpi-flock">
      <header><h4>{f.name}</h4><span className="muted">day {f.ageDays} · {f.days} days on the farm · {f.status.toLowerCase()}</span></header>
      <ul className="fpi-figures">{f.figures.map((g) => <li key={g.metric} className={"fpi-figure" + (g.value === null ? " is-missing" : "") + (g.level === "STATISTICAL" ? " is-assoc" : "")}>
        <span className="fpi-name">{g.name}<span className="fpi-level" title={`Metric ${g.metric}, version ${g.version}`}>{LEVEL[g.level] ?? g.level}</span></span>
        <strong>{g.value === null ? "—" : `${g.value.toLocaleString()} ${g.unit}`}</strong>
        <small>{g.value === null ? `Needs: ${g.missing.join("; ") || "more records"}` : g.note ?? ""}</small>
      </li>)}</ul>
      {f.trend.length > 1 && <Trend rows={f.trend} />}
    </article>)}
    {data && <p className="muted fpi-foot">Associations are things that happened together in your records. They point to what to look into, not to a cause. Calculated {new Date(data.preparedAt).toLocaleString()}.</p>}
  </section>;
}

/** Last 30 days: live birds as a line, deaths as bars, hot days shaded. Plain SVG, theme colours. */
function Trend({ rows }: { rows: Flock["trend"] }) {
  const w = 600, h = 120, pad = 4;
  const live = rows.map((r) => r.liveBirds ?? 0), maxLive = Math.max(1, ...live), maxDeaths = Math.max(1, ...rows.map((r) => r.deaths));
  const x = (i: number) => pad + (i * (w - 2 * pad)) / Math.max(1, rows.length - 1);
  const line = rows.map((r, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${(h - pad - ((r.liveBirds ?? 0) / maxLive) * (h - 2 * pad) * 0.9).toFixed(1)}`).join(" ");
  const bw = Math.max(2, (w - 2 * pad) / rows.length - 2);
  return <figure className="fpi-trend">
    <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Last ${rows.length} days: live birds from ${live[0]} to ${live.at(-1)}, ${rows.reduce((s, r) => s + r.deaths, 0)} deaths`}>
      {rows.map((r, i) => (r.houseTempMaxC ?? r.outsideTempMaxC ?? 0) >= 32 ? <rect key={"h" + i} x={x(i) - bw / 2} y={0} width={bw} height={h} className="fpi-hot" /> : null)}
      {rows.map((r, i) => r.deaths ? <rect key={"d" + i} x={x(i) - bw / 2} y={h - pad - (r.deaths / maxDeaths) * (h * 0.35)} width={bw} height={(r.deaths / maxDeaths) * (h * 0.35)} className="fpi-death" /> : null)}
      <path d={line} className="fpi-line" />
    </svg>
    <figcaption><span className="fpi-key line" /> Live birds <span className="fpi-key death" /> Deaths <span className="fpi-key hot" /> Hot day (32 °C or more)</figcaption>
  </figure>;
}
