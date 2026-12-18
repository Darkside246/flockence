"use client";

import { useEffect, useState } from "react";
import { ChartCard, ColumnChart, Legend, LineChart } from "@/components/charts";
import type { LayerWeek, WeekValue, XY } from "@/lib/performance-charts.mjs";

type Data = {
  production: { broilers: boolean; layers: boolean };
  feed: WeekValue[]; losses: WeekValue[];
  layers: { rows: LayerWeek[]; bestWeekEnding: string | null; bestRate: number | null } | null;
  broilers: { id: string; name: string; ageDays: number; recorded: XY[]; forecast: XY[]; targetKg: number | null }[] | null;
  money: { label: string; from: string; to: string; salesMinor: number; costsMinor: number }[];
};

const week = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString(undefined, { day: "numeric", month: "short" });
const num = (n: number) => Math.round(n).toLocaleString();
const money = (minor: number) => new Intl.NumberFormat("en-BB", { style: "currency", currency: "BBD", maximumFractionDigits: 0 }).format(minor / 100);
const compactMoney = (minor: number) => { const v = minor / 100; return Math.abs(v) >= 10_000 ? `$${Math.round(v / 100) / 10}K` : `$${Math.round(v).toLocaleString()}`; };
const notRecorded = (v: number | null | undefined, f: (n: number) => string) => (v == null ? "Not recorded" : f(v));

/**
 * The same figures as Performance's numbers, as pictures of what is going on (owner, 4 Dec 2026). Every chart is drawn
 * from records already in Flockence, for the farm's own kinds of production; forecasts are dashed and named.
 */
export function PerformanceCharts() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const load = () => fetch("/api/performance/charts", { cache: "no-store" })
    .then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error || "Could not load the charts."); return d as Data; })
    .then((d) => { setData(d); setError(""); })
    .catch((e) => setError(e instanceof Error ? e.message : "Could not load the charts."));
  useEffect(() => { void load(); }, []);

  if (error) return <div className="ds-error"><strong>{error}</strong><button type="button" className="button" onClick={() => void load()}>Try again</button></div>;
  if (!data) return <div className="chart-grid-cards" aria-busy="true">{[0, 1].map((i) => <div key={i} className="ds-card ds-card-body ds-stack"><span className="ds-skeleton" /><span className="ds-skeleton" style={{ height: 160 }} /></div>)}</div>;

  const idx = (rows: { weekEnding: string }[]) => rows.map((_, i) => i);
  const L = data.layers;
  const bestIndex = L?.bestWeekEnding ? L.rows.findIndex((r) => r.weekEnding === L.bestWeekEnding) : -1;
  const hasLayerData = Boolean(L?.rows.some((r) => r.eggs != null));
  // Owner's rule (symmetry): with an odd number of charts the last one spans the full row, so no row is half empty.
  const cards = (L ? 2 : 0) + (data.broilers?.length ?? 0) + 3;

  return <div className="chart-grid-cards">
    {L && <ChartCard title="Laying rate by week" subtitle="Hen-day %: eggs collected ÷ hen-days, all layer flocks, last 12 weeks."
      empty={hasLayerData ? null : "No egg collections in the last 12 weeks"}
      table={{ head: ["Week ending", "Laying rate", "Eggs"], rows: L.rows.map((r) => [week(r.weekEnding), notRecorded(r.rate, (v) => v + "%"), notRecorded(r.eggs, num)]) }}>
      <LineChart label={`Laying rate by week${L.bestRate != null ? `; best week ${L.bestRate}%` : ""}`} xLabel={(i) => week(L.rows[i].weekEnding)} yFormat={(v) => v + "%"} yMaxFixed={100}
        series={[{ key: "rate", name: "Laying rate", points: L.rows.map((r, i) => ({ x: idx(L.rows)[i], y: r.rate })) }]}
        markers={bestIndex >= 0 && L.bestRate != null ? [{ x: bestIndex, y: L.bestRate, text: `Best week ${L.bestRate}%` }] : []} />
    </ChartCard>}

    {L && <ChartCard title="Eggs collected and saleable" subtitle="Eggs per week, all layer flocks. Saleable: after cracked, dirty and rejected eggs."
      empty={hasLayerData ? null : "No egg collections in the last 12 weeks"}
      legend={<Legend kind="column" items={[{ name: "Collected", color: 1 }, { name: "Saleable", color: 2 }]} />}
      table={{ head: ["Week ending", "Collected", "Saleable"], rows: L.rows.map((r) => [week(r.weekEnding), notRecorded(r.eggs, num), notRecorded(r.saleable, num)]) }}>
      <ColumnChart label="Eggs collected and saleable by week" categories={L.rows.map((r) => week(r.weekEnding))} yFormat={num}
        series={[{ key: "eggs", name: "Collected", color: 1, values: L.rows.map((r) => r.eggs) }, { key: "saleable", name: "Saleable", color: 2, values: L.rows.map((r) => r.saleable) }]} />
    </ChartCard>}

    {data.broilers && data.broilers.map((f) => <ChartCard key={f.id} title={`${f.name}: weight`} subtitle={`Average live weight by age, from weighings.${f.forecast.length ? " Dashed: projection to the target weight from the recent daily gain." : ""}`}
      empty={f.recorded.length ? null : "No weighings recorded yet"}
      legend={f.forecast.length ? <Legend kind="line" items={[{ name: "Recorded", color: 1 }, { name: "Forecast to target", color: 1, dashed: true }]} /> : undefined}
      table={{ head: ["Age (days)", "Average weight"], rows: [...f.recorded.map((p) => [`Day ${p.x}`, p.y.toFixed(2) + " kg"]), ...f.forecast.slice(1).map((p) => [`Day ${p.x} (forecast)`, p.y.toFixed(2) + " kg"])] }}>
      <LineChart label={`${f.name} weight by age${f.forecast.length ? ", with the projection to target" : ""}`} xLabel={(x) => "Day " + x} yFormat={(v) => v.toFixed(v < 10 ? 1 : 0) + " kg"} yUnit={0.1}
        series={[{ key: "rec", name: "Recorded", points: f.recorded }, ...(f.forecast.length ? [{ key: "fc", name: "Forecast", dashed: true, points: f.forecast }] : [])]}
        markers={f.targetKg && f.forecast.length ? [{ x: f.forecast[1].x, y: f.targetKg, text: `Target ${f.targetKg} kg` }] : []} />
    </ChartCard>)}

    <ChartCard title="Recorded losses by week" subtitle="Birds that died, were culled or went missing, all flocks, last 12 weeks."
      table={{ head: ["Week ending", "Birds"], rows: data.losses.map((r) => [week(r.weekEnding), num(r.value ?? 0)]) }}>
      <ColumnChart label="Recorded losses by week" categories={data.losses.map((r) => week(r.weekEnding))} yFormat={num} series={[{ key: "losses", name: "Losses", values: data.losses.map((r) => r.value) }]} />
    </ChartCard>

    <ChartCard title="Feed used by week" subtitle="Kilograms put out to all flocks, last 12 weeks. A week with no feed record is shown as not recorded."
      empty={data.feed.some((r) => r.value != null) ? null : "No feed recorded in the last 12 weeks"}
      table={{ head: ["Week ending", "Feed"], rows: data.feed.map((r) => [week(r.weekEnding), notRecorded(r.value, (v) => num(v) + " kg")]) }}>
      <ColumnChart label="Feed used by week" categories={data.feed.map((r) => week(r.weekEnding))} yFormat={(v) => num(v) + " kg"} series={[{ key: "feed", name: "Feed", values: data.feed.map((r) => r.value) }]} />
    </ChartCard>

    <ChartCard wide={cards % 2 === 1} title="Sales and costs by month" subtitle="Completed sales and recorded costs, last 6 months, the same rules as the Finances overview (cash basis)."
      legend={<Legend kind="column" items={[{ name: "Sales", color: 1 }, { name: "Costs", color: 2 }]} />}
      table={{ head: ["Month", "Sales", "Costs"], rows: data.money.map((m) => [m.label, money(m.salesMinor), money(m.costsMinor)]) }}>
      <ColumnChart label="Sales and costs by month" categories={data.money.map((m) => m.label)} yFormat={compactMoney} yUnit={100}
        series={[{ key: "sales", name: "Sales", color: 1, values: data.money.map((m) => m.salesMinor) }, { key: "costs", name: "Costs", color: 2, values: data.money.map((m) => m.costsMinor) }]} />
    </ChartCard>
  </div>;
}
