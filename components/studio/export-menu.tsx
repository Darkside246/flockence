"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/studio/icons";
import { useStudio } from "@/components/studio/studio-shell";
import { fetchAnswer } from "@/components/studio/use-studio-query";
import type { Query } from "@/lib/studio-rules.mjs";

export type ExportItem = { id: string; title: string; query: Query };

function save(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** The report page address for a set of items (a widget, a topic, the overview or a saved dashboard). */
export function reportHref(source: string, items?: ExportItem[], title?: string) {
  const params = new URLSearchParams({ source, ...(title ? { title } : {}) });
  if (source === "items" && items) params.set("items", btoa(unescape(encodeURIComponent(JSON.stringify(items.map((i) => ({ t: i.title, q: i.query })))))));
  return `/studio/report?${params}`;
}

/**
 * Export menu: Excel workbook, tidy CSV, table CSV (one item), JSON, and the printable report (save as PDF from there).
 * Every format holds published figures only, with status codes for hidden ones, the definitions, rules and citation.
 */
export function ExportMenu({ items, title, source, label = "Export", compact = false }: { items: ExportItem[]; title: string; source: string; label?: string; compact?: boolean }) {
  const { meta, scope, demo } = useStudio();
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(""), [error, setError] = useState("");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", key); };
  }, [open]);

  async function run(format: "xlsx" | "csv" | "csv-wide" | "json") {
    setBusy(format); setError("");
    try {
      const [answers, lib] = await Promise.all([Promise.all(items.map((i) => fetchAnswer(i.query, scope))), import("@/lib/studio-export.mjs")]);
      const parts = items.map((i, k) => ({ id: i.id, title: i.title, result: answers[k].current, comparison: answers[k].comparison }));
      const scopeLabel = meta.scopes.find((s) => s.id === scope)?.name ?? scope;
      const context = { title, scope, scopeLabel, demo, generatedAt: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"), generatedBy: meta.user.name, rules: answers[0]?.current.rules, methodologyVersion: meta.methodologyVersion };
      const period = items.length === 1 ? items[0].query.period : null;
      if (format === "xlsx") save(lib.exportFileName(title, period, "xlsx", demo), lib.toXlsx(parts, context) as BlobPart, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      if (format === "csv") save(lib.exportFileName(title, period, "csv", demo), lib.tidyCsv(parts.flatMap((p) => lib.tidyRows(p.result, p.comparison, { table: p.title, scope, demo }))), "text/csv;charset=utf-8");
      if (format === "csv-wide") save(lib.exportFileName(title + " table", period, "csv", demo), lib.wideCsv(parts[0].result), "text/csv;charset=utf-8");
      if (format === "json") save(lib.exportFileName(title, period, "json", demo), lib.toJson(parts, context), "application/json");
      setOpen(false);
    } catch (e) { setError(e instanceof Error ? e.message : "The export could not be made."); } finally { setBusy(""); }
  }

  const item = (format: "xlsx" | "csv" | "csv-wide" | "json", name: string, note: string) => <li role="none"><button type="button" role="menuitem" disabled={Boolean(busy)} onClick={() => void run(format)}><strong>{busy === format ? "Preparing…" : name}</strong><small>{note}</small></button></li>;
  return <div className="st-export" ref={box}>
    {compact
      ? <button type="button" className="st-icon-btn" aria-haspopup="menu" aria-expanded={open} title="Export" aria-label={`Export ${title}`} onClick={() => setOpen((v) => !v)}><Icon name="download" /></button>
      : <button type="button" className="st-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}><Icon name="download" />{label}</button>}
    {open && <div className="st-export-menu">
      <ul role="menu" aria-label={`Export ${title}`}>
        {item("xlsx", "Excel workbook (.xlsx)", "Read me, tidy data, formatted tables, definitions, code lists")}
        {item("csv", "CSV: tidy data", "One row per figure, with codes, labels and status (SDMX style)")}
        {items.length === 1 && item("csv-wide", "CSV: table", "Periods down, groups across, as on screen")}
        {item("json", "JSON", "The same figures with full metadata, for systems")}
        <li role="none"><a role="menuitem" href={reportHref(source, items, title)} target="_blank" rel="noopener"><strong>Printable report / PDF</strong><small>A4 briefing with charts, tables and method; print or save as PDF</small></a></li>
      </ul>
      {error && <p className="st-export-error" role="alert">{error}</p>}
      <p className="st-export-note">{demo ? "Demo data: every file is marked as invented." : "Published figures only. Hidden figures carry their status code, never a value."}</p>
    </div>}
  </div>;
}
