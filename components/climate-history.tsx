"use client";

import { useEffect, useMemo, useState } from "react";
import type { ClimateMonth, NightBand } from "@/lib/climate-history.mjs";

type Data = { months: ClimateMonth[]; nights: NightBand[]; nightCount: number; firstNight: string | null; lastNight: string | null; builtAt: string };
type Measure = "dayMaxC" | "nightMinC" | "hotHoursPerDay" | "meanRh";

const MEASURES: { id: Measure; label: string; unit: string; hint: string }[] = [
  { id: "dayMaxC", label: "Day high", unit: "°C", hint: "The warmest hour of each day, averaged over the month." },
  { id: "nightMinC", label: "Night low", unit: "°C", hint: "The coolest hour of each night (18:00 to 06:00), averaged over the month. Warm nights give birds no chance to cool down." },
  { id: "hotHoursPerDay", label: "Hot hours", unit: " h", hint: "Hours a day at 32 °C or more in the pen, averaged over the month." },
  { id: "meanRh", label: "Humidity", unit: "%", hint: "Average humidity over the month. Humid heat is harder on birds than dry heat." },
];
const MONTH = (m: number) => new Date(Date.UTC(2026, m - 1, 15)).toLocaleDateString(undefined, { month: "short", timeZone: "UTC" });
const shortDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/**
 * Performance: climate over time from the farm's own thermometers. A month beside the same month in other years, per
 * thermometer, and nights grouped by warmth against the next day's losses and eggs. A start, built on the readings
 * Flockence keeps (owner, 9 Dec 2026).
 */
export function ClimateHistory() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [sensor, setSensor] = useState("");
  const [measure, setMeasure] = useState<Measure>("dayMaxC");

  useEffect(() => {
    fetch("/api/climate-history", { cache: "no-store" }).then(async (r) => {
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error ?? "Could not load climate history.");
      setData(d as Data);
    }).catch((e: Error) => setError(e.message));
  }, []);

  const sensors = useMemo(() => [...new Set((data?.months ?? []).map((m) => m.sensor))], [data]);
  const chosen = sensor && sensors.includes(sensor) ? sensor : sensors[0] ?? "";
  const rows = useMemo(() => (data?.months ?? []).filter((m) => m.sensor === chosen), [data, chosen]);
  const years = [...new Set(rows.map((m) => m.month.slice(0, 4)))].sort();
  const monthsShown = [...new Set(rows.map((m) => Number(m.month.slice(5, 7))))].sort((a, b) => a - b);
  const cell = (year: string, month: number) => rows.find((m) => m.month === `${year}-${String(month).padStart(2, "0")}`);
  const info = MEASURES.find((m) => m.id === measure)!;

  if (error) return <section className="section card"><p className="notice" role="alert">{error}</p></section>;
  if (!data) return <section className="section card"><p className="muted">Loading climate history…</p></section>;
  return <section className="section card climate-history">
    <div className="section-head"><div><div className="hero-kicker">Climate over time</div><h3>Your pens, month by month and year on year</h3>
      <p>From the readings your thermometers send, kept for as long as you farm here. Each month sits beside the same month in other years, so you can see if this September was hotter than last.</p></div></div>
    {sensors.length === 0 ? <p className="muted">No thermometer readings yet. Connect your thermometers in Settings, Devices, or import their history there.</p> : <>
      <div className="climate-controls">
        <label>Thermometer<select value={chosen} onChange={(e) => setSensor(e.target.value)}>{sensors.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
        <div className="climate-measures" role="radiogroup" aria-label="Show">
          {MEASURES.map((m) => <button key={m.id} type="button" role="radio" aria-checked={measure === m.id} className={"climate-chip" + (measure === m.id ? " on" : "")} onClick={() => setMeasure(m.id)}>{m.label}</button>)}
        </div>
      </div>
      <p className="muted climate-hint">{info.hint}</p>
      <div className="ds-table-wrap"><table className="ds-table climate-table">
        <thead><tr><th scope="col">Month</th>{years.map((y) => <th key={y} scope="col" className="num">{y}</th>)}</tr></thead>
        <tbody>{monthsShown.map((mo) => <tr key={mo}><th scope="row">{MONTH(mo)}</th>{years.map((y, i) => {
          const c = cell(y, mo), v = c?.[measure] ?? null, prev = i ? cell(years[i - 1], mo)?.[measure] ?? null : null;
          const diff = v != null && prev != null ? Math.round((v - prev) * 10) / 10 : null;
          return <td key={y} className="num" title={c ? `${c.days} full days of readings` : undefined}>
            {v == null ? <span className="muted">—</span> : <><strong>{v}{info.unit}</strong>{diff != null && diff !== 0 && <span className={"climate-diff" + (diff > 0 ? " up" : " down")}>{diff > 0 ? "+" : ""}{diff}</span>}</>}
            {c && c.days < 20 && v != null && <span className="muted climate-few"> ({c.days} days)</span>}
          </td>;
        })}</tr>)}</tbody>
      </table></div>
      {years.length < 2 && <p className="muted">A second year appears here as readings build up; the same month last year will sit beside this year&apos;s.</p>}
    </>}

    <h4 className="climate-sub">Warm nights and the day after</h4>
    <p className="muted">Nights grouped by how warm the pens stayed (the middle reading across your thermometers, so a brooder does not decide it), against the losses and eggs of the next day. A group needs at least 5 nights with records before it shows a figure.{data.firstNight && data.lastNight ? ` ${data.nightCount} nights from ${shortDate(data.firstNight)} to ${shortDate(data.lastNight)}.` : ""}</p>
    <div className="climate-bands">{data.nights.map((b) => <article key={b.id} className="climate-band">
      <h5>{b.label}</h5>
      <span className="muted">{b.nights} night{b.nights === 1 ? "" : "s"}</span>
      <dl>
        <div><dt>Losses next day</dt><dd>{b.lossesPer1000 == null ? <span className="muted">Not enough yet</span> : `${b.lossesPer1000} per 1,000 birds`}</dd></div>
        <div><dt>Eggs next day</dt><dd>{b.eggsPer100Hens == null ? <span className="muted">Not enough yet</span> : `${b.eggsPer100Hens} per 100 hens`}</dd></div>
      </dl>
    </article>)}</div>
    <p className="muted">These show what happened together on your farm, not proof that one caused the other: a warm spell can also bring other changes. Whole farm for now; pen by pen comes next.</p>
  </section>;
}
