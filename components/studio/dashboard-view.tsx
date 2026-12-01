"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Icon } from "@/components/studio/icons";
import { ChartWidget, KpiCard } from "@/components/studio/widget";
import type { Widget } from "@/lib/studio-rules.mjs";

const KPI_ICON: Record<string, string> = { live_birds: "population", losses: "warning", mortality_rate: "chart", feed_kg: "feed", feed_per_bird: "leaf", slaughtered: "slaughter", dressed_kg: "production" };

/** One widget of a dashboard, the same in a topic page, a saved dashboard and the builder. */
export function WidgetView({ widget, tools, selected, onSelect }: { widget: Widget; tools?: ReactNode; selected?: string | null; onSelect?: (group: string | null) => void }) {
  const span = `st-span-${widget.span}`;
  if (widget.kind === "note") return <section className={`st-card ${span}`}>
    <div className="st-card-head"><div className="st-card-title"><h2>{widget.title || "Note"}</h2><p>Note</p></div><div className="st-card-tools">{tools}</div></div>
    <div className="st-card-body"><p style={{ color: "var(--st-text-2)", whiteSpace: "pre-wrap" }}>{widget.text}</p></div>
  </section>;
  if (widget.kind === "quality") return <QualityWidget className={span} title={widget.title} tools={tools} />;
  if (widget.kind === "kpi" && widget.query) return <div className={span} style={{ display: "grid", position: "relative" }}>
    <KpiCard measureId={widget.query.measure} icon={KPI_ICON[widget.query.measure] ?? "kpi"} period={widget.query.period} />
    {tools && <div style={{ position: "absolute", top: 12, right: 12 }}>{tools}</div>}
  </div>;
  if (!widget.query) return null;
  return <ChartWidget className={span} title={widget.title || "Chart"} query={widget.query} chart={widget.chart} height={widget.span >= 8 ? 320 : 260} tools={tools} selected={selected} onSelect={onSelect} />;
}

/**
 * A dashboard with cross-filtering: choosing a parish on a map or parish bar chart filters every other card on the
 * page to that parish (the chart it was chosen on keeps showing all parishes). Chips say what is filtered.
 */
export function DashboardGrid({ widgets }: { widgets: Widget[] }) {
  const [parish, setParish] = useState<string | null>(null);
  const selects = (w: Widget) => Boolean(w.query && w.query.groupBy === "parish" && w.query.grain === "none");
  const view = (w: Widget): Widget => {
    if (!w.query || !parish || selects(w) || w.query.groupBy === "parish") return w;
    return { ...w, query: { ...w.query, filters: { ...w.query.filters, parish: [parish] } } };
  };
  return <>
    {parish && <div className="st-chips" style={{ marginBottom: 16 }} aria-label="Active filters">
      <span style={{ color: "var(--st-muted)", fontSize: 12 }}>Filtered to</span>
      <span className="st-chip is-brand">{parish}<button type="button" aria-label={`Remove the ${parish} filter`} onClick={() => setParish(null)}><Icon name="close" /></button></span>
    </div>}
    <div className="st-grid">{widgets.map((w) => <WidgetView key={w.id} widget={view(w)} selected={selects(w) ? parish : undefined} onSelect={selects(w) ? setParish : undefined} />)}</div>
  </>;
}

/** Coverage at a glance: farms with recent records, farms with a parish, open programmes. Counts only. */
function QualityWidget({ className, title, tools }: { className: string; title: string; tools?: ReactNode }) {
  const [data, setData] = useState<{ coverage: { farms: number; farmsWithRecentFacts: number; farmsWithParish: number }; programmes: unknown[] } | null>(null);
  useEffect(() => { fetch("/api/studio/governance", { cache: "no-store" }).then((r) => r.ok ? r.json() : null).then(setData).catch(() => setData(null)); }, []);
  const row = (label: string, value: number | undefined, of?: number) => <li style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: "1px solid var(--st-border)" }}><span style={{ color: "var(--st-text-2)" }}>{label}</span><b className="st-num">{value ?? "…"}{of != null ? <span style={{ color: "var(--st-muted)", fontWeight: 500 }}> / {of}</span> : null}</b></li>;
  return <section className={`st-card ${className}`}>
    <div className="st-card-head"><div className="st-card-title"><h2>{title || "Data coverage"}</h2><p>Real records, counts only</p></div><div className="st-card-tools">{tools}</div></div>
    <div className="st-card-body"><ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
      {row("Farms on Flockence", data?.coverage.farms)}
      {row("With records in the last 90 days", data?.coverage.farmsWithRecentFacts, data?.coverage.farms)}
      {row("With a parish recorded", data?.coverage.farmsWithParish, data?.coverage.farms)}
      {row("Sharing programmes", data?.programmes.length)}
    </ul></div>
    <div className="st-card-foot"><span><Icon name="quality" />Never includes figures or farm names</span></div>
  </section>;
}
