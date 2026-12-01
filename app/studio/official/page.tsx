"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/studio/icons";
import { useStudio } from "@/components/studio/studio-shell";
import { officialResult, templateCsv } from "@/lib/official-stats-rules.mjs";
import { toCsv } from "@/lib/studio-export.mjs";

const TimeChart = dynamic(() => import("@/components/studio/charts").then((m) => m.TimeChart), { ssr: false, loading: () => <div className="st-skeleton" style={{ height: 320 }} /> });
const DataTable = dynamic(() => import("@/components/studio/charts").then((m) => m.DataTable), { ssr: false, loading: () => <div className="st-skeleton" style={{ height: 240 }} /> });

type Series = { source: string; dataset: string; seriesCode: string; seriesLabel: string; measure: string; unit: string; figures: number; from: string | null; to: string | null };
type Import = { id: string; source: string; dataset: string; title: string; licence: string; sourceUrl: string | null; fileName: string | null; rowCount: number; importedBy: string; importedAt: string };
type SeriesData = { observations: Array<{ timePeriod: string; periodStart: string; periodEnd: string; freq: string; value: number | null; obsStatus: string; partnerArea: string | null; note: string | null }>; seriesLabel: string; unit: string; source: string; provenance: Array<{ title: string; licence: string; sourceUrl: string | null; importedAt: string }> };

function save(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Official statistics: published figures (Statistical Service, FAOSTAT, WITS...) imported by a steward, shown with their
 * source and licence. Labelled OFFICIAL and kept apart from participants' figures.
 */
export default function OfficialPage() {
  const { meta } = useStudio();
  const steward = meta.access.kind === "STEWARD";
  const [data, setData] = useState<{ imports: Import[]; series: Series[] } | null>(null);
  const [error, setError] = useState("");
  const [pick, setPick] = useState("");
  const [byPartner, setByPartner] = useState(false);
  const load = useCallback(() => fetch("/api/studio/official", { cache: "no-store" }).then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "Could not load."); setData(d); }).catch((e) => setError(e.message)), []);
  useEffect(() => { void load(); }, [load]);
  const series = data?.series ?? [];
  const chosen = series.find((s) => `${s.dataset}|${s.seriesCode}|${s.measure}` === pick) ?? series[0] ?? null;

  return <>
    <header className="st-page-head">
      <div><h1>Official Statistics</h1><p>Published national figures, such as Statistical Service imports or FAO livestock figures, imported with their source and licence. They are official statistics, kept apart from participating farms&apos; figures.</p></div>
      <div className="st-page-actions">{steward && <button type="button" className="st-btn" onClick={() => save("flockence-official-statistics-template.csv", templateCsv())}><Icon name="download" />Import template</button>}</div>
    </header>
    {error && <div className="st-alert is-error st-banner" role="alert"><Icon name="warning" /><span>{error}</span></div>}
    {!data && !error && <div className="st-skeleton" style={{ height: 320, borderRadius: 16 }} />}
    {data && series.length === 0 && <section className="st-card" style={{ marginBottom: 20 }}><div className="st-empty"><strong>No official statistics yet</strong><span>{steward ? "Download the template, copy the published figures into it, and import it below." : "A Flockence data steward hasn't imported any yet."}</span></div></section>}
    {data && chosen && <>
      <section className="st-card" style={{ marginBottom: 20 }}>
        <div className="st-card-head"><div className="st-card-title"><h2>Choose a series</h2><p>{series.length} series from {new Set(series.map((s) => s.source)).size} source(s)</p></div></div>
        <div className="st-card-body st-query">
          <div className="st-query-row" style={{ gridTemplateColumns: "minmax(0, 3fr) minmax(0, 1fr)" }}>
            <label className="st-field"><span>Series</span><select className="st-select" value={`${chosen.dataset}|${chosen.seriesCode}|${chosen.measure}`} onChange={(e) => setPick(e.target.value)}>
              {series.map((s) => <option key={`${s.dataset}|${s.seriesCode}|${s.measure}`} value={`${s.dataset}|${s.seriesCode}|${s.measure}`}>{s.source} · {s.seriesLabel} · {s.measure.replace(/_/g, " ").toLowerCase()} ({s.unit})</option>)}
            </select></label>
            <label className="st-field"><span>Breakdown</span><select className="st-select" value={byPartner ? "partner" : ""} onChange={(e) => setByPartner(e.target.value === "partner")}><option value="">Total</option><option value="partner">By trade partner</option></select></label>
          </div>
        </div>
      </section>
      <OfficialSeriesCard s={chosen} byPartner={byPartner} />
    </>}
    {data && <ImportsCard imports={data.imports} steward={steward} onChanged={load} />}
  </>;
}

function OfficialSeriesCard({ s, byPartner }: { s: Series; byPartner: boolean }) {
  const [d, setD] = useState<SeriesData | null>(null), [err, setErr] = useState(""), [table, setTable] = useState(false);
  useEffect(() => {
    setD(null); setErr("");
    fetch(`/api/studio/official/series?${new URLSearchParams({ dataset: s.dataset, series: s.seriesCode, measure: s.measure })}`, { cache: "no-store" })
      .then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "Could not load."); setD(j); }).catch((e) => setErr(e.message));
  }, [s.dataset, s.seriesCode, s.measure]);
  const result = useMemo(() => d && d.observations.length ? officialResult(d.observations, { seriesLabel: d.seriesLabel, measure: s.measure, unit: d.unit, source: d.source, groupByPartner: byPartner }) : null, [d, s.measure, byPartner]);
  function exportCsv() {
    if (!d) return;
    const licence = d.provenance.map((p) => p.licence).join(" | ");
    const head = ["SOURCE", "DATASET", "SERIES_CODE", "SERIES_LABEL", "MEASURE", "UNIT", "FREQ", "TIME_PERIOD", "PERIOD_START", "PERIOD_END", "REF_AREA", "PARTNER_AREA", "OBS_VALUE", "OBS_STATUS", "NOTE", "LABEL", "LICENCE"];
    save(`flockence-official-${s.dataset.toLowerCase()}-${s.seriesCode.toLowerCase()}-${s.measure.toLowerCase()}.csv`, toCsv(head, d.observations.map((o) => [s.source, s.dataset, s.seriesCode, d.seriesLabel, s.measure, d.unit, o.freq, o.timePeriod, o.periodStart, o.periodEnd, "BB", o.partnerArea ?? "", o.value, o.obsStatus, o.note ?? "", "OFFICIAL", licence])));
  }
  return <section className="st-card" style={{ marginBottom: 20 }}>
    <div className="st-card-head">
      <div className="st-card-title"><h2>{s.seriesLabel}</h2><p>{s.measure.replace(/_/g, " ").toLowerCase()} · {s.unit} · {s.from} to {s.to} · official statistics</p></div>
      <div className="st-card-tools">
        <span className="st-badge">OFFICIAL</span>
        <button type="button" className="st-icon-btn" aria-pressed={table} title="Show as a table" aria-label="Show as a table" onClick={() => setTable((v) => !v)}><Icon name="table" /></button>
        <button type="button" className="st-icon-btn" title="Download (CSV)" aria-label="Download the series as CSV" disabled={!d} onClick={exportCsv}><Icon name="download" /></button>
      </div>
    </div>
    <div className="st-card-body">
      {err ? <div className="st-alert is-error" role="alert"><Icon name="warning" /><span>{err}</span></div>
        : !result ? <div className="st-skeleton" style={{ height: 320 }} />
        : table ? <DataTable result={result} /> : <TimeChart result={result} type={byPartner ? "stacked" : "bar"} height={320} />}
    </div>
    <div className="st-card-foot" style={{ display: "grid", gap: 4, justifyContent: "stretch" }}>
      {d?.provenance.map((p) => <span key={p.title + p.importedAt}><Icon name="sources" />{p.licence}{p.sourceUrl && <> · <a href={p.sourceUrl} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline" }}>source</a></>}</span>)}
    </div>
  </section>;
}

function ImportsCard({ imports, steward, onChanged }: { imports: Import[]; steward: boolean; onChanged: () => void }) {
  const [form, setForm] = useState({ source: "BSS", dataset: "", title: "", licence: "", sourceUrl: "", notes: "" });
  const [file, setFile] = useState<File | null>(null), [busy, setBusy] = useState(false), [msg, setMsg] = useState(""), [problems, setProblems] = useState<Array<{ line: number; message: string }>>([]);
  const [confirmId, setConfirmId] = useState("");
  // A Statistical Service workbook (.xlsx) is read here in the browser and turned into the template's CSV, so the
  // server only ever receives checked text, never the Excel file itself.
  const [converted, setConverted] = useState<{ csv: string; period: string; rows: number; notes: string[] } | null>(null);
  async function choose(f: File | null) {
    setFile(f); setConverted(null); setMsg(""); setProblems([]);
    if (!f || !/\.xlsx$/i.test(f.name)) return;
    setBusy(true);
    try {
      const [{ readWorkbook, browserInflateRaw }, bss] = await Promise.all([import("@/lib/xlsx-reader.mjs"), import("@/lib/bss-trade.mjs")]);
      const book = await readWorkbook(new Uint8Array(await f.arrayBuffer()), browserInflateRaw);
      const r = await bss.bssMonthlyTrade(book);
      if (!r.rows) { setMsg(r.error ?? "No figures were found."); return; }
      setConverted({ csv: bss.toOfficialCsv(r.rows), period: r.period, rows: r.rows.length, notes: r.notes });
      const month = new Date(r.period + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
      setForm((x) => ({ ...x, source: bss.BSS_SOURCE.source, dataset: bss.BSS_SOURCE.dataset, title: `${bss.BSS_SOURCE.title}, ${month}`, sourceUrl: bss.BSS_SOURCE.sourceUrl }));
    } catch (err) { setMsg(err instanceof Error ? err.message : "The workbook could not be read."); } finally { setBusy(false); }
  }
  async function upload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) { setMsg("Choose a CSV file or a Statistical Service workbook."); return; }
    if (/\.xlsx$/i.test(file.name) && !converted) { setMsg("That workbook could not be read as a Statistical Service trade file."); return; }
    setBusy(true); setMsg(""); setProblems([]);
    try {
      const csv = converted ? converted.csv : await file.text();
      const r = await fetch("/api/studio/official", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ meta: form, csv, fileName: file.name }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setMsg(d.error || "The import failed."); setProblems(d.problems ?? []); return; }
      setMsg(`Imported ${d.import.rows.toLocaleString("en-GB")} figures (${d.summary.series} series, ${d.summary.from} to ${d.summary.to}).`);
      setFile(null); setConverted(null); onChanged();
    } finally { setBusy(false); }
  }
  async function remove(id: string) {
    if (confirmId !== id) { setConfirmId(id); return; }
    await fetch(`/api/studio/official?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    setConfirmId(""); onChanged();
  }
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  return <div className="st-grid">
    <section className={`st-card ${steward ? "st-span-6" : "st-span-12"}`}>
      <div className="st-card-head"><div className="st-card-title"><h2>Imports</h2><p>{imports.length} import(s), newest first</p></div></div>
      <div className="st-card-body">{imports.length === 0 ? <p style={{ color: "var(--st-muted)" }}>Nothing imported yet.</p> :
        <div className="st-table-wrap"><table className="st-table"><thead><tr><th scope="col">Import</th><th scope="col" className="num">Figures</th><th scope="col">Imported</th>{steward && <th scope="col"><span className="st-sr">Remove</span></th>}</tr></thead>
          <tbody>{imports.map((i) => <tr key={i.id}><td style={{ whiteSpace: "normal" }}><strong style={{ fontWeight: 600 }}>{i.title}</strong><div style={{ color: "var(--st-muted)", fontSize: 12 }}><span className="st-mono">{i.source} · {i.dataset}</span> · {i.licence}</div></td><td className="num">{i.rowCount.toLocaleString("en-GB")}</td><td>{new Date(i.importedAt).toLocaleDateString()}<div style={{ color: "var(--st-muted)", fontSize: 12 }}>{i.importedBy}</div></td>
            {steward && <td><button type="button" className="st-btn st-btn-sm st-btn-danger" onClick={() => void remove(i.id)} onBlur={() => setConfirmId("")}>{confirmId === i.id ? "Confirm remove" : "Remove"}</button></td>}</tr>)}</tbody></table></div>}</div>
    </section>
    {steward && <section className="st-card st-span-6">
      <div className="st-card-head"><div className="st-card-title"><h2>Import official figures</h2><p>A CSV in the template&apos;s format, or a Statistical Service monthly trade workbook (.xlsx). All rows or none.</p></div></div>
      <form className="st-card-body st-query" onSubmit={upload}>
        <div className="st-query-row" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
          <label className="st-field"><span>Source code</span><input className="st-input" value={form.source} onChange={set("source")} placeholder="BSS, FAOSTAT, WITS" required /></label>
          <label className="st-field"><span>Dataset code</span><input className="st-input" value={form.dataset} onChange={set("dataset")} placeholder="BSS_TRADE_IMPORTS" required /></label>
        </div>
        <label className="st-field"><span>Title</span><input className="st-input" value={form.title} onChange={set("title")} placeholder="Imports of poultry and feed, 2014–2021" required /></label>
        <label className="st-field"><span>Licence or attribution notice (shown with every figure)</span><textarea className="st-input" style={{ height: 74 }} value={form.licence} onChange={set("licence")} placeholder="Contains information licensed under the Barbados Statistical Service's Open Licence Agreement." required /></label>
        <label className="st-field"><span>Source link (optional)</span><input className="st-input" type="url" value={form.sourceUrl} onChange={set("sourceUrl")} placeholder="https://stats.gov.bb/…" /></label>
        <label className="st-field"><span>CSV file, or BSS monthly trade workbook (.xlsx)</span><input className="st-input" type="file" accept=".csv,text/csv,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e) => void choose(e.target.files?.[0] ?? null)} style={{ paddingTop: 8, height: "auto", minHeight: 38 }} required /></label>
        {converted && <div className="st-alert" role="status"><Icon name="info" /><span>Statistical Service workbook for <strong>{converted.period}</strong>: {converted.rows} figures ready (trade by SITC section, by partner and group, and main imports by SITC group, including maize 044, animal feed 081 and soya 222). Figures are marked provisional, as the Service does. Paste the Service&apos;s terms of use as the licence, then Import.{converted.notes.length > 0 && <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{converted.notes.map((n) => <li key={n}>{n}</li>)}</ul>}</span></div>}
        {msg && <div className={`st-alert ${problems.length ? "is-error" : ""}`} role="status"><Icon name={problems.length ? "warning" : "info"} /><span>{msg}{problems.length > 0 && <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{problems.map((p) => <li key={p.line + p.message}>Line {p.line}: {p.message}</li>)}</ul>}</span></div>}
        <div style={{ display: "flex", justifyContent: "flex-end" }}><button type="submit" className="st-btn st-btn-primary" disabled={busy}><Icon name="publishing" />{busy ? "Checking and importing…" : "Import"}</button></div>
      </form>
    </section>}
  </div>;
}
