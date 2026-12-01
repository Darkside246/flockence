"use client";

import dynamic from "next/dynamic";
import { useState, type ReactNode } from "react";
import { Icon } from "@/components/studio/icons";
import { useStudio } from "@/components/studio/studio-shell";
import { useNearScreen, useStudioQuery } from "@/components/studio/use-studio-query";
import { chartsFor, formatValue, measureById, REASON_TEXT, type ChartType, type Query } from "@/lib/studio-rules.mjs";

// The chart code loads only when a chart is first shown, with a skeleton of the same size meanwhile (no layout shift).
const skeleton = (h: number) => function Loading() { return <div className="st-skeleton" style={{ height: h }} />; };
const TimeChart = dynamic(() => import("@/components/studio/charts").then((m) => m.TimeChart), { ssr: false, loading: skeleton(300) });
const BarHChart = dynamic(() => import("@/components/studio/charts").then((m) => m.BarHChart), { ssr: false, loading: skeleton(300) });
const DonutChart = dynamic(() => import("@/components/studio/charts").then((m) => m.DonutChart), { ssr: false, loading: skeleton(220) });
const HeatmapChart = dynamic(() => import("@/components/studio/charts").then((m) => m.HeatmapChart), { ssr: false, loading: skeleton(300) });
const ParishMap = dynamic(() => import("@/components/studio/charts").then((m) => m.ParishMap), { ssr: false, loading: skeleton(340) });
const DataTable = dynamic(() => import("@/components/studio/charts").then((m) => m.DataTable), { ssr: false, loading: skeleton(300) });
const Sparkline = dynamic(() => import("@/components/studio/charts").then((m) => m.Sparkline), { ssr: false, loading: () => <span style={{ width: 120, height: 36 }} /> });

const CHART_LABEL: Record<string, string> = { line: "Line", area: "Area", bar: "Bars", barh: "Bars", stacked: "Stacked", donut: "Donut", heatmap: "Heatmap", map: "Map", table: "Table", kpi: "Figure" };
const LEVEL_BADGE: Record<string, string> = { FACT: "is-fact", CALCULATED: "is-calc" };

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * A chart card. The query is fixed by whoever placed it (overview, explorer, dashboard); the viewer may switch to another
 * valid chart, see the table, read the definition, download the figures (CSV of published figures only) and expand it.
 */
export function ChartWidget({ title, subtitle, query, chart, height = 300, className = "", tools, onSelect, selected }: {
  title: string; subtitle?: string; query: Query; chart?: ChartType; height?: number; className?: string; tools?: ReactNode;
  onSelect?: (group: string | null) => void; selected?: string | null;
}) {
  const { scope } = useStudio();
  const [ref, near] = useNearScreen<HTMLElement>();
  const { data, error, loading } = useStudioQuery(query, scope, near);
  const groupCount = data?.current.series.length ?? 0;
  const options = chartsFor(query, groupCount);
  const [picked, setPicked] = useState<ChartType | null>(null);
  const [info, setInfo] = useState(false);
  const [wide, setWide] = useState(false);
  const type: ChartType = picked && options.includes(picked) ? picked : chart && options.includes(chart) ? chart : options[0];
  const measure = measureById(query.measure);
  const periodText = `${query.period.from} to ${query.period.to}`;

  return <section ref={ref} className={`st-card ${wide ? "st-span-12" : className}`} aria-labelledby={`w-${title.replace(/\W+/g, "-")}`}>
    <div className="st-card-head">
      <div className="st-card-title">
        <h2 id={`w-${title.replace(/\W+/g, "-")}`}>{title}</h2>
        <p>{subtitle ?? `${measure?.unit ?? ""} · ${periodText}`}</p>
      </div>
      <div className="st-card-tools">
        {data?.demo && <span className="st-badge is-demo" title="Invented demo data, not real statistics">DEMO</span>}
        {options.length > 2 && <label className="st-sr" htmlFor={`ct-${title}`}>Chart type</label>}
        {options.length > 2 && <select id={`ct-${title}`} className="st-select" value={type} onChange={(e) => setPicked(e.target.value as ChartType)} style={{ height: 30, width: "auto", fontSize: 12, padding: "0 28px 0 10px", backgroundPosition: "calc(100% - 15px) 12px, calc(100% - 10px) 12px" }}>
          {options.map((o) => <option key={o} value={o}>{CHART_LABEL[o]}</option>)}
        </select>}
        <button type="button" className="st-icon-btn" aria-pressed={type === "table"} title="Show as a table" aria-label="Show as a table" onClick={() => setPicked(type === "table" ? null : "table")}><Icon name="table" /></button>
        <button type="button" className="st-icon-btn" aria-pressed={info} title="Definition and method" aria-label="Definition and method" onClick={() => setInfo((v) => !v)}><Icon name="info" /></button>
        <button type="button" className="st-icon-btn" title="Download the figures (CSV)" aria-label="Download the figures as CSV" disabled={!data} onClick={async () => { if (!data) return; const { resultCsv } = await import("@/components/studio/charts"); download(`${query.measure}-${query.period.from}-${query.period.to}${data.demo ? "-DEMO" : ""}.csv`, (data.demo ? "# DEMO DATA: invented, not real statistics\n" : "") + resultCsv(data.current, data.comparison)); }}><Icon name="download" /></button>
        <button type="button" className="st-icon-btn" aria-pressed={wide} title={wide ? "Back to its place" : "Expand"} aria-label={wide ? "Back to its place" : "Expand to full width"} onClick={() => setWide((v) => !v)}><Icon name="expand" /></button>
        {tools}
      </div>
    </div>
    <div className="st-card-body">
      {info && measure && <dl className="st-def" style={{ marginBottom: 16, padding: 14, borderRadius: 10, background: "var(--st-surface-2)", border: "1px solid var(--st-border)" }}>
        <dt>Definition</dt><dd>{measure.definition}</dd>
        <dt>Unit and method</dt><dd>{measure.unit} · {measure.kind === "RATIO" ? "Ratio of two published figures" : measure.kind === "AVERAGE_LEVEL" ? "Average level over the period" : "Sum over farms"} · <span className={"st-badge " + (LEVEL_BADGE[measure.level] ?? "")}>{measure.level}</span></dd>
        <dt>Caveat</dt><dd>{measure.caveat}</dd>
        {data && <><dt>Publishing rules</dt><dd>At least {data.current.rules.minFarms} farms, no farm above {Math.round(data.current.rules.dominanceShare * 100)}%, {data.current.rules.publicationDelayDays}-day delay. Participants only, never national figures.</dd></>}
      </dl>}
      {error ? <div className="st-alert is-error" role="alert"><Icon name="warning" /><span>{error}</span></div>
        : !data ? <div className="st-skeleton" style={{ height }} aria-busy={loading} aria-label="Loading figures" />
        : <Body type={type} data={data} height={height} onSelect={onSelect} selected={selected} />}
    </div>
    <div className="st-card-foot">
      <span><Icon name="population" />{data ? `${data.current.coverage.farms} farm(s) in scope` : "…"}</span>
      <span>{data?.current.coverage.suppressed ? `${data.current.coverage.suppressed} hidden by the rules` : "Participants only"}</span>
      <span className="st-mono">v{data?.current.methodologyVersion ?? ""}</span>
    </div>
  </section>;
}

function Body({ type, data, height, onSelect, selected }: { type: ChartType; data: NonNullable<ReturnType<typeof useStudioQuery>["data"]>; height: number; onSelect?: (g: string | null) => void; selected?: string | null }) {
  const r = data.current;
  if (type === "table") return <DataTable result={r} comparison={data.comparison} />;
  if (type === "map") return <ParishMap result={r} selected={selected} onSelect={onSelect} />;
  if (type === "barh") return <BarHChart result={r} selected={selected} onSelect={onSelect ? (g) => onSelect(selected === g ? null : g) : undefined} />;
  if (type === "donut") return <DonutChart result={r} />;
  if (type === "heatmap") return <HeatmapChart result={r} />;
  if (type === "kpi") { const p = r.series[0]?.points[0]; return <div className="st-kpi-value"><strong>{p?.published ? formatValue(p.value, r.measure.format) : "Hidden"}</strong><small>{r.measure.unit}</small></div>; }
  return <TimeChart result={r} comparison={data.comparison} type={type as "line" | "area" | "bar" | "stacked"} height={height} />;
}

/**
 * A KPI card: the period's figure, the change against the period before (only when both are published), a monthly
 * sparkline, and where the number comes from. The same structure for every indicator.
 */
export function KpiCard({ measureId, icon, period, filters = {} }: { measureId: string; icon: string; period: Query["period"]; filters?: Query["filters"] }) {
  const { scope } = useStudio();
  const measure = measureById(measureId)!;
  const total = useStudioQuery({ measure: measureId, period, grain: "none", groupBy: null, filters, compare: "previous_period" }, scope);
  const trend = useStudioQuery({ measure: measureId, period, grain: "month", groupBy: null, filters, compare: null }, scope);
  const p = total.data?.current.series[0]?.points[0];
  const before = total.data?.comparison?.series[0]?.points[0];
  const change = p?.published && before?.published && before.value ? ((p.value! - before.value) / Math.abs(before.value)) * 100 : null;
  const direction = change == null ? "flat" : Math.abs(change) < 0.5 ? "flat" : change > 0 ? "up" : "down";
  return <section className="st-card st-kpi" aria-label={measure.name}>
    <div className="st-kpi-top">
      <div className="st-kpi-label"><span className="st-kpi-icon"><Icon name={icon} /></span><span>{measure.name}</span></div>
      {total.data?.demo && <span className="st-badge is-demo">DEMO</span>}
    </div>
    <div className="st-kpi-value">
      {!total.data ? <span className="st-skeleton" style={{ height: 36, width: "70%" }} /> : p?.published
        ? <><strong>{formatValue(p.value, measure.format)}</strong><small>{measure.unit}</small></>
        : <span className="st-kpi-hidden">{REASON_TEXT[p?.reason ?? "NO_DATA"]}</span>}
    </div>
    <div className="st-kpi-row">
      <span>
        {change != null ? <span className={`st-delta ${direction}`} title="Change against the period before">{direction === "up" ? "▲" : direction === "down" ? "▼" : "■"} {Math.abs(change).toFixed(1)}%</span> : <span className="st-delta flat" title="A change is shown only when both periods are publishable">No comparison</span>}
        <span className="st-kpi-compare" style={{ marginLeft: 8 }}>vs period before</span>
      </span>
      {trend.data && <Sparkline points={trend.data.current.series[0]?.points ?? []} colour={`var(--st-s${({ live_birds: 1, losses: 6, mortality_rate: 7, feed_kg: 4, feed_per_bird: 3, slaughtered: 2, dressed_kg: 5 } as Record<string, number>)[measureId] ?? 1})`} />}
    </div>
    <div className="st-kpi-foot"><span>{p?.published ? `${p.contributingFarms} farms` : "Participants"} · {measure.level === "FACT" ? "Recorded" : "Calculated"}</span><span title={measure.definition} aria-label={`Definition: ${measure.definition}`}><Icon name="info" /></span></div>
  </section>;
}
