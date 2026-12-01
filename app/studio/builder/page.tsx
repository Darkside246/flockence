"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/studio/icons";
import { useStudio } from "@/components/studio/studio-shell";
import { DashboardGrid, WidgetView } from "@/components/studio/dashboard-view";
import { DemoBanner } from "@/components/studio/page-parts";
import { ExportMenu } from "@/components/studio/export-menu";
import { chartsFor, checkDashboard, SPANS, type ChartType, type Dashboard, type Query, type Widget } from "@/lib/studio-rules.mjs";
import { overviewDashboard, templates, topics } from "@/lib/studio-templates";

export default function BuilderPage() {
  return <Suspense fallback={<div className="st-skeleton" style={{ height: 480 }} />}><Builder /></Suspense>;
}

const newId = () => `w-${Math.random().toString(36).slice(2, 9)}`;
type Entry = Dashboard & { mine?: boolean; owner?: string; sharedWith?: { id: string; name: string } | null };

/**
 * My Dashboards and the Dashboard Builder. Building a query happens in the Explorer; here widgets are arranged, resized,
 * renamed and saved. A saved dashboard holds queries and positions only, never figures.
 */
function Builder() {
  const params = useSearchParams();
  const { meta } = useStudio();
  const canEdit = meta.access.role !== "VIEWER";
  const [list, setList] = useState<Entry[] | null>(null);
  const [editing, setEditing] = useState<Entry | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(() => fetch("/api/studio/dashboards", { cache: "no-store" }).then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "Could not load dashboards."); setList(d.dashboards); }).catch((e) => setError(e.message)), []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const t = params.get("template");
    if (!t) return;
    if (t === "overview") setEditing(overviewDashboard());
    else { const topic = topics().find((x) => x.id === t); if (topic) setEditing({ ...topic.dashboard, id: null, name: `My ${topic.title.toLowerCase()}` }); }
  }, [params]);

  if (editing) return <Editor initial={editing} readOnly={!canEdit || editing.mine === false} onClose={() => { setEditing(null); void load(); }} />;
  const mine = list?.filter((d) => d.mine !== false) ?? null, shared = list?.filter((d) => d.mine === false) ?? [];
  return <>
    <header className="st-page-head">
      <div><h1>My Dashboards</h1><p>Arrange your own views from approved analyses. Dashboards hold queries and layouts, never data, and every figure is checked again when it&apos;s shown.</p></div>
      {canEdit && <div className="st-page-actions"><button type="button" className="st-btn st-btn-primary" onClick={() => setEditing({ id: null, name: "New dashboard", widgets: [] })}><Icon name="plus" />New dashboard</button></div>}
    </header>
    <DemoBanner />
    {error && <div className="st-alert is-error st-banner" role="alert"><Icon name="warning" /><span>{error}</span></div>}
    {shared.length > 0 && <>
      <h2 className="st-group-label" style={{ marginBottom: 12 }}>Shared with {meta.access.partner?.name ?? "your organisation"}</h2>
      <div className="st-dash-list" style={{ marginBottom: 28 }}>{shared.map((d) => <DashCard key={d.id} d={d} onOpen={() => setEditing(d)} />)}</div>
    </>}
    {(canEdit || (mine && mine.length > 0)) && <h2 className="st-group-label" style={{ marginBottom: 12 }}>Saved</h2>}
    {!mine ? <div className="st-dash-list">{[0, 1, 2].map((i) => <div key={i} className="st-skeleton" style={{ height: 180, borderRadius: 16 }} />)}</div>
      : mine.length === 0 ? (canEdit ? <div className="st-card"><div className="st-empty"><strong>No saved dashboards yet</strong><span>Start from a template below, or save an analysis from the Data Explorer.</span></div></div>
        : shared.length === 0 ? <div className="st-card"><div className="st-empty"><strong>No dashboards shared with you yet</strong><span>Your organisation&apos;s analysts or the Flockence data steward can share dashboards with you.</span></div></div> : null)
      : <div className="st-dash-list">{mine.map((d) => <DashCard key={d.id} d={d} onOpen={() => setEditing(d)} />)}</div>}
    {canEdit && <><h2 className="st-group-label" style={{ margin: "28px 0 12px" }}>Start from a template</h2>
    <div className="st-dash-list">{[overviewDashboard(), ...templates()].map((d) => <DashCard key={d.name} d={d} template onOpen={() => setEditing({ ...d, id: null, name: d.name === "Blank dashboard" ? "New dashboard" : `My ${d.name.toLowerCase()}` })} />)}</div></>}
  </>;
}

function DashCard({ d, onOpen, template }: { d: Entry; onOpen: () => void; template?: boolean }) {
  return <button type="button" className="st-card st-dash-card" onClick={onOpen} style={{ textAlign: "left", cursor: "pointer" }}>
    <div className="st-mini-grid" aria-hidden="true">{d.widgets.slice(0, 8).map((w) => <span key={w.id} style={{ gridColumn: `span ${w.span}` }} />)}{!d.widgets.length && <span style={{ gridColumn: "span 12", borderStyle: "dashed" }} />}</div>
    <h3>{d.name}</h3>
    <p>{d.widgets.length} widget{d.widgets.length === 1 ? "" : "s"}{template ? " · template" : ""}{d.mine === false && d.owner ? ` · by ${d.owner}` : ""}{d.mine !== false && d.sharedWith ? ` · shared with ${d.sharedWith.name}` : ""}</p>
  </button>;
}

function Editor({ initial, onClose, readOnly = false }: { initial: Entry; onClose: () => void; readOnly?: boolean }) {
  const { meta } = useStudio();
  const [shareWith, setShareWith] = useState(initial.sharedWith?.id ?? "");
  const [name, setName] = useState(initial.name);
  const [widgets, setWidgets] = useState<Widget[]>(initial.widgets);
  const [history, setHistory] = useState<Widget[][]>([]);
  const [preview, setPreview] = useState(readOnly);
  const [drawer, setDrawer] = useState<{ at: number } | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  const [id, setId] = useState(initial.id);

  const change = (next: Widget[]) => { setHistory((h) => [...h.slice(-30), widgets]); setWidgets(next); setMsg(""); };
  const move = (from: number, to: number) => { if (to < 0 || to >= widgets.length || from === to) return; const n = [...widgets]; const [x] = n.splice(from, 1); n.splice(to, 0, x); change(n); };
  const update = (i: number, patch: Partial<Widget>) => change(widgets.map((w, k) => (k === i ? { ...w, ...patch } : w)));
  const used = widgets.reduce((s, w) => s + w.span, 0);
  const slots = Math.max(3, Math.ceil((12 - (used % 12)) / 4) % 4 || 3);

  async function save(asNew = false) {
    const checked = checkDashboard({ id: asNew ? null : id, name, widgets });
    if (checked.error) { setMsg(checked.error); return; }
    setBusy(true); setMsg("");
    const r = await fetch("/api/studio/dashboards", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...checked.dashboard, shareWith: asNew ? "" : shareWith, ...(asNew ? { name: `${name} (copy)` } : {}) }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setMsg(d.error || "Could not save."); return; }
    setId(d.dashboard.id); if (asNew) setName(d.dashboard.name);
    setMsg("Saved.");
  }
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [renaming, setRenaming] = useState<number | null>(null);
  async function remove() {
    if (!id) { onClose(); return; }
    if (!confirmDelete) { setConfirmDelete(true); setMsg("Press Confirm delete to remove this layout. No data is affected."); return; }
    await fetch(`/api/studio/dashboards?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    onClose();
  }

  if (readOnly) return <div>
    <div className="st-builder-bar">
      <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1, minWidth: 220 }}>
        <button type="button" className="st-icon-btn" onClick={onClose} aria-label="Back to dashboards" title="Back"><Icon name="left" /></button>
        <h1 style={{ fontSize: 18, fontWeight: 650 }}>{initial.name}</h1>
        <span className="st-badge">{initial.owner ? `by ${initial.owner}` : "read-only"}</span>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        {msg && <span role="status" style={{ fontSize: 12, color: "var(--st-text-2)" }}>{msg}</span>}
        {widgets.some((w) => w.query) && <ExportMenu items={widgets.filter((w) => w.query).map((w) => ({ id: w.id, title: w.title || "Widget", query: w.query! }))} title={name} source="items" />}
        {meta.access.role !== "VIEWER" && <button type="button" className="st-btn" disabled={busy} onClick={() => void save(true)}><Icon name="copy" />Save a copy</button>}
      </div>
    </div>
    <DemoBanner />
    <DashboardGrid widgets={widgets} />
  </div>;

  return <div className={preview ? "" : "st-editing"}>
    <div className="st-builder-bar">
      <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1, minWidth: 220 }}>
        <button type="button" className="st-icon-btn" onClick={onClose} aria-label="Back to my dashboards" title="Back"><Icon name="left" /></button>
        <label className="st-sr" htmlFor="dash-name">Dashboard name</label>
        <input id="dash-name" className="st-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
        <span className="st-badge">{widgets.length} widget{widgets.length === 1 ? "" : "s"}</span>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        {msg && <span role="status" style={{ fontSize: 12, color: msg === "Saved." ? "var(--st-success)" : confirmDelete ? "var(--st-text-2)" : "var(--st-danger)" }}>{msg}</span>}
        <div className="st-seg" role="group" aria-label="Mode"><button type="button" aria-pressed={!preview} onClick={() => setPreview(false)}><Icon name="edit" /> Edit</button><button type="button" aria-pressed={preview} onClick={() => setPreview(true)}><Icon name="eye" /> Preview</button></div>
        {widgets.some((w) => w.query) && <ExportMenu items={widgets.filter((w) => w.query).map((w) => ({ id: w.id, title: w.title || "Widget", query: w.query! }))} title={name} source="items" />}
        {meta.shareTargets.length > 0 && <select className="st-select" style={{ width: "auto", height: 34 }} value={shareWith} onChange={(e) => { setShareWith(e.target.value); setMsg("Press Save to apply the sharing."); }} aria-label="Share with" title="Who else can open this dashboard, read-only. Figures always follow each viewer's own access.">
          <option value="">Only me</option>{meta.shareTargets.map((t) => <option key={t.id} value={t.id}>Share with {t.name}</option>)}
        </select>}
        <button type="button" className="st-btn" disabled={!history.length} onClick={() => { setWidgets(history[history.length - 1]); setHistory((h) => h.slice(0, -1)); }}><Icon name="undo" />Undo</button>
        <button type="button" className="st-btn" onClick={() => change(initial.widgets)}>Reset</button>
        <button type="button" className="st-btn st-btn-danger" onClick={() => void remove()} onBlur={() => setConfirmDelete(false)}><Icon name="trash" />{confirmDelete ? "Confirm delete" : "Delete"}</button>
        <button type="button" className="st-btn" disabled={busy} onClick={() => void save(true)}><Icon name="copy" />Save as new</button>
        <button type="button" className="st-btn st-btn-primary" disabled={busy} onClick={() => void save()}><Icon name="save" />{busy ? "Saving…" : "Save"}</button>
      </div>
    </div>
    <DemoBanner />

    {preview ? <DashboardGrid widgets={widgets} /> : <div className="st-grid">
      {widgets.map((w, i) => <div key={w.id} className={`st-edit-frame st-span-${w.span}`} style={{ minWidth: 0, opacity: drag === i ? 0.5 : 1 }}
        draggable onDragStart={(e) => { setDrag(i); e.dataTransfer.effectAllowed = "move"; }} onDragEnd={() => setDrag(null)}
        onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; }} onDrop={(e) => { e.preventDefault(); if (drag != null) move(drag, i); setDrag(null); }}>
        {renaming === i && <form onSubmit={(e) => { e.preventDefault(); const v = (e.currentTarget.elements.namedItem("t") as HTMLInputElement).value; update(i, { title: v.trim().slice(0, 80) }); setRenaming(null); }} style={{ display: "flex", gap: 8, marginBottom: 8 }}>
          <label className="st-sr" htmlFor={`rename-${w.id}`}>Widget title</label>
          <input id={`rename-${w.id}`} name="t" className="st-input" autoFocus defaultValue={w.title} maxLength={80} onKeyDown={(e) => { if (e.key === "Escape") setRenaming(null); }} />
          <button type="submit" className="st-btn st-btn-sm">Done</button>
        </form>}
        <div className="st-edit-bar"><span>{w.title || "Widget"} · {w.span} of 12</span><span className="st-edit-tools" role="group" aria-label={`Arrange ${w.title || "widget"}`}>
          <button type="button" className="st-icon-btn" title="Move earlier" aria-label="Move earlier" disabled={i === 0} onClick={() => move(i, i - 1)}><Icon name="left" /></button>
          <button type="button" className="st-icon-btn" title="Move later" aria-label="Move later" disabled={i === widgets.length - 1} onClick={() => move(i, i + 1)}><Icon name="right" /></button>
          <button type="button" className="st-icon-btn" title={`Width: ${w.span} of 12 columns`} aria-label={`Change width, now ${w.span} of 12 columns`} onClick={() => update(i, { span: SPANS[(SPANS.indexOf(w.span) + 1) % SPANS.length] })}><Icon name="resize" /></button>
          <button type="button" className="st-icon-btn" title="Rename" aria-label="Rename" aria-expanded={renaming === i} onClick={() => setRenaming(renaming === i ? null : i)}><Icon name="edit" /></button>
          <button type="button" className="st-icon-btn" title="Duplicate" aria-label="Duplicate" onClick={() => change([...widgets.slice(0, i + 1), { ...w, id: newId() }, ...widgets.slice(i + 1)])}><Icon name="copy" /></button>
          <button type="button" className="st-icon-btn" title="Remove" aria-label="Remove" onClick={() => change(widgets.filter((_, k) => k !== i))}><Icon name="trash" /></button>
        </span></div>
        <div className="st-grid" style={{ gridTemplateColumns: "minmax(0, 1fr)" }}><WidgetView widget={{ ...w, span: 12 }} /></div>
      </div>)}
      {Array.from({ length: widgets.length ? slots : 9 }, (_, k) => <div key={"slot" + k} className="st-slot st-span-4">
        <button type="button" className="st-slot-add" onClick={() => setDrawer({ at: widgets.length })}><span className="plus"><Icon name="plus" /></span>Add widget</button>
      </div>)}
    </div>}
    {drawer && <AddWidget onClose={() => setDrawer(null)} onAdd={(w) => { change([...widgets.slice(0, drawer.at), w, ...widgets.slice(drawer.at)]); setDrawer(null); }} />}
  </div>;
}

const KINDS: Array<{ kind: Widget["kind"]; title: string; text: string; icon: string }> = [
  { kind: "kpi", title: "KPI", text: "One figure with its change and trend", icon: "kpi" },
  { kind: "chart", title: "Chart", text: "Line, area, bars, stacked or heatmap", icon: "chart" },
  { kind: "map", title: "Parish map", text: "Figures on the parish map", icon: "map" },
  { kind: "table", title: "Table", text: "Sortable figures with reasons", icon: "table" },
  { kind: "note", title: "Text and notes", text: "Context, method or a briefing note", icon: "note" },
  { kind: "quality", title: "Data coverage", text: "How complete the records are", icon: "quality" },
];

/** The add-widget drawer: kind, measure, breakdown, period, chart and width. */
function AddWidget({ onClose, onAdd }: { onClose: () => void; onAdd: (w: Widget) => void }) {
  const { meta } = useStudio();
  const [kind, setKind] = useState<Widget["kind"]>("chart");
  const [measure, setMeasure] = useState("live_birds");
  const [groupBy, setGroupBy] = useState<Query["groupBy"]>(null);
  const [grain, setGrain] = useState<Query["grain"]>("month");
  const [preset, setPreset] = useState("published_12m");
  const [chart, setChart] = useState<ChartType | "">("");
  const [span, setSpan] = useState<Widget["span"]>(6);
  const [title, setTitle] = useState(""), [text, setText] = useState("");
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  const effective = useMemo<Query>(() => ({ measure, period: meta.presets[preset], grain: kind === "kpi" ? "none" : kind === "map" ? "none" : grain, groupBy: kind === "map" ? "parish" : kind === "kpi" ? null : groupBy, filters: {}, compare: null }), [measure, preset, grain, groupBy, kind, meta.presets]);
  const charts = chartsFor(effective, effective.groupBy === "parish" ? 11 : effective.groupBy ? 3 : 0).filter((c) => c !== "table" && c !== "map" && c !== "kpi");
  const m = meta.measures.find((x) => x.id === measure)!;
  function add() {
    const base = { id: newId(), kind, span: kind === "kpi" ? (span > 4 ? 3 : span) : span, title: title.trim() || (kind === "note" ? "Note" : kind === "quality" ? "Data coverage" : `${m.name}${effective.groupBy ? ` by ${effective.groupBy === "parish" ? "parish" : "production type"}` : ""}`) } as Widget;
    if (kind === "note") onAdd({ ...base, text });
    else if (kind === "quality") onAdd(base);
    else onAdd({ ...base, query: effective, chart: kind === "map" ? "map" : kind === "table" ? "table" : kind === "kpi" ? "kpi" : (chart || charts[0]) as ChartType });
  }
  return <>
    <div className="st-drawer-back" onClick={onClose} />
    <aside className="st-drawer" role="dialog" aria-modal="true" aria-labelledby="add-widget-title">
      <div className="st-drawer-head"><h2 id="add-widget-title">Add a widget</h2><button type="button" className="st-icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" /></button></div>
      <div className="st-drawer-body">
        <div className="st-kind-grid" role="group" aria-label="Widget type">{KINDS.map((k) => <button key={k.kind} type="button" aria-pressed={kind === k.kind} onClick={() => setKind(k.kind)}><Icon name={k.icon} /><strong>{k.title}</strong><small>{k.text}</small></button>)}</div>
        {kind !== "note" && kind !== "quality" && <>
          <label className="st-field"><span>Measure</span><select className="st-select" value={measure} onChange={(e) => setMeasure(e.target.value)}>{meta.measures.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.unit})</option>)}</select></label>
          <label className="st-field"><span>Period</span><select className="st-select" value={preset} onChange={(e) => setPreset(e.target.value)}>{Object.keys(meta.presets).map((p) => <option key={p} value={p}>{p.replace(/_/g, " ").replace("published", "publishable")}</option>)}</select></label>
          {kind !== "kpi" && kind !== "map" && <>
            <label className="st-field"><span>Time grain</span><select className="st-select" value={grain} onChange={(e) => setGrain(e.target.value as Query["grain"])}><option value="month">Monthly</option><option value="quarter">Quarterly</option><option value="year">Yearly</option><option value="none">Whole period</option></select></label>
            <label className="st-field"><span>Break down by</span><select className="st-select" value={groupBy ?? ""} onChange={(e) => setGroupBy((e.target.value || null) as Query["groupBy"])}><option value="">No breakdown</option>{meta.dimensions.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
            {kind === "chart" && <label className="st-field"><span>Chart</span><select className="st-select" value={chart || charts[0]} onChange={(e) => setChart(e.target.value as ChartType)}>{charts.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>}
          </>}
          <p style={{ color: "var(--st-muted)", fontSize: 12 }}>{m.definition}</p>
        </>}
        {kind === "note" && <label className="st-field"><span>Text</span><textarea className="st-input" style={{ height: 140, padding: 12 }} value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} /></label>}
        <label className="st-field"><span>Title (optional)</span><input className="st-input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} /></label>
        <fieldset className="st-field" style={{ border: 0, padding: 0, margin: 0 }}><legend style={{ color: "var(--st-text-2)", fontSize: 12, fontWeight: 550, marginBottom: 6 }}>Width (of 12 columns)</legend>
          <div className="st-seg">{SPANS.map((s) => <button key={s} type="button" aria-pressed={span === s} onClick={() => setSpan(s)}>{s}</button>)}</div></fieldset>
      </div>
      <div className="st-drawer-foot"><button type="button" className="st-btn" onClick={onClose}>Cancel</button><button type="button" className="st-btn st-btn-primary" onClick={add}><Icon name="plus" />Add widget</button></div>
    </aside>
  </>;
}
