"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

// Flockence's own chart parts (directive §54; owner, 4 Dec 2026). Hand-drawn SVG, no chart library (D-06), no vendor code
// (D-04). Rules from the data-visualisation method: 2px lines, columns at most 24px with a 4px rounded top on one
// baseline, recessive solid gridlines, one y-axis, a legend for two or more series, labels only where the story is (the
// latest value, a marked point), a hover and keyboard readout listing every series, and a table view. Colours come from
// --chart-1 / --chart-2 (validated as a pair for colour-blind readers in light and dark themes); text uses text tokens.

export type ChartColor = 1 | 2;
const color = (c: ChartColor = 1) => `var(--chart-${c})`;

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Clean y ticks: 0 (or a floor) to a round top, 4 steps. */
function niceTicks(min: number, max: number, count = 4) {
  if (!(max > min)) max = min + 1;
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const lo = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= max + step * 0.999; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return ticks;
}

export type Series = { key: string; name: string; color?: ChartColor; dashed?: boolean; points: { x: number; y: number | null }[] };

/** Legend: a short line (lines) or a swatch (columns) beside the name, in text colour. Shown for two or more series. */
export function Legend({ items, kind }: { items: { name: string; color?: ChartColor; dashed?: boolean }[]; kind: "line" | "column" }) {
  if (items.length < 2) return null;
  return <ul className="chart-legend">{items.map((s) => <li key={s.name}>
    {kind === "line"
      ? <svg width="18" height="8" aria-hidden="true"><line x1="1" y1="4" x2="17" y2="4" stroke={color(s.color)} strokeWidth="2" strokeLinecap="round" strokeDasharray={s.dashed ? "4 3" : undefined} /></svg>
      : <span className="chart-swatch" style={{ background: color(s.color) }} aria-hidden="true" />}
    {s.name}
  </li>)}</ul>;
}

/** A chart in a card: title, one-line subtitle (what and where from), legend, the chart, and a table view. */
export function ChartCard({ title, subtitle, legend, table, children, empty, wide }: { title: string; subtitle: string; legend?: ReactNode; table: { head: string[]; rows: (string | number)[][] }; children: ReactNode; empty?: string | null; wide?: boolean }) {
  return <section className={"ds-card chart-card" + (wide ? " chart-card-wide" : "")} aria-label={title}>
    <div className="ds-card-head"><div><h3>{title}</h3><p>{subtitle}</p></div></div>
    <div className="ds-card-body chart-body">
      {legend}
      {empty ? <div className="ds-empty chart-empty"><strong>{empty}</strong></div> : children}
      <details className="chart-table"><summary>Show as a table</summary>
        <div className="ds-table-wrap"><table className="ds-table"><thead><tr>{table.head.map((h, i) => <th key={h} scope="col" className={i ? "num" : undefined}>{h}</th>)}</tr></thead>
          <tbody>{table.rows.map((r, i) => <tr key={i}>{r.map((c, j) => j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j} className="num">{c}</td>)}</tr>)}</tbody></table></div>
      </details>
    </div>
  </section>;
}

const PAD = { l: 48, r: 16, t: 14, b: 26 };

/**
 * Line chart on one y-axis. Gaps (null) break the line. `markers` label one point each (a best week, a target).
 * Crosshair readout on hover and with the arrow keys when focused.
 */
export function LineChart({ series, xLabel, yFormat, height = 220, zeroBased = true, yMaxFixed, markers = [], label }: {
  series: Series[]; xLabel: (x: number) => string; yFormat: (y: number) => string; height?: number; zeroBased?: boolean; yMaxFixed?: number;
  markers?: { x: number; y: number; text: string; color?: ChartColor }[]; label: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const xs = useMemo(() => [...new Set(series.flatMap((s) => s.points.filter((p) => p.y != null).map((p) => p.x)))].sort((a, b) => a - b), [series]);
  const ys = series.flatMap((s) => s.points.map((p) => p.y).filter((y): y is number => y != null)).concat(markers.map((m) => m.y));
  const [active, setActive] = useState<number | null>(null);
  if (!xs.length || !ys.length) return <div ref={ref} />;
  // A rate keeps its whole scale (0–100%), so a small change is not blown up into a cliff.
  const ticks = niceTicks(zeroBased ? 0 : Math.min(...ys), yMaxFixed ?? Math.max(...ys));
  const yMin = ticks[0], yMax = ticks[ticks.length - 1];
  const xMin = xs[0], xMax = xs[xs.length - 1] === xs[0] ? xs[0] + 1 : xs[xs.length - 1];
  const w = Math.max(width, 240), plotW = w - PAD.l - PAD.r, plotH = height - PAD.t - PAD.b;
  const sx = (x: number) => PAD.l + ((x - xMin) / (xMax - xMin)) * plotW;
  const sy = (y: number) => PAD.t + plotH - ((y - yMin) / (yMax - yMin)) * plotH;
  const path = (pts: { x: number; y: number | null }[]) => {
    let d = "", pen = false;
    for (const p of [...pts].sort((a, b) => a.x - b.x)) {
      if (p.y == null) { pen = false; continue; }
      d += (pen ? "L" : "M") + sx(p.x).toFixed(1) + "," + sy(p.y).toFixed(1);
      pen = true;
    }
    return d;
  };
  const narrow = w < 420;
  const xTicks = (narrow ? [xs[0], xs[xs.length - 1]] : xs.filter((_, i) => i % Math.ceil(xs.length / 6) === 0 || i === xs.length - 1))
    .filter((x, i, arr) => i === arr.length - 1 || sx(arr[arr.length - 1]) - sx(x) >= 56); // labels never run together
  const at = active == null ? null : xs[active];
  const valueAt = (s: Series, x: number) => s.points.find((p) => p.x === x)?.y;
  const move = (clientX: number, rect: DOMRect) => {
    const x = xMin + ((clientX - rect.left - PAD.l) / plotW) * (xMax - xMin);
    let best = 0;
    xs.forEach((v, i) => { if (Math.abs(v - x) < Math.abs(xs[best] - x)) best = i; });
    setActive(best);
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); setActive((a) => Math.max(0, Math.min(xs.length - 1, (a ?? (e.key === "ArrowRight" ? -1 : xs.length)) + (e.key === "ArrowRight" ? 1 : -1)))); }
    if (e.key === "Escape") setActive(null);
  };
  const lastPoint = (s: Series) => [...s.points].filter((p) => p.y != null).sort((a, b) => b.x - a.x)[0];
  return <div ref={ref} className="chart-frame">
    {width > 0 && <svg width={w} height={height} role="img" aria-label={label} tabIndex={0} onKeyDown={key} onBlur={() => setActive(null)}
      onPointerMove={(e) => move(e.clientX, e.currentTarget.getBoundingClientRect())} onPointerLeave={() => setActive(null)}>
      {ticks.map((t) => <g key={t}><line x1={PAD.l} x2={w - PAD.r} y1={sy(t)} y2={sy(t)} className="chart-grid" /><text x={PAD.l - 8} y={sy(t)} className="chart-tick" textAnchor="end" dominantBaseline="middle">{yFormat(t)}</text></g>)}
      {xTicks.map((x) => <text key={x} x={sx(x)} y={height - 6} className="chart-tick" textAnchor={x === xs[0] ? "start" : x === xs[xs.length - 1] ? "end" : "middle"}>{xLabel(x)}</text>)}
      {series.map((s) => <path key={s.key} d={path(s.points)} fill="none" stroke={color(s.color)} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dashed ? "5 4" : undefined} />)}
      {series.filter((s) => !s.dashed).map((s) => { const p = lastPoint(s); return p && <g key={s.key + "end"}>
        <circle cx={sx(p.x)} cy={sy(p.y!)} r="4" fill={color(s.color)} className="chart-ring" />
        {!narrow && series.filter((x) => !x.dashed).length === 1 && <text x={sx(p.x) - 8} y={sy(p.y!) - 10} className="chart-value" textAnchor="end">{yFormat(p.y!)}</text>}
      </g>; })}
      {markers.map((m) => <g key={m.text}><circle cx={sx(m.x)} cy={sy(m.y)} r="5" fill="var(--ds-surface)" stroke={color(m.color)} strokeWidth="2" />
        <text x={sx(m.x) < PAD.l + 70 ? sx(m.x) - 4 : Math.min(sx(m.x), w - PAD.r - 4)} y={sy(m.y) - 12} className="chart-value" textAnchor={sx(m.x) < PAD.l + 70 ? "start" : sx(m.x) > w - 120 ? "end" : "middle"}>{m.text}</text></g>)}
      {at != null && <line x1={sx(at)} x2={sx(at)} y1={PAD.t} y2={PAD.t + plotH} className="chart-crosshair" />}
    </svg>}
    {at != null && <div className="chart-tooltip" style={{ left: Math.min(Math.max(sx(at) + 10, 8), w - 190) }} role="status">
      <strong>{xLabel(at)}</strong>
      {series.map((s) => { const v = valueAt(s, at); return v === undefined ? null : <span key={s.key}><svg width="14" height="6" aria-hidden="true"><line x1="1" y1="3" x2="13" y2="3" stroke={color(s.color)} strokeWidth="2" strokeDasharray={s.dashed ? "3 2" : undefined} /></svg><b>{v == null ? "Not recorded" : yFormat(v)}</b> {s.name}</span>; })}
    </div>}
  </div>;
}

/** Column chart: one or two series side by side per category, 2px apart, on one baseline. Null draws nothing. */
export function ColumnChart({ categories, series, yFormat, height = 220, label }: {
  categories: string[]; series: { key: string; name: string; color?: ChartColor; values: (number | null)[] }[]; yFormat: (y: number) => string; height?: number; label: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const all = series.flatMap((s) => s.values.filter((v): v is number => v != null));
  if (!categories.length) return <div ref={ref} />;
  const ticks = niceTicks(0, Math.max(1, ...all));
  const yMax = ticks[ticks.length - 1];
  const w = Math.max(width, 240), plotW = w - PAD.l - PAD.r, plotH = height - PAD.t - PAD.b;
  const band = plotW / categories.length;
  const barW = Math.max(4, Math.min(24, (band * 0.7 - (series.length - 1) * 2) / series.length));
  const group = barW * series.length + (series.length - 1) * 2;
  const sy = (y: number) => PAD.t + plotH - (y / yMax) * plotH;
  const narrow = w < 420;
  const every = Math.ceil(categories.length / (narrow ? 3 : 6));
  const bar = (x: number, y: number) => { // 4px rounded top, square at the baseline
    const top = sy(y), base = sy(0), r = Math.min(4, (base - top) / 2, barW / 2);
    return `M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + barW - r}Q${x + barW},${top} ${x + barW},${top + r}V${base}Z`;
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); setActive((a) => Math.max(0, Math.min(categories.length - 1, (a ?? (e.key === "ArrowRight" ? -1 : categories.length)) + (e.key === "ArrowRight" ? 1 : -1)))); }
    if (e.key === "Escape") setActive(null);
  };
  const last = categories.length - 1;
  return <div ref={ref} className="chart-frame">
    {width > 0 && <svg width={w} height={height} role="img" aria-label={label} tabIndex={0} onKeyDown={key} onBlur={() => setActive(null)} onPointerLeave={() => setActive(null)}>
      {ticks.map((t) => <g key={t}><line x1={PAD.l} x2={w - PAD.r} y1={sy(t)} y2={sy(t)} className="chart-grid" /><text x={PAD.l - 8} y={sy(t)} className="chart-tick" textAnchor="end" dominantBaseline="middle">{yFormat(t)}</text></g>)}
      {categories.map((c, i) => { const x0 = PAD.l + i * band + (band - group) / 2; return <g key={c} className={active === i ? "chart-col is-active" : "chart-col"} onPointerEnter={() => setActive(i)}>
        <rect x={PAD.l + i * band} y={PAD.t} width={band} height={plotH} fill="transparent" />
        {series.map((s, k) => { const v = s.values[i]; return v != null && v > 0 ? <path key={s.key} d={bar(x0 + k * (barW + 2), v)} fill={color(s.color)} /> : null; })}
        {(i % every === 0 || i === last) && <text x={PAD.l + i * band + band / 2} y={height - 6} className="chart-tick" textAnchor="middle">{c}</text>}
      </g>; })}
      {series.length === 1 && series[0].values[last] != null && !narrow && <text x={PAD.l + last * band + band / 2} y={sy(series[0].values[last]!) - 6} className="chart-value" textAnchor="middle">{yFormat(series[0].values[last]!)}</text>}
    </svg>}
    {active != null && <div className="chart-tooltip" style={{ left: Math.min(Math.max(PAD.l + active * band + band / 2 + 10, 8), w - 190) }} role="status">
      <strong>{categories[active]}</strong>
      {series.map((s) => <span key={s.key}><span className="chart-swatch" style={{ background: color(s.color) }} aria-hidden="true" /><b>{s.values[active] == null ? "Not recorded" : yFormat(s.values[active]!)}</b> {s.name}</span>)}
    </div>}
  </div>;
}

/**
 * A small trend line under a key figure: the last weeks, recorded data only, gaps where a week was not recorded. No axes;
 * the line stretches to its box (its own low to high, so the shape shows), with the latest week as a dot. Screen readers
 * hear the first and latest recorded weeks and the change. Fewer than two recorded weeks draw nothing (not a trend).
 */
export function Sparkline({ points, summary, color: c = 1 }: { points: { value: number | null }[]; summary: string | null; color?: ChartColor }) {
  const values = points.map((p) => p.value).filter((v): v is number => v != null);
  if (!summary || values.length < 2) return null;
  const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1;
  const W = 100, H = 24, n = points.length;
  const x = (i: number) => (n === 1 ? W : (i / (n - 1)) * W);
  const y = (v: number) => (hi === lo ? H / 2 : H - 2 - ((v - lo) / span) * (H - 4));
  let d = "", pen = false, last: [number, number] | null = null;
  points.forEach((p, i) => {
    if (p.value == null) { pen = false; return; }
    d += (pen ? "L" : "M") + x(i).toFixed(2) + "," + y(p.value).toFixed(2);
    pen = true; last = [x(i), y(p.value)];
  });
  const end = last as [number, number] | null;
  return <svg className="sparkline" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={summary}>
    <path d={d} fill="none" stroke={color(c)} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    {end && <path d={`M${end[0].toFixed(2)},${end[1].toFixed(2)}h0`} stroke={color(c)} strokeWidth="5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
  </svg>;
}
