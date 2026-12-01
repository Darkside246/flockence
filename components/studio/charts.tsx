"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { formatValue, REASON_TEXT, type Point, type Result } from "@/lib/studio-rules.mjs";
import { PARISH_ATTRIBUTION, PARISH_SHAPES, PARISH_VIEWBOX } from "@/lib/barbados-parishes";

/**
 * The Studio's charts, drawn as SVG (no chart library: Flockence draws its own, and this keeps the bundle small).
 * Every chart: the same colours for the same series, restrained grid, a tooltip that also works from the keyboard
 * (arrow keys), a text summary for screen readers, and hidden (suppressed) figures drawn as hatched marks with the
 * reason, never as zero.
 */

const SERIES = ["var(--st-s1)", "var(--st-s2)", "var(--st-s3)", "var(--st-s4)", "var(--st-s5)", "var(--st-s6)", "var(--st-s7)", "var(--st-s8)"];
/** One colour per measure, kept on every chart; groups get fixed colours by their place in the breakdown. */
export const MEASURE_COLOUR: Record<string, string> = { live_birds: SERIES[0], losses: SERIES[4], mortality_rate: SERIES[5], feed_kg: SERIES[2], feed_per_bird: SERIES[1], slaughtered: SERIES[3], dressed_kg: SERIES[6] };
const GROUP_COLOUR: Record<string, string> = { Broiler: SERIES[0], Layer: SERIES[2], "Not recorded": SERIES[7] };
const PARISH_ORDER = ["Saint Philip", "Saint Michael", "Christ Church", "Saint George", "Saint John", "Saint Thomas", "Saint Lucy", "Saint Andrew", "Saint Peter", "Saint James", "Saint Joseph"];
export function colourFor(result: Pick<Result, "measure" | "groupBy">, group: string, index: number) {
  if (!result.groupBy) return MEASURE_COLOUR[result.measure.id] ?? SERIES[0];
  if (GROUP_COLOUR[group]) return GROUP_COLOUR[group];
  const p = PARISH_ORDER.indexOf(group);
  return SERIES[(p >= 0 ? p : index) % SERIES.length];
}

const fmt = (v: number | null, format: string) => formatValue(v, format);
function compact(v: number) {
  const a = Math.abs(v);
  if (a >= 1e6) return (v / 1e6).toFixed(a >= 1e7 ? 0 : 1) + "M";
  if (a >= 1e4) return Math.round(v / 1e3) + "k";
  if (a >= 1e3) return (v / 1e3).toFixed(1) + "k";
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}
function niceTicks(max: number, count = 4) {
  if (!(max > 0)) return [0, 1];
  const raw = max / count, pow = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw;
  const top = Math.ceil(max / step) * step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
}
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

function Hatch() {
  return <defs><pattern id="st-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="transparent" /><line x1="0" y1="0" x2="0" y2="6" stroke="var(--st-muted)" strokeWidth="1.5" strokeOpacity="0.45" /></pattern></defs>;
}

type Tip = { x: number; y: number; title: string; rows: Array<{ colour: string; name: string; value: string }>; note?: string } | null;
function Tooltip({ tip }: { tip: Tip }) {
  if (!tip) return null;
  return <div className="st-tooltip" style={{ left: tip.x, top: tip.y }} role="presentation">
    <h4>{tip.title}</h4>
    <ul>{tip.rows.map((r) => <li key={r.name}><i style={{ background: r.colour }} /><span>{r.name}</span><b>{r.value}</b></li>)}</ul>
    {tip.note && <p>{tip.note}</p>}
  </div>;
}
const valueText = (p: Point | undefined, format: string, unit: string) => !p ? "—" : p.published ? `${fmt(p.value, format)} ${unit}` : "Hidden";
const reasonOf = (p: Point | undefined) => (p && !p.published && p.reason ? REASON_TEXT[p.reason] ?? p.detail ?? "" : "");

/** A text summary of a result for screen readers and for the chart's caption. */
export function summarise(result: Result): string {
  const s = result.series[0];
  if (!s) return "No figures.";
  const shown = result.series.flatMap((x) => x.points).filter((p) => p.published);
  const hidden = result.coverage.suppressed;
  if (!shown.length) return `No ${result.measure.name.toLowerCase()} figure can be shown for this period${hidden ? ": every figure is hidden by the publishing rules" : ""}.`;
  if (!result.groupBy) {
    const pts = s.points.filter((p) => p.published);
    const max = pts.reduce((a, b) => ((b.value ?? 0) > (a.value ?? 0) ? b : a)), last = pts[pts.length - 1];
    return `${result.measure.name}: latest ${last.label} ${fmt(last.value, result.measure.format)} ${result.measure.unit}; highest ${max.label} ${fmt(max.value, result.measure.format)}. ${hidden ? `${hidden} figure(s) hidden by the publishing rules.` : ""}`;
  }
  return `${result.measure.name} by ${result.groupBy}, ${result.series.length} groups. ${hidden ? `${hidden} figure(s) hidden by the publishing rules.` : ""}`;
}

// ---------------------------------------------------------------------------------------------------------------
// Time charts: line, area, bar (grouped) and stacked bar
// ---------------------------------------------------------------------------------------------------------------
export function TimeChart({ result, comparison, type, height = 300 }: { result: Result; comparison?: Result | null; type: "line" | "area" | "bar" | "stacked"; height?: number }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const desc = useId();
  const { measure, buckets } = result;
  const series = result.series.slice(0, 8).filter((s) => !hidden.has(s.group));
  const tooMany = result.series.length > 8;
  const pad = { l: 48, r: 12, t: 12, b: 28 };
  const w = Math.max(width, 240), h = height;
  const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
  const stacked = type === "stacked";
  const values = buckets.map((_, i) => stacked ? series.reduce((s, x) => s + (x.points[i].published ? x.points[i].value ?? 0 : 0), 0) : Math.max(0, ...series.map((x) => (x.points[i].published ? x.points[i].value ?? 0 : 0)), ...(comparison ? comparison.series.map((x) => (x.points[i]?.published ? x.points[i].value ?? 0 : 0)) : [])));
  const ticks = niceTicks(Math.max(...values, 0));
  const top = ticks[ticks.length - 1] || 1;
  const x = (i: number) => pad.l + (buckets.length === 1 ? iw / 2 : (iw * (i + 0.5)) / buckets.length);
  const y = (v: number) => pad.t + ih - (v / top) * ih;
  const band = iw / Math.max(buckets.length, 1);
  const labelEvery = Math.max(1, Math.ceil(buckets.length / Math.max(2, Math.floor(iw / 64))));

  function linePath(points: Point[]) {
    let d = "", pen = false;
    points.forEach((p, i) => { if (p.published && p.value != null) { d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`; pen = true; } else pen = false; });
    return d;
  }
  function areaPath(points: Point[]) {
    const runs: Array<Array<[number, number]>> = [];
    let cur: Array<[number, number]> = [];
    points.forEach((p, i) => { if (p.published && p.value != null) cur.push([x(i), y(p.value)]); else if (cur.length) { runs.push(cur); cur = []; } });
    if (cur.length) runs.push(cur);
    return runs.map((r) => `M${r[0][0]},${y(0)}` + r.map(([a, b]) => `L${a.toFixed(1)},${b.toFixed(1)}`).join("") + `L${r[r.length - 1][0]},${y(0)}Z`).join("");
  }

  const tipFor = (i: number): Tip => {
    const b = buckets[i];
    const rows = series.map((s, k) => ({ colour: colourFor(result, s.group, k), name: result.groupBy ? s.group : measure.short, value: valueText(s.points[i], measure.format, measure.unit) }));
    if (comparison) comparison.series.slice(0, 1).forEach((s) => rows.push({ colour: "var(--st-muted)", name: `${comparison.buckets[i]?.label ?? "Earlier"} (compare)`, value: valueText(s.points[i], measure.format, measure.unit) }));
    const why = series.map((s) => reasonOf(s.points[i])).find(Boolean);
    const farms = series.length === 1 && series[0].points[i].published ? `${series[0].points[i].contributingFarms} farms contributed.` : "";
    return { x: Math.min(Math.max(x(i), 100), w - 100), y: pad.t + 8, title: b.label, rows, note: why || farms || undefined };
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") { e.preventDefault(); setHover((v) => Math.min(buckets.length - 1, (v ?? -1) + 1)); }
    if (e.key === "ArrowLeft") { e.preventDefault(); setHover((v) => Math.max(0, (v ?? buckets.length) - 1)); }
    if (e.key === "Escape") setHover(null);
  };

  return <div>
    <div className="st-chart" ref={ref} style={{ height: h }} tabIndex={0} role="img" aria-label={`${measure.name} chart. Use the arrow keys to read each period.`} aria-describedby={desc}
      onKeyDown={onKey} onBlur={() => setHover(null)} onMouseLeave={() => setHover(null)}
      onMouseMove={(e) => { const r = (e.currentTarget as HTMLDivElement).getBoundingClientRect(); const i = Math.floor((e.clientX - r.left - pad.l) / band); setHover(i >= 0 && i < buckets.length ? i : null); }}>
      {width > 0 && <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h}>
        <Hatch />
        <g className="grid">{ticks.map((t) => <line key={t} x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} />)}</g>
        <g className="axis">
          {ticks.map((t) => <text key={t} x={pad.l - 8} y={y(t) + 4} textAnchor="end">{measure.format === "percent" ? `${t}%` : compact(t)}</text>)}
          {buckets.map((b, i) => i % labelEvery === 0 ? <text key={b.key} x={x(i)} y={h - 8} textAnchor="middle">{buckets.length > 14 ? b.label.replace(/ (\d{2})(\d{2})$/, " $2") : b.label}</text> : null)}
        </g>
        <line className="baseline" x1={pad.l} x2={w - pad.r} y1={y(0)} y2={y(0)} />
        {hover != null && <line className="cursor" x1={x(hover)} x2={x(hover)} y1={pad.t} y2={y(0)} />}

        {/* Hidden figures: a hatched band where the value would be, never a zero. */}
        {series.length === 1 && series[0].points.map((p, i) => !p.published && p.reason !== "NO_DATA" ? <rect key={"s" + i} className="suppressed" x={x(i) - Math.min(band * 0.32, 14)} y={pad.t + ih * 0.55} width={Math.min(band * 0.64, 28)} height={ih * 0.45} rx={3} /> : null)}

        {(type === "line" || type === "area") && comparison && comparison.series.slice(0, 1).map((s) => <path key="cmp" d={linePath(s.points)} fill="none" stroke="var(--st-muted)" strokeWidth={1.75} className="compare-line" />)}
        {type === "area" && series.map((s, k) => <path key={"a" + s.group} className="mark" d={areaPath(s.points)} fill={colourFor(result, s.group, k)} fillOpacity={series.length > 1 ? 0.08 : 0.16} />)}
        {(type === "line" || type === "area") && series.map((s, k) => <g key={s.group}>
          <path className="mark" d={linePath(s.points)} fill="none" stroke={colourFor(result, s.group, k)} strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={k === 1 ? "6 3" : k === 2 ? "2 3" : undefined} />
          {s.points.map((p, i) => p.published && p.value != null && (hover === i || buckets.length <= 16) ? <circle key={i} className="mark" cx={x(i)} cy={y(p.value)} r={hover === i ? 4.5 : 2.75} fill="var(--st-surface)" stroke={colourFor(result, s.group, k)} strokeWidth={2} /> : null)}
        </g>)}

        {type === "bar" && (() => {
          const n = series.length + (comparison ? 1 : 0), bw = Math.max(3, Math.min(28, (band * 0.7) / n));
          return buckets.map((b, i) => <g key={b.key}>
            {comparison && (() => { const p = comparison.series[0]?.points[i]; return p?.published && p.value != null ? <rect x={x(i) - (n * bw) / 2} y={y(p.value)} width={bw - 2} height={y(0) - y(p.value)} rx={3} fill="var(--st-muted)" fillOpacity={0.45} /> : null; })()}
            {series.map((s, k) => { const p = s.points[i]; const left = x(i) - (n * bw) / 2 + (k + (comparison ? 1 : 0)) * bw; return p.published && p.value != null ? <rect key={s.group} className="mark" x={left} y={y(p.value)} width={bw - 2} height={Math.max(1, y(0) - y(p.value))} rx={3} fill={colourFor(result, s.group, k)} /> : null; })}
          </g>);
        })()}
        {stacked && buckets.map((b, i) => { let acc = 0; const bw = Math.max(4, Math.min(34, band * 0.62)); return <g key={b.key}>{series.map((s, k) => { const p = s.points[i]; if (!p.published || !p.value) return null; const y0 = y(acc), y1 = y(acc + p.value); acc += p.value; return <rect key={s.group} className="mark" x={x(i) - bw / 2} y={y1} width={bw} height={Math.max(1, y0 - y1)} fill={colourFor(result, s.group, k)} />; })}</g>; })}
      </svg>}
      <Tooltip tip={hover != null && width > 0 ? tipFor(hover) : null} />
    </div>
    <ul className="st-legend">
      {result.series.slice(0, 8).map((s, k) => result.groupBy ? <li key={s.group}><button type="button" aria-pressed={!hidden.has(s.group)} onClick={() => setHidden((h0) => { const n = new Set(h0); if (n.has(s.group)) n.delete(s.group); else n.add(s.group); return n; })}><i style={{ background: colourFor(result, s.group, k) }} />{s.group}</button></li> : <li key={s.group}><i style={{ background: colourFor(result, s.group, k) }} />{measure.name} ({measure.unit})</li>)}
      {comparison && <li><i className={type === "bar" ? undefined : "dash"} style={type === "bar" ? { background: "var(--st-muted)", opacity: 0.6 } : undefined} />{comparison.period.from.slice(0, 7)} to {comparison.period.to.slice(0, 7)} (comparison)</li>}
      {result.coverage.suppressed > 0 && <li><i className="hatch" />Hidden by the publishing rules</li>}
    </ul>
    {tooMany && <p className="st-chart-note">Showing the first 8 of {result.series.length} groups. Use the table or a heatmap for all of them.</p>}
    <p className="st-sr" id={desc}>{summarise(result)}</p>
  </div>;
}

// ---------------------------------------------------------------------------------------------------------------
// One value per group: horizontal bars, donut
// ---------------------------------------------------------------------------------------------------------------
const lastPoints = (result: Result) => result.series.map((s, k) => ({ group: s.group, point: s.points[s.points.length - 1], colour: colourFor(result, s.group, k) }));

export function BarHChart({ result, onSelect, selected }: { result: Result; onSelect?: (group: string) => void; selected?: string | null }) {
  const rows = lastPoints(result).sort((a, b) => (b.point.value ?? -1) - (a.point.value ?? -1));
  const max = Math.max(1, ...rows.map((r) => r.point.value ?? 0));
  return <div>
    <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 }} aria-label={`${result.measure.name} by ${result.groupBy}`}>
      {rows.map((r) => <li key={r.group}>
        <button type="button" onClick={() => onSelect?.(r.group)} aria-pressed={selected === r.group} disabled={!onSelect}
          style={{ width: "100%", display: "grid", gridTemplateColumns: "minmax(96px, 30%) minmax(0, 1fr) 86px", gap: 12, alignItems: "center", padding: 0, border: 0, background: "transparent", cursor: onSelect ? "pointer" : "default", textAlign: "left" }}>
          <span style={{ fontSize: 13, color: selected === r.group ? "var(--st-text)" : "var(--st-text-2)", fontWeight: selected === r.group ? 600 : 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.group}</span>
          <span style={{ height: 12, borderRadius: 4, background: "var(--st-surface-3)", overflow: "hidden" }}>
            {r.point.published ? <span style={{ display: "block", height: "100%", width: `${Math.max(2, ((r.point.value ?? 0) / max) * 100)}%`, background: r.colour, borderRadius: 4 }} /> : <span style={{ display: "block", height: "100%", width: "100%", background: "var(--st-hatch)" }} title={reasonOf(r.point)} />}
          </span>
          <span className="st-num" style={{ textAlign: "right", fontSize: 13, fontWeight: 600, color: r.point.published ? "var(--st-text)" : "var(--st-muted)" }}>{r.point.published ? fmt(r.point.value, result.measure.format) : "Hidden"}</span>
        </button>
      </li>)}
    </ul>
    <p className="st-chart-note">{result.measure.unit}. {result.coverage.suppressed ? "Hatched rows are hidden by the publishing rules." : ""}</p>
  </div>;
}

export function DonutChart({ result }: { result: Result }) {
  const rows = lastPoints(result).filter((r) => r.point.published && (r.point.value ?? 0) > 0);
  const total = rows.reduce((s, r) => s + (r.point.value ?? 0), 0);
  const hiddenCount = lastPoints(result).filter((r) => !r.point.published && r.point.reason !== "NO_DATA").length;
  let angle = -Math.PI / 2;
  const arc = (a0: number, a1: number, r0: number, r1: number) => {
    const p = (a: number, r: number) => `${100 + r * Math.cos(a)},${100 + r * Math.sin(a)}`;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    return `M${p(a0, r1)}A${r1},${r1} 0 ${large} 1 ${p(a1, r1)}L${p(a1, r0)}A${r0},${r0} 0 ${large} 0 ${p(a0, r0)}Z`;
  };
  if (!total) return <Empty title="Nothing to show as parts of a whole" text={hiddenCount ? "The parts are hidden by the publishing rules." : "No figures for this period."} />;
  return <div style={{ display: "grid", gridTemplateColumns: "minmax(140px, 200px) minmax(0, 1fr)", gap: 20, alignItems: "center" }}>
    <svg viewBox="0 0 200 200" role="img" aria-label={`${result.measure.name}: share by ${result.groupBy}`}>
      {rows.map((r) => { const a0 = angle, a1 = angle + ((r.point.value ?? 0) / total) * Math.PI * 2 - 0.012; angle = a1 + 0.012; return <path key={r.group} d={arc(a0, a1, 62, 92)} fill={r.colour}><title>{`${r.group}: ${fmt(r.point.value, result.measure.format)} ${result.measure.unit}`}</title></path>; })}
      <text x="100" y="96" textAnchor="middle" style={{ fill: "var(--st-text)", fontSize: 22, fontWeight: 650 }} className="st-num">{compact(total)}</text>
      <text x="100" y="116" textAnchor="middle" style={{ fill: "var(--st-muted)", fontSize: 11 }}>{result.measure.unit}</text>
    </svg>
    <ul className="st-legend" style={{ display: "grid", gap: 8, margin: 0 }}>
      {rows.map((r) => <li key={r.group} style={{ justifyContent: "space-between", width: "100%" }}><span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><i style={{ background: r.colour }} />{r.group}</span><b className="st-num" style={{ color: "var(--st-text)" }}>{Math.round(((r.point.value ?? 0) / total) * 100)}%</b></li>)}
      {hiddenCount > 0 && <li><i className="hatch" />{hiddenCount} part(s) hidden</li>}
    </ul>
  </div>;
}

// ---------------------------------------------------------------------------------------------------------------
// Heatmap: groups × periods
// ---------------------------------------------------------------------------------------------------------------
export function HeatmapChart({ result }: { result: Result }) {
  const max = Math.max(1, ...result.series.flatMap((s) => s.points.map((p) => (p.published ? p.value ?? 0 : 0))));
  const base = MEASURE_COLOUR[result.measure.id] ?? SERIES[0];
  return <div style={{ overflowX: "auto" }}>
    <table className="st-table" style={{ borderSpacing: 3, borderCollapse: "separate", fontSize: 11 }} aria-label={`${result.measure.name} heatmap`}>
      <thead><tr><th scope="col" style={{ position: "static", background: "transparent", border: 0 }}><span className="st-sr">Group</span></th>{result.buckets.map((b) => <th key={b.key} scope="col" style={{ position: "static", background: "transparent", border: 0, height: 24, padding: "0 2px", textAlign: "center", fontSize: 10 }}>{b.label.replace(/ 20(\d\d)$/, " $1")}</th>)}</tr></thead>
      <tbody>{result.series.map((s) => <tr key={s.group}>
        <th scope="row" style={{ position: "static", background: "transparent", border: 0, height: 30, paddingLeft: 0, fontWeight: 500 }}>{s.group}</th>
        {s.points.map((p) => <td key={p.bucket} title={p.published ? `${s.group}, ${p.label}: ${fmt(p.value, result.measure.format)} ${result.measure.unit}` : `${s.group}, ${p.label}: ${reasonOf(p)}`}
          style={{ height: 30, minWidth: 34, padding: 0, border: 0, borderRadius: 5, textAlign: "center", color: "var(--st-text)", fontWeight: 600, background: p.published ? `color-mix(in srgb, ${base} ${Math.round(12 + ((p.value ?? 0) / max) * 78)}%, var(--st-surface-2))` : "var(--st-hatch)" }}>
          <span className="st-sr">{p.published ? fmt(p.value, result.measure.format) : "hidden"}</span>
        </td>)}
      </tr>)}</tbody>
    </table>
    <div className="st-scale"><span>Lower</span><span className="bar" style={{ background: `linear-gradient(90deg, color-mix(in srgb, ${base} 12%, var(--st-surface-2)), ${base})` }} /><span>Higher</span><span style={{ marginLeft: 12, display: "inline-flex", gap: 6, alignItems: "center" }}><i style={{ width: 12, height: 10, background: "var(--st-hatch)", border: "1px dashed var(--st-border-strong)", display: "inline-block", borderRadius: 2 }} />Hidden</span></div>
  </div>;
}

// ---------------------------------------------------------------------------------------------------------------
// Parish map: the real parish boundaries (geoBoundaries, CC BY 2.5, approximate), coloured by the figure. Only
// parish totals are drawn; nothing about a farm's location ever is.
// ---------------------------------------------------------------------------------------------------------------
const SHORT: Record<string, string> = { "Christ Church": "Christ Church", "Saint Andrew": "St Andrew", "Saint George": "St George", "Saint James": "St James", "Saint John": "St John", "Saint Joseph": "St Joseph", "Saint Lucy": "St Lucy", "Saint Michael": "St Michael", "Saint Peter": "St Peter", "Saint Philip": "St Philip", "Saint Thomas": "St Thomas" };
export function ParishMap({ result, selected, onSelect }: { result: Result; selected?: string | null; onSelect?: (p: string | null) => void }) {
  const byParish = new Map(lastPoints(result).map((r) => [r.group, r.point]));
  const max = Math.max(1, ...[...byParish.values()].map((p) => (p.published ? p.value ?? 0 : 0)));
  const base = MEASURE_COLOUR[result.measure.id] ?? SERIES[0];
  const [hover, setHover] = useState<string | null>(null);
  const describe = (parish: string) => { const p = byParish.get(parish); return `${parish}: ${p?.published ? `${fmt(p.value, result.measure.format)} ${result.measure.unit}` : reasonOf(p) || "no figure"}`; };
  const active = hover ?? selected ?? null;
  return <div className="st-map">
    <div style={{ position: "relative" }}>
      <svg viewBox={PARISH_VIEWBOX} role="group" aria-label={`${result.measure.name} by parish, map`} style={{ display: "block", width: "100%", maxHeight: 380, margin: "0 auto" }}>
        <Hatch />
        {PARISH_SHAPES.map((shape) => {
          const p = byParish.get(shape.name);
          const fill = p?.published ? `color-mix(in srgb, ${base} ${Math.round(18 + ((p.value ?? 0) / max) * 72)}%, var(--st-surface-2))` : "url(#st-hatch)";
          return <path key={shape.iso} d={shape.d} className="parish" fill={fill} data-iso={shape.iso}
            tabIndex={onSelect ? 0 : -1} role={onSelect ? "button" : "img"} aria-pressed={onSelect ? selected === shape.name : undefined} aria-label={describe(shape.name)}
            onMouseEnter={() => setHover(shape.name)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(shape.name)} onBlur={() => setHover(null)}
            onClick={() => onSelect?.(selected === shape.name ? null : shape.name)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect?.(selected === shape.name ? null : shape.name); } }} />;
        })}
        {PARISH_SHAPES.map((shape) => { const p = byParish.get(shape.name); return <g key={"l" + shape.iso} aria-hidden="true">
          <text x={shape.labelX} y={shape.labelY - 3} textAnchor="middle">{SHORT[shape.name]}</text>
          <text className="value" x={shape.labelX} y={shape.labelY + 9} textAnchor="middle">{p?.published ? compact(p.value ?? 0) : "–"}</text>
        </g>; })}
      </svg>
      <p className="st-map-readout" role="status" aria-live="polite">{active ? describe(active) : "Point at or select a parish."}</p>
    </div>
    <div className="st-scale"><span>Lower</span><span className="bar" style={{ background: `linear-gradient(90deg, color-mix(in srgb, ${base} 18%, var(--st-surface-2)), ${base})` }} /><span>Higher</span><span style={{ marginLeft: 12, display: "inline-flex", gap: 6, alignItems: "center" }}><i style={{ width: 12, height: 10, background: "var(--st-hatch)", border: "1px dashed var(--st-border-strong)", display: "inline-block", borderRadius: 2 }} />Hidden</span></div>
    <p className="st-chart-note">{PARISH_ATTRIBUTION} Farm locations are never shown.</p>
  </div>;
}

// ---------------------------------------------------------------------------------------------------------------
// Sparkline and table
// ---------------------------------------------------------------------------------------------------------------
export function Sparkline({ points, colour, height = 36 }: { points: Point[]; colour: string; height?: number }) {
  const vals = points.map((p) => (p.published ? p.value : null));
  const nums = vals.filter((v): v is number => v != null);
  if (nums.length < 2) return <svg viewBox="0 0 120 36" style={{ width: 120, height }} aria-hidden="true"><line x1="0" x2="120" y1="30" y2="30" stroke="var(--st-border)" strokeDasharray="3 3" /></svg>;
  const min = Math.min(...nums), max = Math.max(...nums), span = max - min || 1;
  let d = "", pen = false;
  vals.forEach((v, i) => { const x = (i / (vals.length - 1)) * 120; if (v == null) { pen = false; return; } d += `${pen ? "L" : "M"}${x.toFixed(1)},${(32 - ((v - min) / span) * 26).toFixed(1)}`; pen = true; });
  return <svg viewBox="0 0 120 36" style={{ width: 120, height }} aria-hidden="true"><path d={d} fill="none" stroke={colour} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

export function DataTable({ result, comparison }: { result: Result; comparison?: Result | null }) {
  const [sort, setSort] = useState<{ col: number; dir: 1 | -1 }>({ col: 0, dir: 1 });
  const rows = useMemo(() => {
    const out: Array<{ cells: ReactNode[]; sortKeys: Array<string | number> }> = [];
    result.series.forEach((s) => s.points.forEach((p, i) => {
      const cmp = comparison?.series.find((c) => c.group === s.group)?.points[i];
      out.push({
        sortKeys: [p.from, s.group, p.value ?? -Infinity, p.contributingFarms],
        cells: [p.label, ...(result.groupBy ? [s.group] : []),
          p.published ? fmt(p.value, result.measure.format) : <span className="hidden-value" key="h">{REASON_TEXT[p.reason ?? ""] ?? "Hidden"}</span>,
          ...(comparison ? [cmp?.published ? fmt(cmp.value, result.measure.format) : "—"] : []),
          p.published ? p.contributingFarms : p.contributingFarms > 0 ? "<" + result.rules.minFarms : "0"],
      });
    }));
    return out.sort((a, b) => (a.sortKeys[sort.col] > b.sortKeys[sort.col] ? 1 : a.sortKeys[sort.col] < b.sortKeys[sort.col] ? -1 : 0) * sort.dir);
  }, [result, comparison, sort]);
  const headers = ["Period", ...(result.groupBy ? [result.groupBy === "parish" ? "Parish" : "Production type"] : []), `${result.measure.name} (${result.measure.unit})`, ...(comparison ? ["Comparison"] : []), "Contributing farms"];
  const keyIndex = (h: number) => (result.groupBy ? [0, 1, 2, 2, 3] : [0, 2, 2, 3])[h] ?? 0;
  return <div className="st-table-wrap">
    <table className="st-table">
      <caption className="st-sr">{summarise(result)}</caption>
      <thead><tr>{headers.map((h, i) => <th key={h} scope="col" className={i >= headers.length - (comparison ? 3 : 2) ? "num" : undefined} aria-sort={sort.col === keyIndex(i) ? (sort.dir === 1 ? "ascending" : "descending") : undefined}>
        <button type="button" onClick={() => setSort((s) => ({ col: keyIndex(i), dir: s.col === keyIndex(i) ? (s.dir === 1 ? -1 : 1) : 1 }))}>{h}<span aria-hidden="true">{sort.col === keyIndex(i) ? (sort.dir === 1 ? "↑" : "↓") : ""}</span></button>
      </th>)}</tr></thead>
      <tbody>{rows.slice(0, 500).map((r, i) => <tr key={i}>{r.cells.map((c, j) => <td key={j} className={j >= r.cells.length - (comparison ? 3 : 2) ? "num" : undefined}>{c}</td>)}</tr>)}</tbody>
    </table>
  </div>;
}

export function Empty({ title, text }: { title: string; text: string }) {
  return <div className="st-empty"><strong>{title}</strong><span>{text}</span></div>;
}

/** CSV of a result: figures and reasons only, never farm-level data. */
export function resultCsv(result: Result, comparison?: Result | null) {
  const esc = (v: unknown) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = ["period_start", "period_end", "group", "measure", "unit", "value", "status", "contributing_farms", ...(comparison ? ["comparison_value"] : []), "label", "methodology_version"];
  const lines = [head.join(",")];
  result.series.forEach((s) => s.points.forEach((p, i) => {
    const c = comparison?.series.find((x) => x.group === s.group)?.points[i];
    lines.push([p.from, p.to, s.group, result.measure.id, result.measure.unit, p.published ? p.value : "", p.published ? "published" : (p.reason ?? "hidden").toLowerCase(), p.published ? p.contributingFarms : "", ...(comparison ? [c?.published ? c.value : ""] : []), result.label, result.methodologyVersion].map(esc).join(","));
  }));
  return lines.join("\n");
}
