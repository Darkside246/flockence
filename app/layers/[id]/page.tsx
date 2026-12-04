"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Nav } from "@/components/nav";
import { ChartCard, LineChart } from "@/components/charts";
import type { LayerPlan } from "@/lib/layer-planning.mjs";
import type { LayingWeek } from "@/lib/laying-flock.mjs";

// One page per layer flock (owner, 4 Dec 2026: "one per flock"). The flock's age and stage, this week's laying rate
// against its own best week, eggs and saleable eggs with feed per dozen, losses, the planned end of lay and when to order
// replacements, and the links to record or pack eggs. Recorded data only: a week with nothing recorded says so.
type Data = {
  today: string;
  flock: { id: string; name: string; status: string; breed: string | null; house: string | null; hensHoused: number; startDate: string };
  liveHens: number | null; liveHensNote: string | null; eggsSoFar: number | null; eggsPerHenHoused: number | null; lastCollection: string | null;
  plan: LayerPlan; weeks: LayingWeek[];
  summary: { latest: LayingWeek | null; best: LayingWeek | null; eggs12w: number | null; losses12w: number; weeksRecorded: number };
};

const STAGES: Record<string, string> = { CHICK: "Chick", GROWER: "Grower", PULLET: "Pullet", PRE_LAY: "Pre-lay", LAYING: "Laying", MOLT: "Molting", SPENT: "Spent", CLOSED: "Closed" };
const num = (v: number) => v.toLocaleString();
const date = (iso: string | null) => (iso ? new Date(iso + "T12:00:00Z").toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "Not known");
const week = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString(undefined, { day: "numeric", month: "short" });
const notRecorded = <T,>(v: T | null, f: (x: T) => string) => (v == null ? "Not recorded" : f(v));

export default function LayingFlockPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch(`/api/layers/${encodeURIComponent(id)}`, { cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "This flock could not be loaded.");
      setData(body);
    } catch (e) { setError(e instanceof Error ? e.message : "This flock could not be loaded."); }
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  const name = data?.flock.name ?? "Layer flock";
  const p = data?.plan, s = data?.summary;
  const bestIndex = data && s?.best ? data.weeks.findIndex((w) => w.weekEnding === s.best!.weekEnding) : -1;
  const hasEggs = Boolean(s && s.weeksRecorded > 0);

  return <div className="shell">
    <header className="topbar"><div className="brand"><div><h1>{name}</h1>
      <p>{data ? [
        p?.ageWeeks == null ? "Age not known" : `${p.ageWeeks} weeks old${p.ageBasis === "estimated" ? " (estimated from the age when bought)" : ""}`,
        p?.recordedStage ? STAGES[p.recordedStage] ?? p.recordedStage : null,
        data.flock.house, data.flock.breed,
      ].filter(Boolean).join(" · ") : "One layer flock's laying record."}</p></div>
      <div className="ds-actions"><Link className="button button-primary" href="/layers">Record eggs</Link><Link className="button" href="/layers/packing">Pack eggs</Link><Link className="button" href="/layers/performance">All layer flocks</Link></div></div></header>
    <Nav/>
    <main id="main" tabIndex={-1} className="main ds-stack">
      <p><Link href="/planning#lifecycle">← Back to layer planning</Link></p>
      {error && <div className="ds-error" role="alert"><strong>{error}</strong><button type="button" className="button" onClick={() => void load()}>Try again</button></div>}
      {!data && !error && <div className="ds-card ds-card-body ds-stack" aria-busy="true"><span className="ds-skeleton" /><span className="ds-skeleton" style={{ width: "60%" }} /></div>}

      {data && p && s && <>
        <section className="ds-kpis" aria-label="This flock's figures">
          <div className="ds-kpi"><span className="ds-kpi-label">Live hens</span><span className="ds-kpi-value">{data.liveHens == null ? "Not known" : num(data.liveHens)}</span>
            <span className="ds-kpi-note">{data.liveHensNote ?? `${num(data.flock.hensHoused)} housed · ${num(s.losses12w)} lost in 12 weeks`}</span></div>
          <div className="ds-kpi"><span className="ds-kpi-label">Laying rate, latest week</span><span className="ds-kpi-value">{notRecorded(s.latest?.rate ?? null, (v) => v + "%")}</span>
            <span className="ds-kpi-note">{s.best ? `Best week ${s.best.rate}% (to ${week(s.best.weekEnding)})` : "No best week yet"}</span></div>
          <div className="ds-kpi"><span className="ds-kpi-label">Eggs, latest week</span><span className="ds-kpi-value">{notRecorded(s.latest?.eggs ?? null, num)}</span>
            <span className="ds-kpi-note">{s.latest?.saleable != null ? `${num(s.latest.saleable)} saleable` : "Nothing recorded in 12 weeks"}</span></div>
          <div className="ds-kpi"><span className="ds-kpi-label">Feed per dozen, latest week</span><span className="ds-kpi-value">{notRecorded(s.latest?.feedKgPerDozen ?? null, (v) => v + " kg")}</span>
            <span className="ds-kpi-note">Feed put out ÷ dozens of saleable eggs</span></div>
        </section>

        {p.flags.length > 0 && <ul className="layer-plan-flags" aria-label="Needs attention">{p.flags.map((x) => <li key={x.key} className={x.key === "records" ? "ds-chip info" : "ds-chip warn"}>{x.text}</li>)}</ul>}

        <ChartCard title="Laying rate by week" subtitle="Hen-day %: eggs collected ÷ hen-days, this flock, last 12 weeks." wide
          empty={hasEggs ? null : "No egg collections in the last 12 weeks"}
          table={{ head: ["Week ending", "Laying rate", "Eggs", "Saleable", "Feed (kg)", "Feed per dozen (kg)", "Losses"], rows: data.weeks.map((w) => [week(w.weekEnding), notRecorded(w.rate, (v) => v + "%"), notRecorded(w.eggs, num), notRecorded(w.saleable, num), notRecorded(w.feedKg, num), notRecorded(w.feedKgPerDozen, String), w.losses]) }}>
          <LineChart label={`${name}: laying rate by week${s.best ? `; best week ${s.best.rate}%` : ""}`} xLabel={(i) => week(data.weeks[i].weekEnding)} yFormat={(v) => v + "%"} yMaxFixed={100}
            series={[{ key: "rate", name: "Laying rate", points: data.weeks.map((w, i) => ({ x: i, y: w.rate })) }]}
            markers={bestIndex >= 0 && s.best?.rate != null ? [{ x: bestIndex, y: s.best.rate, text: `Best week ${s.best.rate}%` }] : []} />
        </ChartCard>

        <section className="ds-card" aria-labelledby="lf-plan">
          <div className="ds-card-head"><div><h3 id="lf-plan">Plan</h3><p>From the flock's age and your planning ages in Settings.</p></div></div>
          <div className="ds-card-body"><dl className="ds-data">
            <div><dt>Stage by age</dt><dd>{p.expectedStage?.label ?? "Not known"}</dd></div>
            <div><dt>Planned end of lay <span className="ds-chip plain">Forecast</span></dt><dd>{date(p.endOfLay)}{p.weeksToEndOfLay != null && p.weeksToEndOfLay > 0 ? ` · ${p.weeksToEndOfLay} weeks` : ""}</dd></div>
            <div><dt>Order replacement chicks by <span className="ds-chip plain">Forecast</span></dt><dd>{date(p.orderChicksBy)}</dd></div>
            <div><dt>Or ready-to-lay pullets by <span className="ds-chip plain">Forecast</span></dt><dd>{date(p.orderPulletsBy)}</dd></div>
            <div><dt>Eggs since placed</dt><dd>{notRecorded(data.eggsSoFar, num)}{data.eggsPerHenHoused != null ? ` · ${data.eggsPerHenHoused} per hen housed` : ""}</dd></div>
            <div><dt>Last collection</dt><dd>{data.lastCollection ? date(data.lastCollection) : "None recorded"}</dd></div>
          </dl>
          {p.ageWeeks == null && <p className="ds-field-hint">Add the hatch date on the <Link href="/batches">Flocks page</Link> to see this flock's stage and replacement dates.</p>}</div>
        </section>
      </>}
    </main>
  </div>;
}
