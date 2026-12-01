"use client";

import Link from "next/link";
import { useStudio } from "@/components/studio/studio-shell";

/** The data catalogue: every dataset with its grain, source and limits, and the approved measures built from them. */
export default function CataloguePage() {
  const { meta } = useStudio();
  return <>
    <header className="st-page-head">
      <div><h1>Data Catalogue</h1><p>What each dataset holds, what exactly one record is, where it comes from and what it may be used for. Only measures listed here can be shown.</p>
        <div className="st-page-meta"><span>{meta.catalogue.length} datasets</span><span aria-hidden="true">·</span><span>{meta.measures.length} approved measures</span><span aria-hidden="true">·</span><span>Methodology <span className="st-mono">v{meta.methodologyVersion}</span></span></div></div>
    </header>

    <h2 className="st-group-label" style={{ marginBottom: 12 }}>Approved measures</h2>
    <div className="st-table-wrap" style={{ marginBottom: 28, maxHeight: "none" }}>
      <table className="st-table">
        <thead><tr><th scope="col">Measure</th><th scope="col">Unit</th><th scope="col">Level</th><th scope="col">How it&apos;s combined</th><th scope="col">Consent dataset</th><th scope="col"><span className="st-sr">Open</span></th></tr></thead>
        <tbody>{meta.measures.map((m) => <tr key={m.id}>
          <td><strong style={{ fontWeight: 600 }}>{m.name}</strong><div style={{ color: "var(--st-muted)", fontSize: 12, whiteSpace: "normal", maxWidth: 420 }}>{m.definition}</div></td>
          <td>{m.unit}</td><td><span className={"st-badge " + (m.level === "FACT" ? "is-fact" : "is-calc")}>{m.level}</span></td>
          <td>{m.kind === "RATIO" ? "Ratio of published figures" : m.kind === "AVERAGE_LEVEL" ? "Average level" : "Sum"}</td>
          <td className="st-mono">{m.consent}</td>
          <td><Link className="st-btn st-btn-sm" href={`/studio/explorer?measure=${m.id}`}>Explore</Link></td>
        </tr>)}</tbody>
      </table>
    </div>

    <h2 className="st-group-label" id="sources" style={{ marginBottom: 12 }}>Datasets</h2>
    <div className="st-cat-grid">{meta.catalogue.map((d) => <article key={d.id} id={d.id} className="st-card st-cat-card">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}><h3>{d.name}</h3><span className="st-mono" style={{ color: "var(--st-muted)" }}>{d.id}</span></div>
      <dl className="st-def">
        <dt>One record is</dt><dd>{d.grain}</dd>
        <dt>Source · frequency</dt><dd>{d.source} · {d.frequency}</dd>
        <dt>Quality rules</dt><dd>{d.quality.join(" · ")}</dd>
        <dt>Limitations</dt><dd>{d.limitations.join(" · ")}</dd>
        <dt>Allowed use</dt><dd>{d.allowedUse}</dd>
      </dl>
    </article>)}</div>
    <p style={{ marginTop: 20, color: "var(--st-muted)", fontSize: 12 }}>Prices and markets, imports and supply, and official statistics are not listed: they appear when an authorised source exists.</p>
  </>;
}
