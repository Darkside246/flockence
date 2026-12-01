"use client";

import { useEffect, useState } from "react";

type Warning = { kind: string; day: string; severity: "CHECK" | "URGENT"; text: string; why: string };
type Cycle = {
  id: string; name: string; status: string; productionType: string | null;
  placement: { date: string; birds: number; breed: string | null; hatchery: string | null; fromSplitOrMerge: boolean };
  ageDays: number; daysOnFarm: number; liveBirds: number | null; livabilityPercent: number | null; mortalityPercent: number | null;
  feedKg: number | null; avgLiveWeightKg: number | null; fcr: number | null; epef: number | null;
  slaughter: { sent: number; slaughtered: number; condemned: number; deadOnArrival: number; rejected: number; liveKg: number | null; dressedKg: number | null; yieldPercent: number | null } | null;
  costs: { chickMinor: number; feedMinor: number; beddingMinor: number; directCashMinor: number; slaughterMinor: number; sharedCashMinor: number; sharedFullMinor: number; cashMinor: number; fullMinor: number };
  perKg: { basis: string | null; kg: number | null; cashPerKgMinor: number | null; fullPerKgMinor: number | null; missing: string[] };
  revenueMinor: number; marginCashMinor: number; warnings: Warning[]; missing: string[];
  comparison?: Array<{ field: string; current: number | null; pastAverage: number | null; pastCycles: number }> | null;
};
type Data = { preparedAt: string; cycles: Cycle[]; unallocatedSharedMinor: number };

const money = (minor: number | null) => (minor == null ? "—" : `$${(minor / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const v = (x: number | null, unit = "") => (x == null ? "—" : `${x.toLocaleString()}${unit}`);
const FIELD: Record<string, [string, string, boolean]> = { mortalityPercent: ["Mortality", "%", false], fcr: ["Feed conversion", "", false], avgLiveWeightKg: ["Average live weight", " kg", true], epef: ["Efficiency (EPEF)", "", true], ageDays: ["Age", " days", false] };

/** Flock cycles with cash and full cost per kg, early warnings and the farm's own past flocks to compare with. */
export function FlockCycles() {
  const [data, setData] = useState<Data | null>(null), [err, setErr] = useState("");
  useEffect(() => { fetch("/api/flock-cycles", { cache: "no-store" }).then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "Could not load."); setData(d); }).catch((e) => setErr(e.message)); }, []);
  if (err) return <section className="section card"><p className="notice" role="alert">{err}</p></section>;
  if (!data) return null;
  const warnings = data.cycles.flatMap((c) => c.warnings.map((w) => ({ ...w, flock: c.name })));
  return <section className="section card fcy">
    <div className="section-head"><div><div className="hero-kicker">Flock cycles</div><h3>From placement to slaughter: what it cost and how it went</h3><p>Cash cost is what was paid. Full cost adds economic costs, like your own vehicle&apos;s transport. Farm-wide costs are shared by the birds on the farm each day.</p></div></div>
    {warnings.length > 0 && <ul className="fcy-warnings" aria-label="Early warnings">{warnings.map((w, i) => <li key={i} className={"fcy-warning " + (w.severity === "URGENT" ? "is-urgent" : "")}>
      <strong>{w.flock}: {w.text}</strong><small>{w.why}</small></li>)}</ul>}
    {data.cycles.length === 0 && <p className="muted">No flocks yet.</p>}
    <div className="fcy-list">{data.cycles.map((c) => <article key={c.id} className="fcy-cycle">
      <header><div><h4>{c.name}</h4><span className="muted">placed {c.placement.date} · {c.placement.birds.toLocaleString()} birds{c.placement.breed ? ` · ${c.placement.breed}` : ""} · day {c.ageDays}</span></div><span className={"ds-chip " + (c.status === "ACTIVE" ? "ok" : "plain")}>{c.status === "ACTIVE" ? "On the farm" : "Finished"}</span></header>
      <dl className="fcy-stats">
        <div><dt>Livability</dt><dd>{v(c.livabilityPercent, "%")}</dd></div>
        <div><dt>Feed conversion</dt><dd>{v(c.fcr)}</dd></div>
        <div><dt>Average live weight</dt><dd>{v(c.avgLiveWeightKg, " kg")}</dd></div>
        <div><dt>Efficiency (EPEF)</dt><dd>{v(c.epef)}</dd></div>
        <div><dt>Cash cost per kg</dt><dd>{money(c.perKg.cashPerKgMinor)}</dd></div>
        <div><dt>Full cost per kg</dt><dd>{money(c.perKg.fullPerKgMinor)}</dd></div>
      </dl>
      <details className="fcy-more"><summary>Costs, slaughter and comparison</summary>
        <div className="fcy-grid">
          <table className="ds-table"><caption>Costs</caption><tbody>
            <tr><th scope="row">Chicks</th><td className="num">{money(c.costs.chickMinor)}</td></tr>
            <tr><th scope="row">Feed</th><td className="num">{money(c.costs.feedMinor)}</td></tr>
            <tr><th scope="row">Bedding</th><td className="num">{money(c.costs.beddingMinor)}</td></tr>
            <tr><th scope="row">Flock expenses</th><td className="num">{money(c.costs.directCashMinor)}</td></tr>
            <tr><th scope="row">Slaughter</th><td className="num">{money(c.costs.slaughterMinor)}</td></tr>
            <tr><th scope="row">Share of farm costs</th><td className="num">{money(c.costs.sharedCashMinor)}</td></tr>
            <tr className="fd-total"><th scope="row">Cash cost</th><td className="num">{money(c.costs.cashMinor)}</td></tr>
            <tr><th scope="row">Full cost</th><td className="num">{money(c.costs.fullMinor)}</td></tr>
            <tr><th scope="row">Sales and home use</th><td className="num">{money(c.revenueMinor)}</td></tr>
            <tr className="fd-total"><th scope="row">Margin over cash cost</th><td className="num">{money(c.marginCashMinor)}</td></tr>
          </tbody></table>
          <div>
            {c.slaughter ? <table className="ds-table"><caption>Slaughter</caption><tbody>
              <tr><th scope="row">Sent</th><td className="num">{c.slaughter.sent}</td></tr>
              <tr><th scope="row">Slaughtered</th><td className="num">{c.slaughter.slaughtered}</td></tr>
              <tr><th scope="row">Condemned</th><td className="num">{c.slaughter.condemned}</td></tr>
              <tr><th scope="row">Dead on arrival</th><td className="num">{c.slaughter.deadOnArrival}</td></tr>
              <tr><th scope="row">Refused alive</th><td className="num">{c.slaughter.rejected}</td></tr>
              <tr><th scope="row">Dressed yield</th><td className="num">{v(c.slaughter.yieldPercent, "%")}</td></tr>
            </tbody></table> : <p className="muted">Not slaughtered yet. Cost per kg uses the live weight estimated from the latest weighing.</p>}
            {c.comparison && <table className="ds-table"><caption>Against your past flocks</caption><thead><tr><th scope="col" /><th scope="col" className="num">Now</th><th scope="col" className="num">Past average</th></tr></thead><tbody>
              {c.comparison.map((r) => { const [label, unit, higherBetter] = FIELD[r.field] ?? [r.field, "", true]; const better = r.current != null && r.pastAverage != null ? (higherBetter ? r.current >= r.pastAverage : r.current <= r.pastAverage) : null;
                return <tr key={r.field}><th scope="row">{label}</th><td className={"num" + (better === false ? " mv-off" : "")}>{v(r.current, unit)}</td><td className="num">{v(r.pastAverage, unit)} <small className="muted">({r.pastCycles})</small></td></tr>; })}
            </tbody></table>}
          </div>
        </div>
        {[...c.missing, ...c.perKg.missing].length > 0 && <p className="muted">Not included: {[...c.missing, ...c.perKg.missing].join("; ")}.</p>}
      </details>
    </article>)}</div>
    {data.unallocatedSharedMinor > 0 && <p className="muted">{money(data.unallocatedSharedMinor)} of farm-wide costs fell on days with no flock and are not charged to any flock.</p>}
  </section>;
}
