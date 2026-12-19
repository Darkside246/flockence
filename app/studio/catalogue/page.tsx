"use client";

import { useState } from "react";
import { topicFor } from "../topics";
import Link from "next/link";
import { useStudio } from "@/components/studio/studio-shell";

/** The data catalogue: every dataset with its grain, source and limits, and the approved measures built from them. */
export default function CataloguePage() {
  const { meta } = useStudio();
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const matches = (...parts: string[]) => parts.join(" ").toLowerCase().includes(term);
  const categoriesFor = (id: string) => Array.from(new Set([
    topicFor(id), ...meta.measures.filter(m => m.source === id).map(m => topicFor(m.consent)),
  ]));
  const categories = Array.from(new Set([...meta.catalogue.map(d => topicFor(d.id)), ...meta.measures.map(m => topicFor(m.consent))])).sort();
  const measures = meta.measures.filter(m => (!category || category === topicFor(m.consent)) &&
    matches(topicFor(m.consent), m.id, m.name, m.definition, m.unit, m.source, m.consent));
  const datasets = meta.catalogue.filter(d => {
    const labels = categoriesFor(d.id);
    return (!category || labels.includes(category)) &&
      (matches(...labels, d.id, d.name, d.grain, d.source, d.unit, d.frequency) || measures.some(m => m.source === d.id));
  });
  return <>
    <header className="st-page-head">
      <div><h1>Data Catalogue</h1><p>Choose a topic or search by name, source or unit. Open an approved measure to explore its figures.</p>
        <div className="st-page-meta"><span>{meta.catalogue.length} datasets</span><span aria-hidden="true">·</span><span>{meta.measures.length} approved measures</span><span aria-hidden="true">·</span><span>Methodology <span className="st-mono">v{meta.methodologyVersion}</span></span></div></div>
    </header>

    <section className="st-topic-picker" aria-label="Filter the catalogue">
      <input type="search" className="st-input" aria-label="Search the catalogue" placeholder="Search datasets and measures" value={search} onChange={e => setSearch(e.target.value)} />
      <button type="button" className="st-btn" onClick={() => { setCategory(""); setSearch(""); }}>Reset</button>
      <div className="st-topics">
        {["", ...categories].map(c => <button key={c} type="button" className="st-btn" aria-pressed={category === c} onClick={() => setCategory(c)}>{c || "All categories"}</button>)}
      </div>
      <div role="status">{datasets.length} datasets · {measures.length} approved measures</div>
    </section>
    <h2 className="st-group-label" style={{ marginBottom: 12 }}>Approved measures</h2>
    {!measures.length ? <p className="st-topic-empty">No approved measures match this selection.</p> : <div className="st-table-wrap" style={{ marginBottom: 28, maxHeight: "none" }}>
      <table className="st-table">
        <thead><tr><th scope="col">Measure</th><th scope="col">Unit</th><th scope="col">Level</th><th scope="col">How it&apos;s combined</th><th scope="col">Consent dataset</th><th scope="col"><span className="st-sr">Open</span></th></tr></thead>
        <tbody>{measures.map((m) => <tr key={m.id}>
          <td><strong style={{ fontWeight: 600 }}>{m.name}</strong><div style={{ color: "var(--st-muted)", fontSize: 12, whiteSpace: "normal", maxWidth: 420 }}>{m.definition}</div></td>
          <td>{m.unit}</td><td><span className={"st-badge " + (m.level === "FACT" ? "is-fact" : "is-calc")}>{m.level}</span></td>
          <td>{m.kind === "RATIO" ? "Ratio of published figures" : m.kind === "AVERAGE_LEVEL" ? "Average level" : "Sum"}</td>
          <td className="st-mono">{m.consent}</td>
          <td><Link className="st-btn st-btn-sm" href={`/studio/explorer?measure=${m.id}`}>Explore</Link></td>
        </tr>)}</tbody>
      </table>
    </div>}

    <h2 className="st-group-label" id="sources" style={{ marginBottom: 12 }}>Datasets</h2>
    {!datasets.length && <p className="st-topic-empty">No datasets match this selection.</p>}
    <div className="st-cat-grid">{datasets.map((d) => <article key={d.id} id={d.id} className="st-card st-cat-card">
      <div className="st-topic-head"><span className="st-group-label">{topicFor(d.id)}</span>
        <h3>{d.name}</h3><span className="st-mono">{d.id}</span></div>
      <dl className="st-def">
        <dt>One record is</dt><dd>{d.grain}</dd>
        <dt>Unit</dt><dd>{d.unit}</dd>
        <dt>Source · frequency</dt><dd>{d.source} · {d.frequency}</dd>
        <dt>Quality rules</dt><dd>{d.quality.join(" · ")}</dd>
        <dt>Limitations</dt><dd>{d.limitations.join(" · ")}</dd>
        <dt>Allowed use</dt><dd>{d.allowedUse}</dd>
      </dl>
    </article>)}</div>
    <p style={{ marginTop: 20, color: "var(--st-muted)", fontSize: 12 }}>Prices and markets, imports and supply, and official statistics are not listed: they appear when an authorised source exists.</p>
  </>;
}
