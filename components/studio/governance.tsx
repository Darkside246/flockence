"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/studio/icons";
import { useStudio } from "@/components/studio/studio-shell";
import { PartnerAccess } from "@/components/studio/partner-access";
import { PartnerOnboarding } from "@/components/studio/partner-onboarding";

type Gov = {
  preparedAt: string;
  coverage: { farms: number; farmsWithRecentFacts: number; farmsWithParish: number };
  programmes: Array<{ id: string; name: string; status: string; datasets: string[]; minFarms: number; publicationDelayDays: number; partner: { name: string }; consentingFarms: number }>;
  audit: Array<{ id: string; programmeId: string; dataset: string; action: string; figures: number; suppressed: number; actor: string; at: string }>;
};

/** Data quality, publishing and the audit trail: real counts only, never figures or farm names. */
export function Governance({ section }: { section: "quality" | "publishing" | "audit" }) {
  const { meta } = useStudio();
  const [data, setData] = useState<Gov | null>(null), [error, setError] = useState("");
  useEffect(() => { fetch("/api/studio/governance", { cache: "no-store" }).then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "Could not load."); setData(d); }).catch((e) => setError(e.message)); }, []);
  const title = { quality: "Data Quality", publishing: "Publishing and Exports", audit: "Audit History" }[section];
  const intro = {
    quality: "How complete the records behind the Studio are. Low coverage means more figures are hidden or less representative.",
    publishing: "Sharing programmes, the farms that agreed to each, and the rules every published figure must pass.",
    audit: "Every Studio query and programme preview: who asked, which dataset, how many figures were shown and hidden. The figures themselves are never logged.",
  }[section];
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
  return <>
    <header className="st-page-head"><div><h1>{title}</h1><p>{intro}</p>{data && <div className="st-page-meta"><span>Prepared {new Date(data.preparedAt).toLocaleString()}</span></div>}</div></header>
    {error && <div className="st-alert is-error st-banner" role="alert"><Icon name="warning" /><span>{error}</span></div>}
    {!data && !error && <div className="st-skeleton" style={{ height: 300, borderRadius: 16 }} />}
    {data && section === "quality" && <>
      <div className="st-stat-row">
        {[["Farms on Flockence", data.coverage.farms, null], ["With records in the last 90 days", data.coverage.farmsWithRecentFacts, data.coverage.farms], ["With a parish recorded", data.coverage.farmsWithParish, data.coverage.farms]].map(([label, v, of]) => <section key={String(label)} className="st-card st-kpi">
          <div className="st-kpi-label"><span>{label}</span></div>
          <div className="st-kpi-value"><strong>{v as number}</strong>{of != null && <small>of {of as number} · {pct(v as number, of as number)}%</small>}</div>
          {of != null && <div style={{ height: 6, borderRadius: 3, background: "var(--st-surface-3)", overflow: "hidden" }}><div style={{ width: `${pct(v as number, of as number)}%`, height: "100%", background: "var(--st-brand)" }} /></div>}
        </section>)}
      </div>
      <section className="st-card"><div className="st-card-head"><div className="st-card-title"><h2>Quality rules per dataset</h2><p>From the data catalogue</p></div></div>
        <div className="st-card-body"><div className="st-table-wrap" style={{ maxHeight: "none" }}><table className="st-table"><thead><tr><th scope="col">Dataset</th><th scope="col">Quality rules</th><th scope="col">Limitations</th></tr></thead>
          <tbody>{meta.catalogue.map((d) => <tr key={d.id}><td style={{ fontWeight: 600 }}>{d.name}</td><td style={{ whiteSpace: "normal" }}>{d.quality.join(" · ")}</td><td style={{ whiteSpace: "normal", color: "var(--st-text-2)" }}>{d.limitations.join(" · ")}</td></tr>)}</tbody></table></div></div></section>
    </>}
    {data && section === "publishing" && <>
      <section className="st-card" style={{ marginBottom: 20 }}><div className="st-card-head"><div className="st-card-title"><h2>Rules every figure passes</h2><p>Methodology v{meta.methodologyVersion}</p></div></div>
        <div className="st-card-body"><ul style={{ margin: 0, paddingLeft: 18, color: "var(--st-text-2)", display: "grid", gap: 6 }}>
          <li>At least {meta.rules.minFarms} farms contributed.</li><li>No single farm makes up more than {Math.round(meta.rules.dominanceShare * 100)}% of the figure.</li>
          <li>The period ended at least {meta.rules.publicationDelayDays} days ago.</li><li>A hidden figure can&apos;t be worked out from totals, other parts or other answers: programme figures come from protected months, fixed once each month can be published, in whole months only.</li>
          <li>Every figure is labelled &ldquo;participants&rdquo;, never national. Exports contain published figures only.</li></ul></div></section>
      <section className="st-card"><div className="st-card-head"><div className="st-card-title"><h2>Sharing programmes</h2><p>{data.programmes.length} programme(s)</p></div></div>
        <div className="st-card-body">{data.programmes.length === 0 ? <div className="st-empty"><strong>No programmes yet</strong><span>Programmes are set up in the platform console when an agreement exists.</span></div>
          : <div className="st-table-wrap" style={{ maxHeight: "none" }}><table className="st-table"><thead><tr><th scope="col">Programme</th><th scope="col">Partner</th><th scope="col">Status</th><th scope="col">Datasets</th><th scope="col" className="num">Consenting farms</th><th scope="col" className="num">Min. farms</th></tr></thead>
            <tbody>{data.programmes.map((p) => <tr key={p.id}><td style={{ fontWeight: 600 }}>{p.name}</td><td>{p.partner.name}</td><td><span className="st-badge">{p.status}</span></td><td className="st-mono" style={{ whiteSpace: "normal" }}>{p.datasets.join(", ")}</td><td className="num">{p.consentingFarms}</td><td className="num">{p.minFarms}</td></tr>)}</tbody></table></div>}</div></section>
      <PartnerOnboarding />
      <PartnerAccess />
    </>}
    {data && section === "audit" && <section className="st-card"><div className="st-card-head"><div className="st-card-title"><h2>Recent access</h2><p>Latest {data.audit.length}</p></div></div>
      <div className="st-card-body">{data.audit.length === 0 ? <div className="st-empty"><strong>Nothing logged yet</strong><span>Queries on real data are logged here; demo queries are not.</span></div>
        : <div className="st-table-wrap"><table className="st-table"><thead><tr><th scope="col">When</th><th scope="col">Who</th><th scope="col">Action</th><th scope="col">Dataset</th><th scope="col">Scope</th><th scope="col" className="num">Shown</th><th scope="col" className="num">Hidden</th></tr></thead>
          <tbody>{data.audit.map((a) => <tr key={a.id}><td className="st-num">{new Date(a.at).toLocaleString()}</td><td>{a.actor}</td><td className="st-mono">{a.action}</td><td className="st-mono">{a.dataset}</td><td>{a.programmeId === "STUDIO-INTERNAL" ? "All farms (dry run)" : data.programmes.find((p) => p.id === a.programmeId)?.name ?? a.programmeId}</td><td className="num">{a.figures}</td><td className="num">{a.suppressed}</td></tr>)}</tbody></table></div>}</div></section>}
  </>;
}
