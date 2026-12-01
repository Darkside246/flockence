"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/studio/icons";
import { useStudio } from "@/components/studio/studio-shell";
import { ExportMenu, type ExportItem } from "@/components/studio/export-menu";
import { fetchAnswer, type QueryAnswer } from "@/components/studio/use-studio-query";
import { BarHChart, DataTable, DonutChart, HeatmapChart, ParishMap, TimeChart, summarise } from "@/components/studio/charts";
import { chartsFor, checkQuery, formatValue, REASON_TEXT, type Query } from "@/lib/studio-rules.mjs";

export default function ReportPage() {
  return <Suspense fallback={<div className="st-skeleton" style={{ height: 480 }} />}><Report /></Suspense>;
}

/** Items from the address: base64 JSON of [{ t: title, q: query }], each query checked again here. */
function readItems(raw: string | null): ExportItem[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(decodeURIComponent(escape(atob(raw))));
    if (!Array.isArray(list)) return [];
    return list.slice(0, 24).flatMap((x, i) => { const c = checkQuery(x?.q); return c.query ? [{ id: `r${i}`, title: String(x.t ?? "Figure").slice(0, 100), query: c.query }] : []; });
  } catch { return []; }
}

/**
 * A printable A4 report of any set of Studio figures: a cover with scope and contents, one section per figure with
 * its chart, full table and definition, and a methodology page. "Save as PDF" uses the browser's print to PDF.
 */
function Report() {
  const { meta, scope, demo } = useStudio();
  const params = useSearchParams();
  const items = useMemo(() => readItems(params.get("items")), [params]);
  const title = (params.get("title") ?? "AgriData report").slice(0, 120);
  const [answers, setAnswers] = useState<Array<QueryAnswer | null> | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    Promise.all(items.map((i) => fetchAnswer(i.query, scope).catch(() => null))).then((a) => { if (live) setAnswers(a); }).catch((e) => live && setError(String(e)));
    return () => { live = false; };
  }, [items, scope]);
  const generated = useMemo(() => new Date(), []);
  const scopeLabel = meta.scopes.find((s) => s.id === scope)?.name ?? scope;
  const periods = [...new Set(items.map((i) => `${i.query.period.from} to ${i.query.period.to}`))];
  const rules = answers?.find(Boolean)?.current.rules ?? meta.rules;

  if (!items.length) return <div className="st-card"><div className="st-empty"><strong>Nothing to report</strong><span>Open a report from an Export menu.</span><Link className="st-btn" href="/studio">Back to the overview</Link></div></div>;
  return <article className="st-report">
    <div className="st-report-bar">
      <Link className="st-btn st-btn-ghost" href="/studio"><Icon name="left" />Studio</Link>
      <span style={{ color: "var(--st-muted)", fontSize: 12 }}>A4 report · {items.length} figure{items.length === 1 ? "" : "s"}</span>
      <span style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
        <ExportMenu items={items} title={title} source="items" label="Download data" />
        <button type="button" className="st-btn st-btn-primary" onClick={() => window.print()} disabled={!answers}><Icon name="print" />Print or save as PDF</button>
      </span>
    </div>

    <section className="st-report-page st-report-cover">
      <p className="st-report-kicker">Flockence AgriData Intelligence Studio</p>
      <h1>{title}</h1>
      {demo && <p className="st-report-demo">DEMO DATA: every figure in this report is invented for demonstration and is not a real statistic.</p>}
      <dl className="st-report-facts">
        <dt>What the figures are</dt><dd>Totals of participating farms&apos; own recorded data. Not national statistics.</dd>
        <dt>Data scope</dt><dd>{scopeLabel}</dd>
        <dt>Reporting period{periods.length > 1 ? "s" : ""}</dt><dd>{periods.join("; ")}</dd>
        <dt>Prepared</dt><dd>{generated.toISOString().slice(0, 16).replace("T", " ")} UTC by {meta.user.name}</dd>
        <dt>Methodology</dt><dd>Version {meta.methodologyVersion}</dd>
      </dl>
      <h2>Contents</h2>
      <ol className="st-report-toc">{items.map((i, k) => <li key={i.id}><a href={`#sec-${k}`}>{i.title}</a></li>)}<li><a href="#method">Method, disclosure and status codes</a></li></ol>
    </section>

    {error && <div className="st-alert is-error" role="alert"><Icon name="warning" /><span>{error}</span></div>}
    {items.map((item, k) => <ReportSection key={item.id} n={k} item={item} answer={answers ? answers[k] : undefined} />)}

    <section className="st-report-page" id="method">
      <h2>Method, disclosure and status codes</h2>
      <h3>Disclosure rules</h3>
      <p>A figure is published only when at least {rules.minFarms} farms contributed, no single farm makes up more than {Math.round(rules.dominanceShare * 100)}% of it, and the period ended at least {rules.publicationDelayDays} days ago. When a total is shown, another part may also be hidden so that a hidden figure can&apos;t be worked out by subtraction. Hidden figures are shown as hatched marks and never as zero.</p>
      <h3>Status codes in tables and downloads</h3>
      <table className="st-table st-report-table"><thead><tr><th scope="col">Code</th><th scope="col">Meaning</th></tr></thead><tbody>
        <tr><td>A / F</td><td>Normal value, free for publication (SDMX OBS_STATUS A, CONF_STATUS F)</td></tr>
        <tr><td>c</td><td>Confidential: too few farms, or one farm dominates (CONF_STATUS C)</td></tr>
        <tr><td>d</td><td>Hidden to protect another figure (secondary confidentiality, CONF_STATUS D)</td></tr>
        <tr><td>n</td><td>Not yet publishable: within the publication delay (CONF_STATUS N)</td></tr>
        <tr><td>..</td><td>Not available: no participating farm recorded it (OBS_STATUS M)</td></tr>
      </tbody></table>
      <h3>Measures</h3>
      <dl className="st-report-facts">{[...new Map(items.map((i) => [i.query.measure, meta.measures.find((m) => m.id === i.query.measure)])).values()].filter(Boolean).map((m) => <div key={m!.id} style={{ display: "contents" }}><dt>{m!.name} ({m!.unit})</dt><dd>{m!.definition} {m!.caveat}</dd></div>)}</dl>
      <h3>Citation and terms</h3>
      <p>Flockence AgriData Intelligence Studio, &ldquo;{title}&rdquo;, participants&apos; figures, {scopeLabel}, retrieved {generated.toISOString().slice(0, 10)}. Figures may be reused with this citation and must not be presented as official or national statistics.</p>
    </section>
  </article>;
}

function ReportSection({ n, item, answer }: { n: number; item: ExportItem; answer: QueryAnswer | null | undefined }) {
  const m = useStudio().meta.measures.find((x) => x.id === item.query.measure);
  const r = answer?.current;
  const chart = r ? chartsFor(item.query, r.series.length)[0] : null;
  return <section className="st-report-page st-report-section" id={`sec-${n}`}>
    <header><p className="st-report-kicker">Figure {n + 1}</p><h2>{item.title}</h2>
      <p className="st-report-sub">{m?.name} · {m?.unit} · {item.query.period.from} to {item.query.period.to}{item.query.groupBy ? ` · by ${item.query.groupBy === "parish" ? "parish" : "production type"}` : ""}{Object.entries(item.query.filters).map(([k, v]) => ` · ${k}: ${(v ?? []).join(", ")}`).join("")}</p></header>
    {answer === undefined ? <div className="st-skeleton" style={{ height: 260 }} aria-busy="true" /> : !r ? <p className="st-alert is-error">This figure could not be loaded.</p> : <>
      <p className="st-report-summary">{summarise(r)}</p>
      <div className="st-report-chart">
        {chart === "kpi" ? <p className="st-report-kpi">{r.series[0]?.points[0]?.published ? `${formatValue(r.series[0].points[0].value, r.measure.format)} ${r.measure.unit}` : REASON_TEXT[r.series[0]?.points[0]?.reason ?? "NO_DATA"]}{answer.comparison?.series[0]?.points[0]?.published ? ` (period before: ${formatValue(answer.comparison.series[0].points[0].value, r.measure.format)})` : ""}</p>
          : chart === "map" ? <ParishMap result={r} />
          : chart === "barh" ? <BarHChart result={r} />
          : chart === "donut" ? <DonutChart result={r} />
          : chart === "heatmap" ? <HeatmapChart result={r} />
          : chart && chart !== "table" ? <TimeChart result={r} comparison={answer.comparison} type={chart as "line" | "area" | "bar" | "stacked"} height={240} /> : null}
      </div>
      <DataTable result={r} comparison={answer.comparison} />
      <p className="st-report-note">{r.coverage.farms} farm(s) in scope · {r.coverage.published} figure(s) published · {r.coverage.suppressed} hidden by the disclosure rules · {r.label === "PARTICIPANTS" ? "participants only" : ""} · methodology v{r.methodologyVersion}{answer.demo ? " · DEMO DATA" : ""}</p>
    </>}
  </section>;
}
