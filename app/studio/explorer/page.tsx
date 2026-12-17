"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/studio/icons";
import { useStudio } from "@/components/studio/studio-shell";
import { ChartWidget } from "@/components/studio/widget";
import { DemoBanner } from "@/components/studio/page-parts";
import { chartsFor, checkQuery, type ChartType, type Dashboard, type Query } from "@/lib/studio-rules.mjs";

const GROUP_OF: Record<string, string> = { FLOCK_POPULATION: "Flock population", MORTALITY: "Losses and health", FEED: "Feed and inputs", SLAUGHTER: "Slaughter and processing" };
const PRESET_LABEL: Record<string, string> = { published_12m: "Last 12 publishable months", published_24m: "Last 24 publishable months", previous_year: "Previous calendar year", ytd: "Year to date", last_12m: "Last 12 months", last_90d: "Last 90 days" };
const CHART_LABEL: Record<string, string> = { line: "Line", area: "Area", bar: "Bars", barh: "Bars", stacked: "Stacked", donut: "Donut", heatmap: "Heatmap", map: "Map", table: "Table", kpi: "Figure" };

export default function ExplorerPage() {
  return <Suspense fallback={<div className="st-skeleton" style={{ height: 480 }} />}><Explorer /></Suspense>;
}

/**
 * The Data Explorer: build one governed query (measure, period, grain, breakdown, filters, comparison), see it as a
 * chart or table, read its definition and coverage, and save it to a dashboard. Asking in words fills in the same
 * controls; the built-in matcher always works, AI only when switched on.
 */
function Explorer() {
  const { meta, demo } = useStudio();
  const params = useSearchParams();
  const [left, setLeft] = useState(true), [right, setRight] = useState(true);
  const [search, setSearch] = useState("");
  const [measure, setMeasure] = useState(() => meta.measures.some((m) => m.id === params.get("measure")) ? params.get("measure")! : "live_birds");
  const [preset, setPreset] = useState("published_12m");
  const [custom, setCustom] = useState(meta.presets.published_12m);
  const [grain, setGrain] = useState<Query["grain"]>("month");
  const [groupBy, setGroupBy] = useState<Query["groupBy"]>(null);
  const [compare, setCompare] = useState<Query["compare"]>(null);
  const [filters, setFilters] = useState<Query["filters"]>({});
  const [chart, setChart] = useState<ChartType | null>(null);
  const [asked, setAsked] = useState<{ via: string; understood: string[]; message?: string; aiFailed?: boolean } | null>(null);
  const [question, setQuestion] = useState(""), [asking, setAsking] = useState(false);

  const period = preset === "custom" ? custom : meta.presets[preset];
  const draft: Query = { measure, period, grain, groupBy, filters, compare };
  const checked = checkQuery(draft);
  const query = checked.query ?? null;
  const options = query ? chartsFor(query, groupBy === "parish" ? 11 : groupBy === "production" ? 3 : 0) : [];
  const chosen = chart && options.includes(chart) ? chart : options[0];
  const m = meta.measures.find((x) => x.id === measure)!;
  const dataset = meta.catalogue.find((d) => d.id === m.source);
  useEffect(() => { setChart(null); }, [measure, grain, groupBy]);

  const groups = useMemo(() => {
    const t = search.trim().toLowerCase();
    const list = meta.measures.filter((x) => !t || (x.name + " " + x.definition).toLowerCase().includes(t));
    return Object.entries(GROUP_OF).map(([key, label]) => ({ label, items: list.filter((x) => x.consent === key) })).filter((g) => g.items.length);
  }, [meta.measures, search]);

  async function ask() {
    if (!question.trim() || asking) return;
    setAsking(true);
    try {
      const r = await fetch("/api/studio/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setAsked({ via: "rules", understood: [], message: d.error || "That could not be read." }); return; }
      setAsked({ via: d.via, understood: d.understood ?? [], message: d.ok ? undefined : d.message, aiFailed: d.aiFailed });
      if (d.ok && d.query) {
        const q = d.query as Query;
        setMeasure(q.measure); setGrain(q.grain); setGroupBy(q.groupBy); setCompare(q.compare); setFilters(q.filters ?? {}); setPending(null); setMatch("");
        const match = Object.entries(meta.presets).find(([, p]) => p.from === q.period.from && p.to === q.period.to)?.[0];
        if (match) setPreset(match); else { setPreset("custom"); setCustom(q.period); }
      }
    } finally { setAsking(false); }
  }
  // Missing key = unrestricted. An empty draft must never be sent to checkQuery
  // because the server treats [] as absence of a restriction.
  const drawer = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState<Query["filters"] | null>(null);
  const [match, setMatch] = useState("");
  const selection = pending ?? filters ?? {};
  const invalidSelection = meta.dimensions.some(d => selection[d.id]?.length === 0);
  function choose(dim: "parish" | "production", values: string[]) {
    setPending({ ...selection, [dim]: values });
  }
  const applied = meta.dimensions.flatMap(d => {
    const list = filters?.[d.id];
    if (!list?.length) return [];
    const other = d.values.filter(v => !list.includes(v));
    return [d.name + ": " + (other.length && other.length < list.length
      ? "all except " + other.join(", ") : list.join(", "))];
  });

  return <>
    <header className="st-page-head">
      <div><h1>Data Explorer</h1><p>Choose an approved measure, a period and a breakdown. Every figure passes the publishing rules before it&apos;s shown.</p></div>
      <div className="st-page-actions">
        <button type="button" className="st-btn" aria-pressed={left} onClick={() => setLeft((v) => !v)}><Icon name="catalogue" />{left ? "Hide measures" : "Measures"}</button>
        <button type="button" className="st-btn" aria-pressed={right} onClick={() => setRight((v) => !v)}><Icon name="info" />{right ? "Hide details" : "Details"}</button>
      </div>
    </header>
    <DemoBanner />

    <div className="st-explorer" data-left={left ? "open" : "closed"} data-right={right ? "open" : "closed"}>
      <aside className="st-card st-panel" data-hidden={!left} aria-label="Measures">
        <div className="st-card-head"><div className="st-card-title"><h2>Measures</h2><p>{meta.measures.length} approved</p></div></div>
        <div className="st-card-body">
          <input className="st-input" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search measures" aria-label="Search measures" />
          {groups.map((g) => <div key={g.label} style={{ display: "grid", gap: 6 }}>
            <span className="st-group-label">{g.label}</span>
            <ul className="st-measure-list">{g.items.map((x) => <li key={x.id}><button type="button" aria-pressed={x.id === measure} onClick={() => setMeasure(x.id)}><strong>{x.name}</strong><small>{x.unit} · {x.level === "FACT" ? "Recorded" : "Calculated"}</small></button></li>)}</ul>
          </div>)}
          {!groups.length && <p style={{ color: "var(--st-muted)", fontSize: 13 }}>No measure matches. Prices, imports and official statistics arrive when authorised sources exist.</p>}
        </div>
      </aside>

      <div style={{ display: "grid", gap: 20, minWidth: 0 }}>
        <section className="st-card" aria-label="Build the query">
          <div className="st-card-head"><div className="st-card-title"><h2>Ask, or build the query</h2><p>{meta.ai.available ? "AI help is on: it only fills in these controls, it never sees any figures." : "Built-in question matching (AI help is off)."}</p></div></div>
          <div className="st-card-body st-query">
            <form className="st-ask" onSubmit={(e) => { e.preventDefault(); void ask(); }}>
              <input className="st-input" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={300} placeholder="For example: feed by parish compared to last year" aria-label="Ask in words" />
              <button type="submit" className="st-btn st-btn-primary" disabled={asking || !question.trim()}><Icon name={meta.ai.available ? "sparkle" : "search"} />{asking ? "Reading…" : "Ask"}</button>
            </form>
            {asked && <div className="st-ask-meta" role="status">
              <span className="st-badge">{asked.via === "ai" ? "Read by AI" : "Built-in matching"}{asked.aiFailed ? " (AI unavailable)" : ""}</span>
              {asked.message ? <span>{asked.message}</span> : asked.understood.map((u) => <span key={u} className="st-chip">{u}</span>)}
            </div>}
            <div className="st-query-row">
              <label className="st-field"><span>Period</span>
                <select className="st-select" value={preset} onChange={(e) => setPreset(e.target.value)}>{Object.keys(meta.presets).map((p) => <option key={p} value={p}>{PRESET_LABEL[p] ?? p}</option>)}<option value="custom">Custom dates</option></select></label>
              <label className="st-field"><span>Time grain</span>
                <select className="st-select" value={grain} onChange={(e) => setGrain(e.target.value as Query["grain"])}><option value="month">Monthly</option><option value="quarter">Quarterly</option><option value="year">Yearly</option><option value="none">Whole period</option></select></label>
              <label className="st-field"><span>Break down by</span>
                <select className="st-select" value={groupBy ?? ""} onChange={(e) => setGroupBy((e.target.value || null) as Query["groupBy"])}><option value="">No breakdown</option>{meta.dimensions.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
              <label className="st-field"><span>Compare with</span>
                <select className="st-select" value={compare ?? ""} onChange={(e) => setCompare((e.target.value || null) as Query["compare"])}><option value="">No comparison</option><option value="previous_period">The period before</option><option value="previous_year">Same period last year</option></select></label>
            </div>
            {preset === "custom" && <div className="st-query-row">
              <label className="st-field"><span>From</span><input className="st-input" type="date" value={custom.from} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} /></label>
              <label className="st-field"><span>To</span><input className="st-input" type="date" value={custom.to} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} /></label>
            </div>}
            <button className="st-btn" type="button" aria-haspopup="dialog" onClick={() => {
              setPending(null); setMatch(""); drawer.current?.showModal();
            }}><Icon name="filter" /> Filters {applied.length ? "(" + applied.length + ")" : ""}</button>
            <dialog ref={drawer} className="st-filter-drawer" aria-label="Filter records" onClose={() => { setPending(null); setMatch(""); }}>
              <div className="st-page-actions"><h2>Filter records</h2>
                <button type="button" className="st-btn st-btn-ghost" onClick={() => drawer.current?.close()}>Close</button>
              </div>
              <p>Tick any values within each group. Both groups must match. Charts and exports use applied filters.</p>
              <input type="search" className="st-input" aria-label="Search filter choices" placeholder="Search choices" value={match} onChange={e => setMatch(e.target.value)} />
              <div className="st-query-row" style={{marginTop:12,gridTemplateColumns:"repeat(auto-fit,minmax(min(210px,100%),1fr))"}}>
                {meta.dimensions.map(d => {
                  const values = selection[d.id] ?? d.values;
                  const visible = d.values.filter(v => v.toLowerCase().includes(match.trim().toLowerCase()));
                  return <fieldset key={d.id} className="st-field" style={{border:0,padding:0,margin:0}}>
                    <legend>{d.name} · {values.length} of {d.values.length}</legend>
                    <div>
                      <button type="button" className="st-btn st-btn-ghost st-btn-sm" onClick={() => choose(d.id,[...d.values])}>All</button>
                      <button type="button" className="st-btn st-btn-ghost st-btn-sm" onClick={() => choose(d.id,[])}>None</button>
                    </div>
                    <div className="st-checks">{visible.map(v => <div key={v}><label>
                      <input type="checkbox" checked={values.includes(v)} onChange={() => choose(d.id,values.includes(v) ? values.filter(x => x !== v) : [...values,v])} /> {v}</label>
                      <button type="button" aria-label={"Only " + v} className="st-btn st-btn-ghost st-btn-sm" onClick={e => { e.preventDefault(); choose(d.id,[v]); }}>Only</button>
                    </div>)}</div>
                    {!visible.length && <small>No matching choices</small>}
                  </fieldset>;
                })}
              </div>
              <div role="status">{invalidSelection ? "Choose at least one value in each group before applying." : pending ? "Apply to update the report." : ""}</div>
              <div className="st-chips st-filter-footer">
                <button type="button" className="st-btn" disabled={!pending || invalidSelection} onClick={() => {
                  if (!pending || invalidSelection) return;
                  const next = {...pending};
                  for (const d of meta.dimensions) if (d.values.every(v => next[d.id]?.includes(v))) delete next[d.id];
                  setFilters(next); drawer.current?.close();
                }}>Apply filters</button>
                <button type="button" className="st-btn st-btn-ghost" onClick={() => drawer.current?.close()}>Cancel</button>
              </div>
            </dialog>
            {applied.length > 0 && <div className="st-chips">{applied.map(label => <span className="st-chip is-brand" key={label}>{label}</span>)}<button type="button" className="st-btn st-btn-ghost st-btn-sm" onClick={() => {setFilters({});setPending(null);setMatch("");}}>Clear filters</button></div>}

            {checked.error && <div className="st-alert is-error" role="alert"><Icon name="warning" /><span>{checked.error}</span></div>}
            {query && <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span style={{ color: "var(--st-muted)", fontSize: 12 }}>Chart</span>
              <div className="st-seg" role="group" aria-label="Chart type">{options.map((o) => <button key={o} type="button" aria-pressed={chosen === o} onClick={() => setChart(o)}>{CHART_LABEL[o]}</button>)}</div>
              <SaveToDashboard query={query} chart={chosen} title={`${m.name}${groupBy ? ` by ${groupBy === "parish" ? "parish" : "production type"}` : ""}`} demo={demo} />
            </div>}
          </div>
        </section>
        {query && <ChartWidget key={JSON.stringify(query) + chosen} title={`${m.name}${groupBy ? ` by ${groupBy === "parish" ? "parish" : "production type"}` : ""}`} query={query} chart={chosen} height={360} />}
      </div>

      <aside className="st-card st-panel st-right" data-hidden={!right} aria-label="Definition and method">
        <div className="st-card-head"><div className="st-card-title"><h2>{m.name}</h2><p>{m.unit}</p></div></div>
        <div className="st-card-body">
          <dl className="st-def">
            <dt>Definition</dt><dd>{m.definition}</dd>
            <dt>How it&apos;s combined</dt><dd>{m.kind === "RATIO" ? "A ratio of two figures, each passing the rules first. Never averaged across farms." : m.kind === "AVERAGE_LEVEL" ? "An average level (bird-days ÷ days). Never added across months." : "Added across farms and days."}</dd>
            <dt>Caveat</dt><dd>{m.caveat}</dd>
            <dt>Source dataset</dt><dd>{dataset ? <Link href={`/studio/catalogue#${dataset.id}`} style={{ textDecoration: "underline" }}>{dataset.name}</Link> : m.source}<br /><span style={{ color: "var(--st-muted)", fontSize: 12 }}>{dataset?.grain}</span></dd>
            <dt>Farm consent needed</dt><dd><span className="st-mono">{m.consent}</span></dd>
            <dt>Publishing rules</dt><dd>At least {meta.rules.minFarms} farms · no farm above {Math.round(meta.rules.dominanceShare * 100)}% · {meta.rules.publicationDelayDays}-day delay · a hidden figure can&apos;t be worked out from totals.</dd>
            <dt>Label</dt><dd>Participants only, never national figures.</dd>
            <dt>Methodology</dt><dd><span className="st-mono">v{meta.methodologyVersion}</span></dd>
          </dl>
        </div>
      </aside>
    </div>
  </>;
}

/** Adds the current analysis to a saved dashboard (or a new one): the query and chart only, never the figures. */
function SaveToDashboard({ query, chart, title, demo }: { query: Query; chart: ChartType; title: string; demo: boolean }) {
  const [open, setOpen] = useState(false), [list, setList] = useState<Dashboard[] | null>(null), [target, setTarget] = useState(""), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => { if (open && !list) fetch("/api/studio/dashboards").then((r) => r.json()).then((d) => setList((d.dashboards ?? []).filter((x: { mine?: boolean }) => x.mine !== false))).catch(() => setList([])); }, [open, list]);
  async function save() {
    setBusy(true); setMsg("");
    const base: Dashboard = list?.find((d) => d.id === target) ?? { id: null, name: "My analysis", widgets: [] };
    const widget = { id: `w-${Date.now().toString(36)}`, kind: chart === "map" ? "map" : chart === "table" ? "table" : "chart", span: 6, title, query, chart };
    const r = await fetch("/api/studio/dashboards", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...base, widgets: [...base.widgets, widget] }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setMsg(d.error || "Could not save."); return; }
    setMsg(`Added to ${d.dashboard.name}.`); setList(null);
  }
  return <span style={{ marginLeft: "auto", display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
    {open && <>
      <select className="st-select" style={{ width: 200, height: 32 }} value={target} onChange={(e) => setTarget(e.target.value)} aria-label="Dashboard">
        <option value="">New dashboard</option>{(list ?? []).map((d) => <option key={d.id ?? d.name} value={d.id ?? ""}>{d.name}</option>)}
      </select>
      <button type="button" className="st-btn st-btn-primary st-btn-sm" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Add"}</button>
    </>}
    {!open && <button type="button" className="st-btn st-btn-sm" onClick={() => setOpen(true)}><Icon name="plus" />Save to dashboard</button>}
    {msg && <span role="status" style={{ fontSize: 12, color: "var(--st-text-2)" }}>{msg}{demo ? " It will show real data unless the demo scope is chosen." : ""} <Link href="/studio/builder" style={{ textDecoration: "underline" }}>Open</Link></span>}
  </span>;
}
